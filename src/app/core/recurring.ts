// Movimenti ricorrenti (affitto, stipendio, abbonamenti…): regole e calcolo delle date. Funzioni pure, senza Angular
// (testate in tests/recurring.test.mts). Le date sono sempre "giorni locali" AAAA-MM-GG.
import type { PaymentMethod, Transaction, TransactionType } from '../models/transaction.model';

export type RecurringFrequency = 'monthly' | 'weekly' | 'yearly';

export interface RecurringRule {
  id: string;
  type: TransactionType;
  /** In euro. */
  amount: number;
  title: string;
  category: string;
  notes: string;
  paymentMethod?: PaymentMethod;
  frequency: RecurringFrequency;
  /** Ogni quanti mesi / settimane / anni (1 = ogni mese…). */
  interval: number;
  /** Prima scadenza. Per mensile e annuale il giorno del mese viene da `dayOfMonth` (se c'è) o da qui. */
  startDate: string;
  /** 1–31: nei mesi più corti si usa l'ultimo giorno (31 = "fine mese"). */
  dayOfMonth?: number;
  /** Ultima scadenza possibile (inclusa), facoltativa. */
  endDate?: string | null;
  /** Numero massimo di ripetizioni (es. 12 rate), facoltativo. */
  maxOccurrences?: number | null;
  /** true = il movimento si registra da solo il giorno della scadenza; false = l'app chiede conferma. */
  autoAdd: boolean;
  active: boolean;
  /** Ultima scadenza già gestita (registrata, confermata o saltata). */
  lastDate?: string | null;
  createdAt: string;
}

export interface Occurrence { rule: RecurringRule; date: string; }

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
const MAX_STEPS = 5000;

/** Data della n-esima scadenza (n = 0 è la prima), senza limiti di fine. */
export function occurrenceAt(rule: RecurringRule, n: number): string {
  const s = parse(rule.startDate);
  const every = Math.max(1, Math.floor(rule.interval || 1));
  if (rule.frequency === 'weekly') {
    return dayKey(new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7 * every * n));
  }
  const want = rule.dayOfMonth ?? s.getDate();
  const months = rule.frequency === 'yearly' ? 12 * every * n : every * n;
  const y = s.getFullYear() + Math.floor((s.getMonth() + months) / 12);
  const m = (s.getMonth() + months) % 12;
  return dayKey(new Date(y, m, Math.min(want, daysIn(y, m))));
}

function withinLimits(rule: RecurringRule, n: number, date: string): boolean {
  if (rule.maxOccurrences && n >= rule.maxOccurrences) return false;
  if (rule.endDate && date > rule.endDate) return false;
  return true;
}

/** Scadenze comprese tra `from` e `to` (inclusi). */
export function occurrencesBetween(rule: RecurringRule, from: string, to: string): string[] {
  const out: string[] = [];
  for (let n = 0; n < MAX_STEPS; n++) {
    const d = occurrenceAt(rule, n);
    if (d > to || !withinLimits(rule, n, d)) break;
    if (d >= from) out.push(d);
  }
  return out;
}

/** Prima scadenza successiva a `after` (esclusa), o null se la regola è finita. */
export function nextOccurrence(rule: RecurringRule, after: string): string | null {
  for (let n = 0; n < MAX_STEPS; n++) {
    const d = occurrenceAt(rule, n);
    if (!withinLimits(rule, n, d)) return null;
    if (d > after) return d;
  }
  return null;
}

/** Scadenze arrivate (fino a oggi incluso) e non ancora gestite. */
export function dueDates(rule: RecurringRule, today: string): string[] {
  if (!rule.active) return [];
  const after = rule.lastDate ?? '';
  return occurrencesBetween(rule, rule.startDate, today).filter(d => d > after);
}

/** Ultima scadenza prima di `day` (esclusa): serve per non registrare quelle passate quando si crea una regola. */
export function lastOccurrenceBefore(rule: RecurringRule, day: string): string | null {
  let last: string | null = null;
  for (let n = 0; n < MAX_STEPS; n++) {
    const d = occurrenceAt(rule, n);
    if (d >= day || !withinLimits(rule, n, d)) break;
    last = d;
  }
  return last;
}

/** Quanto vale la regola in un mese medio (per i totali "fissi al mese"). */
export function monthlyEquivalent(rule: RecurringRule): number {
  const every = Math.max(1, rule.interval || 1);
  const a = rule.amount;
  if (rule.frequency === 'weekly') return Math.round((a * 52 / 12 / every) * 100) / 100;
  if (rule.frequency === 'yearly') return Math.round((a / 12 / every) * 100) / 100;
  return Math.round((a / every) * 100) / 100;
}

const WEEKDAYS = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

/** Descrizione leggibile: "Ogni mese, il giorno 27", "Ogni 2 settimane, il lunedì", "Ogni anno, il 3 marzo". */
export function describeRule(rule: Pick<RecurringRule, 'frequency' | 'interval' | 'startDate' | 'dayOfMonth'>): string {
  const every = Math.max(1, rule.interval || 1);
  const s = parse(rule.startDate);
  const day = rule.dayOfMonth ?? s.getDate();
  if (rule.frequency === 'weekly') {
    return `${every === 1 ? 'Ogni settimana' : `Ogni ${every} settimane`}, il ${WEEKDAYS[s.getDay()]}`;
  }
  if (rule.frequency === 'yearly') {
    const when = new Date(2000, s.getMonth(), Math.min(day, daysIn(2000, s.getMonth()))).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' });
    return `${every === 1 ? 'Ogni anno' : `Ogni ${every} anni`}, il ${when}`;
  }
  const dayLabel = day >= 31 ? 'l’ultimo giorno' : `il giorno ${day}`;
  return `${every === 1 ? 'Ogni mese' : `Ogni ${every} mesi`}, ${dayLabel}`;
}

/** Id stabile del movimento generato da una scadenza: la stessa scadenza non può essere registrata due volte. */
export const occurrenceTxId = (ruleId: string, date: string) => `rec-${ruleId}-${date}`;

export function buildTransaction(rule: RecurringRule, date: string, amount = rule.amount): Transaction {
  return {
    id: occurrenceTxId(rule.id, date),
    type: rule.type,
    amount: Math.round(amount * 100) / 100,
    currency: 'EUR',
    category: rule.category,
    date,
    title: rule.title,
    notes: rule.notes ?? '',
    ...(rule.paymentMethod ? { paymentMethod: rule.paymentMethod } : {}),
    isRecurring: true,
    recurringId: rule.id,
    profileId: 'default',
  };
}

/** Scadenze di tutte le regole attive tra due date, in ordine di data. */
export function upcoming(rules: RecurringRule[], from: string, to: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (const rule of rules) {
    if (!rule.active) continue;
    const after = rule.lastDate ?? '';
    for (const date of occurrencesBetween(rule, rule.startDate, to)) {
      if (date >= from && date > after) out.push({ rule, date });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || b.rule.amount - a.rule.amount);
}

export interface RecurringCandidate {
  title: string;
  type: TransactionType;
  amount: number;
  category: string;
  /** Giorno del mese abituale. */
  day: number;
  /** Mesi (consecutivi o quasi) in cui compare. */
  months: number;
  lastDate: string;
  paymentMethod?: PaymentMethod;
}

const keyOf = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').replace(/(\s\d+)+$/g, '').trim();

/**
 * Movimenti che si ripetono ogni mese (stesso titolo, importo simile ±15%, almeno 3 mesi diversi negli ultimi 6)
 * e che non hanno ancora una regola: proposte per creare una regola con un tocco.
 */
export function detectCandidates(txs: Transaction[], rules: RecurringRule[], today = new Date()): RecurringCandidate[] {
  const from = dayKey(new Date(today.getFullYear(), today.getMonth() - 6, 1));
  const covered = new Set(rules.map(r => keyOf(r.title) + '|' + r.type));
  const groups = new Map<string, Transaction[]>();
  for (const t of txs) {
    if (t.date < from || t.id.startsWith('rec-')) continue;
    const k = keyOf(t.title);
    if (!k || covered.has(k + '|' + t.type)) continue;
    const g = groups.get(k + '|' + t.type) ?? [];
    g.push(t);
    groups.set(k + '|' + t.type, g);
  }
  const out: RecurringCandidate[] = [];
  for (const g of groups.values()) {
    const months = new Set(g.map(t => t.date.slice(0, 7)));
    if (months.size < 3) continue;
    const amounts = g.map(t => t.amount).sort((a, b) => a - b);
    const med = amounts[Math.floor(amounts.length / 2)];
    const similar = g.filter(t => Math.abs(t.amount - med) <= med * 0.15);
    const simMonths = new Set(similar.map(t => t.date.slice(0, 7)));
    if (simMonths.size < 3 || similar.length > simMonths.size * 1.5) continue;   // più volte al mese: non è un fisso
    const days = similar.map(t => +t.date.slice(8, 10)).sort((a, b) => a - b);
    const last = similar.reduce((a, b) => a.date > b.date ? a : b);
    out.push({
      title: last.title, type: last.type, amount: Math.round(med * 100) / 100, category: last.category,
      day: days[Math.floor(days.length / 2)], months: simMonths.size, lastDate: last.date.slice(0, 10),
      ...(last.paymentMethod ? { paymentMethod: last.paymentMethod } : {}),
    });
  }
  return out.sort((a, b) => b.months - a.months || b.amount - a.amount).slice(0, 8);
}
