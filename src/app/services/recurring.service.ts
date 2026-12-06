import { Injectable } from '@angular/core';
import { BehaviorSubject, Subject } from 'rxjs';
import { StorageService } from './storage.service';
import { Transaction } from '../models/transaction.model';
import { secureStore } from '../core/secure-store';
import { localChanges$ } from '../core/local-changes';
import {
  Occurrence, RecurringRule, buildTransaction, dayKey, dueDates, lastOccurrenceBefore, monthlyEquivalent, upcoming,
} from '../core/recurring';

export const RECURRING_KEY = 'finanzai_recurring';

/**
 * Movimenti ricorrenti: le regole stanno sul dispositivo (cifrate, come i movimenti) e finiscono nei backup.
 *
 * - Regole "automatiche": il giorno della scadenza il movimento si registra da solo (all'apertura dell'app, anche
 *   per le scadenze passate mentre l'app era chiusa).
 * - Regole "da confermare": la scadenza compare in Home ("Da confermare") e si registra solo con un tocco, anche con
 *   un importo diverso (es. una bolletta che cambia ogni mese), oppure si salta.
 *
 * Ogni scadenza genera un movimento con id stabile (`rec-<regola>-<data>`): non può essere registrata due volte.
 */
@Injectable({ providedIn: 'root' })
export class RecurringService {
  private rules$ = new BehaviorSubject<RecurringRule[]>(this.load());
  /** Scadenze arrivate delle regole "da confermare". */
  readonly pending$ = new BehaviorSubject<Occurrence[]>([]);
  /** Movimenti appena registrati in automatico dalle ricorrenze (per l'avviso all'utente). */
  readonly autoAdded$ = new Subject<Transaction[]>();

  constructor(private storage: StorageService) {}

  get rules() { return this.rules$.asObservable(); }
  get snapshot(): RecurringRule[] { return this.rules$.value; }

  /** Avvio e ritorno nell'app: registra le scadenze automatiche e aggiorna quelle da confermare. */
  init(): void {
    this.run();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.run(); });
    // a mezzanotte (app aperta) le scadenze del nuovo giorno
    const now = new Date();
    const msToMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5).getTime() - now.getTime();
    setTimeout(() => { this.run(); setInterval(() => this.run(), 86_400_000); }, msToMidnight);
  }

  /** Registra le scadenze automatiche arrivate. Restituisce quanti movimenti ha aggiunto. */
  run(today = dayKey(new Date())): number {
    const existing = new Set(this.storage.transactionsSnapshot.map(t => t.id));
    const toAdd: Transaction[] = [];
    const pending: Occurrence[] = [];
    let changed = false;
    const rules = this.rules$.value.map(rule => {
      const due = dueDates(rule, today);
      if (!due.length) return rule;
      if (!rule.autoAdd) { due.forEach(date => pending.push({ rule, date })); return rule; }
      for (const date of due) {
        const tx = buildTransaction(rule, date);
        if (!existing.has(tx.id)) toAdd.push(tx);
      }
      changed = true;
      return { ...rule, lastDate: due[due.length - 1] };
    });
    if (toAdd.length) { this.storage.upsertTransactions(toAdd); this.autoAdded$.next(toAdd); }
    if (changed) this.commit(rules, false);
    this.pending$.next(pending.sort((a, b) => a.date.localeCompare(b.date)));
    return toAdd.length;
  }

  /**
   * Salva una regola (nuova o modificata). Per una regola nuova con la prima scadenza nel passato:
   * `registerPast` = true registra anche le scadenze già passate, altrimenti si parte da oggi.
   */
  save(rule: RecurringRule, registerPast = false): void {
    const list = this.rules$.value;
    const old = list.find(r => r.id === rule.id);
    let next = { ...rule, amount: Math.round(rule.amount * 100) / 100 };
    if (!old) {
      // una lastDate già indicata (es. regola creata da un movimento appena registrato) vale come scadenza gestita
      next.lastDate = registerPast ? rule.lastDate ?? null
        : [rule.lastDate ?? '', lastOccurrenceBefore(next, dayKey(new Date())) ?? ''].sort().pop() || null;
    } else if (old.startDate !== next.startDate || old.frequency !== next.frequency || old.interval !== next.interval
      || old.dayOfMonth !== next.dayOfMonth) {
      // calendario cambiato: non si recuperano scadenze passate secondo il nuovo calendario
      next.lastDate = [old.lastDate ?? '', lastOccurrenceBefore(next, dayKey(new Date())) ?? ''].sort().pop() || null;
    }
    this.commit(old ? list.map(r => r.id === rule.id ? next : r) : [...list, next]);
    this.run();
  }

  setActive(id: string, active: boolean): void {
    const today = dayKey(new Date());
    // riattivandola non si recuperano le scadenze del periodo in cui era in pausa
    this.commit(this.rules$.value.map(r => r.id !== id ? r
      : { ...r, active, lastDate: active ? (lastOccurrenceBefore(r, today) ?? r.lastDate ?? null) : r.lastDate }));
    this.run();
  }

  delete(id: string): void {
    this.commit(this.rules$.value.filter(r => r.id !== id));
    this.run();
  }

  /** Registra una scadenza "da confermare" (eventualmente con un importo diverso). */
  confirm(o: Occurrence, amount = o.rule.amount): void {
    this.storage.upsertTransactions([buildTransaction(o.rule, o.date, amount)]);
    this.markHandled(o);
  }

  /** Salta una scadenza (non verrà più proposta). */
  skip(o: Occurrence): void { this.markHandled(o); }

  /** Scadenze delle regole attive tra due date (per Home, stima del mese e calendario). */
  upcoming(from: string, to: string): Occurrence[] { return upcoming(this.rules$.value, from, to); }

  /** Totale mensile equivalente di entrate e uscite fisse. */
  monthlyTotals(): { income: number; expense: number } {
    let income = 0, expense = 0;
    for (const r of this.rules$.value) {
      if (!r.active) continue;
      const v = monthlyEquivalent(r);
      r.type === 'income' ? income += v : expense += v;
    }
    return { income: Math.round(income * 100) / 100, expense: Math.round(expense * 100) / 100 };
  }

  /** Movimenti già registrati da una regola. */
  countGenerated(ruleId: string): number {
    return this.storage.transactionsSnapshot.filter(t => t.recurringId === ruleId).length;
  }

  // ── Backup ──────────────────────────────────────────────────────────────────
  restore(rules: unknown): void {
    this.commit(Array.isArray(rules) ? (rules as RecurringRule[]).filter(r => r && r.id && r.startDate) : []);
    this.run();
  }

  /** Regole arrivate da un altro dispositivo: si aggiungono/aggiornano per id. */
  merge(rules: RecurringRule[], removed: string[] = []): void {
    const byId = new Map(this.rules$.value.map(r => [r.id, r]));
    for (const r of rules) {
      const mine = byId.get(r.id);
      // le scadenze già gestite qui restano gestite
      byId.set(r.id, { ...r, lastDate: [mine?.lastDate ?? '', r.lastDate ?? ''].sort().pop() || null });
    }
    removed.forEach(id => byId.delete(id));
    this.commit([...byId.values()], false);
    this.run();
  }

  private markHandled(o: Occurrence): void {
    this.commit(this.rules$.value.map(r => r.id === o.rule.id && (r.lastDate ?? '') < o.date ? { ...r, lastDate: o.date } : r));
    this.pending$.next(this.pending$.value.filter(p => !(p.rule.id === o.rule.id && p.date <= o.date)));
  }

  private load(): RecurringRule[] {
    try {
      const raw = secureStore.getItem(RECURRING_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch { return []; }
  }

  private commit(rules: RecurringRule[], notify = true): void {
    secureStore.setItem(RECURRING_KEY, JSON.stringify(rules));
    if (notify) localChanges$.next(RECURRING_KEY);
    this.rules$.next(rules);
  }
}
