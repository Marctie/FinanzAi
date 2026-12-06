import { Component, OnDestroy, OnInit } from '@angular/core';
import { AlertController, ModalController, ToastController } from '@ionic/angular';
import { Subscription } from 'rxjs';
import { RecurringService } from '../../services/recurring.service';
import { CategoryService } from '../../services/category.service';
import { StorageService } from '../../services/storage.service';
import {
  Occurrence, RecurringCandidate, RecurringRule, dayKey, describeRule, detectCandidates, monthlyEquivalent, nextOccurrence,
} from '../../core/recurring';
import { RecurringDraft, RecurringFormComponent } from '../../components/recurring-form/recurring-form.component';
import { formatMoney } from '../../core/currency';

interface RuleRow { rule: RecurringRule; emoji: string; color: string; description: string; next: string | null; monthly: number; }

/** Movimenti ricorrenti: regole, scadenze da confermare, prossimi 30 giorni, ricorrenze riconosciute. */
@Component({
  selector: 'app-recurring',
  templateUrl: './recurring.page.html',
  standalone: false,
})
export class RecurringPage implements OnInit, OnDestroy {
  expenses: RuleRow[] = [];
  incomes: RuleRow[] = [];
  pending: Occurrence[] = [];
  next30: Occurrence[] = [];
  candidates: RecurringCandidate[] = [];
  totals = { income: 0, expense: 0 };
  private subs: Subscription[] = [];

  constructor(
    private recurring: RecurringService,
    private categories: CategoryService,
    private storage: StorageService,
    private modalCtrl: ModalController,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
  ) {}

  ngOnInit(): void {
    this.subs.push(
      this.recurring.rules.subscribe(() => this.refresh()),
      this.recurring.pending$.subscribe(p => this.pending = p),
      this.storage.transactions.subscribe(() => this.refreshCandidates()),
    );
  }

  ngOnDestroy(): void { this.subs.forEach(s => s.unsubscribe()); }

  emoji(id: string): string { return this.categories.getCategoryById(id)?.emoji ?? '🔁'; }
  color(id: string): string { return this.categories.getCategoryById(id)?.color ?? '#9aa5b1'; }
  dateLabel(d: string): string {
    const today = dayKey(new Date());
    const tomorrow = dayKey(new Date(Date.now() + 86_400_000));
    if (d === today) return 'Oggi';
    if (d === tomorrow) return 'Domani';
    return new Date(d + 'T00:00:00').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
  }

  get net(): number { return Math.round((this.totals.income - this.totals.expense) * 100) / 100; }

  private refresh(): void {
    const today = dayKey(new Date());
    const yesterday = dayKey(new Date(Date.now() - 86_400_000));
    const rows = this.recurring.snapshot.map(rule => ({
      rule,
      emoji: this.emoji(rule.category),
      color: this.color(rule.category),
      description: describeRule(rule),
      next: rule.active ? nextOccurrence(rule, [rule.lastDate ?? '', yesterday].sort().pop()!) : null,
      monthly: monthlyEquivalent(rule),
    })).sort((a, b) => (a.next ?? '9999').localeCompare(b.next ?? '9999'));
    this.expenses = rows.filter(r => r.rule.type === 'expense');
    this.incomes = rows.filter(r => r.rule.type === 'income');
    this.totals = this.recurring.monthlyTotals();
    const in30 = dayKey(new Date(Date.now() + 30 * 86_400_000));
    this.next30 = this.recurring.upcoming(today, in30).slice(0, 15);
    this.refreshCandidates();
  }

  private refreshCandidates(): void {
    this.candidates = detectCandidates(this.storage.transactionsSnapshot, this.recurring.snapshot);
  }

  async open(rule?: RecurringRule, draft?: RecurringDraft): Promise<void> {
    const m = await this.modalCtrl.create({ component: RecurringFormComponent, componentProps: { rule: rule ?? null, draft: draft ?? null } });
    await m.present();
    const { data } = await m.onDidDismiss();
    if (data?.saved) this.toast(rule ? 'Ricorrenza aggiornata' : 'Ricorrenza creata');
  }

  fromCandidate(c: RecurringCandidate): void {
    const now = new Date();
    const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    let start = new Date(now.getFullYear(), now.getMonth(), Math.min(c.day, dim));
    if (dayKey(start) <= c.lastDate.slice(0, 10) || c.lastDate.slice(0, 7) === dayKey(now).slice(0, 7)) {
      start = new Date(now.getFullYear(), now.getMonth() + 1, Math.min(c.day, new Date(now.getFullYear(), now.getMonth() + 2, 0).getDate()));
    }
    this.open(undefined, { type: c.type, amount: c.amount, title: c.title, category: c.category, paymentMethod: c.paymentMethod, startDate: dayKey(start) });
  }

  toggle(row: RuleRow, ev: Event): void {
    ev.stopPropagation();
    this.recurring.setActive(row.rule.id, !row.rule.active);
    this.toast(row.rule.active ? 'Ricorrenza in pausa' : 'Ricorrenza riattivata');
  }

  async confirm(o: Occurrence): Promise<void> {
    const a = await this.alertCtrl.create({
      header: o.rule.title,
      message: `Scadenza del ${this.dateLabel(o.date).toLowerCase()}. Puoi correggere l'importo prima di registrarlo.`,
      inputs: [{ name: 'amount', type: 'number', value: o.rule.amount, attributes: { inputmode: 'decimal', step: '0.01', min: '0' } }],
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Registra', role: 'confirm' }],
    });
    await a.present();
    const { role, data } = await a.onDidDismiss();
    if (role !== 'confirm') return;
    const amount = parseFloat(String(data?.values?.amount ?? '').replace(',', '.'));
    if (!(amount > 0)) return;
    this.recurring.confirm(o, amount);
    this.toast(`${o.rule.title}: ${formatMoney(amount, 'EUR')} registrato`);
  }

  skip(o: Occurrence): void {
    this.recurring.skip(o);
    this.toast('Scadenza saltata');
  }

  private async toast(message: string): Promise<void> {
    const t = await this.toastCtrl.create({ message, duration: 1800, position: 'top', color: 'medium' });
    await t.present();
  }
}
