// Calcoli per la pagina Analisi: periodi, confronti, ripartizioni. Funzioni pure (testate in tests/logic.test.mts),
// tutto sul dispositivo. Le date dei movimenti sono "YYYY-MM-DD" (eventuale orario ignorato), importi sempre in euro.
import type { Transaction } from '../models/transaction.model';

export type PeriodKind = 'month' | '3m' | '6m' | 'year' | 'all';

export interface Period {
  kind: PeriodKind;
  /** Primo giorno incluso, "YYYY-MM-DD". */
  start: string;
  /** Ultimo giorno incluso, "YYYY-MM-DD". */
  end: string;
  /** Mesi del periodo ("YYYY-MM"), in ordine. */
  months: string[];
  label: string;
  /** Giorni trascorsi del periodo (fino a oggi se il periodo è in corso): base per le medie giornaliere. */
  elapsedDays: number;
  /** true se il periodo contiene oggi. */
  current: boolean;
}

export interface Summary {
  income: number;
  expense: number;
  net: number;
  /** Percentuale di entrate risparmiate (null senza entrate). */
  savingsRate: number | null;
  count: number;
  avgDailyExpense: number;
}

export interface Slice { id: string; amount: number; count: number; pct: number; }
export interface MonthPoint { month: string; income: number; expense: number; net: number; }
export interface Merchant { name: string; amount: number; count: number; }
export interface CurrencyTotal { currency: string; original: number; eur: number; count: number; }

const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const ym = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const dayOf = (t: Transaction) => t.date.slice(0, 10);
const parseDay = (s: string) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const daysBetween = (a: string, b: string) => Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86_400_000) + 1;
const round2 = (n: number) => Math.round(n * 100) / 100;

const MONTHS_IN: Record<Exclude<PeriodKind, 'month' | 'year' | 'all'>, number> = { '3m': 3, '6m': 6 };

function monthsRange(first: Date, count: number): string[] {
  return Array.from({ length: count }, (_, i) => ym(new Date(first.getFullYear(), first.getMonth() + i, 1)));
}

function capitalize(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1); }

function build(kind: PeriodKind, first: Date, monthCount: number, today: Date, label: string): Period {
  const months = monthsRange(first, monthCount);
  const start = ymd(first);
  const end = ymd(new Date(first.getFullYear(), first.getMonth() + monthCount, 0));
  const t = ymd(today);
  const current = start <= t && t <= end;
  const elapsedDays = t < start ? 0 : daysBetween(start, current ? t : end);
  return { kind, start, end, months, label, elapsedDays, current };
}

/**
 * Periodo di tipo `kind` spostato di `offset` (0 = quello attuale, -1 = il precedente…).
 * Per 'all' serve la data del primo movimento (`firstDate`), l'offset è ignorato.
 */
export function periodFor(kind: PeriodKind, offset = 0, today = new Date(), firstDate?: string): Period {
  const y = today.getFullYear(), m = today.getMonth();
  switch (kind) {
    case 'month': {
      const first = new Date(y, m + offset, 1);
      return build(kind, first, 1, today, capitalize(first.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })));
    }
    case 'year': {
      const first = new Date(y + offset, 0, 1);
      return build(kind, first, 12, today, String(first.getFullYear()));
    }
    case 'all': {
      const f = firstDate ? parseDay(firstDate.slice(0, 10)) : today;
      const first = new Date(f.getFullYear(), f.getMonth(), 1);
      const count = (y - first.getFullYear()) * 12 + (m - first.getMonth()) + 1;
      return build(kind, first, Math.max(1, count), today, 'Tutto il periodo');
    }
    default: {
      const n = MONTHS_IN[kind];
      const first = new Date(y, m + offset * n - (n - 1), 1);
      const last = new Date(first.getFullYear(), first.getMonth() + n - 1, 1);
      const fmt = (d: Date, withYear: boolean) => d.toLocaleDateString('it-IT', withYear ? { month: 'short', year: 'numeric' } : { month: 'short' });
      const label = `${fmt(first, first.getFullYear() !== last.getFullYear())} – ${fmt(last, true)}`;
      return build(kind, first, n, today, label);
    }
  }
}

/** Periodo di confronto (quello subito prima, della stessa lunghezza). Per "tutto" non c'è. */
export function previousPeriod(p: Period, today = new Date()): Period | null {
  if (p.kind === 'all') return null;
  const first = parseDay(p.start);
  const n = p.months.length;
  const prevFirst = new Date(first.getFullYear(), first.getMonth() - n, 1);
  const prev = build(p.kind, prevFirst, n, today, '');
  // Se il periodo attuale è in corso si confronta lo stesso numero di giorni (es. 1–27 nov con 1–27 ott).
  if (p.current) {
    const cut = ymd(new Date(prevFirst.getFullYear(), prevFirst.getMonth(), prevFirst.getDate() + p.elapsedDays - 1));
    return { ...prev, end: cut < prev.end ? cut : prev.end, elapsedDays: Math.min(p.elapsedDays, daysBetween(prev.start, prev.end)) };
  }
  return prev;
}

export function inPeriod(txs: Transaction[], p: Period): Transaction[] {
  return txs.filter(t => { const d = dayOf(t); return d >= p.start && d <= p.end; });
}

export function summarize(txs: Transaction[], p: Period): Summary {
  let income = 0, expense = 0;
  for (const t of txs) t.type === 'income' ? income += t.amount : expense += t.amount;
  return {
    income: round2(income),
    expense: round2(expense),
    net: round2(income - expense),
    savingsRate: income > 0 ? Math.round(((income - expense) / income) * 100) : null,
    count: txs.length,
    avgDailyExpense: p.elapsedDays > 0 ? round2(expense / p.elapsedDays) : 0,
  };
}

/** Variazione percentuale (null se non confrontabile). */
export function pctChange(current: number, previous: number): number | null {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export function byCategory(txs: Transaction[], type: 'income' | 'expense'): Slice[] {
  const map = new Map<string, { amount: number; count: number }>();
  let total = 0;
  for (const t of txs) {
    if (t.type !== type) continue;
    const e = map.get(t.category) ?? { amount: 0, count: 0 };
    e.amount += t.amount; e.count++; total += t.amount;
    map.set(t.category, e);
  }
  return [...map.entries()]
    .map(([id, e]) => ({ id, amount: round2(e.amount), count: e.count, pct: total ? Math.round((e.amount / total) * 1000) / 10 : 0 }))
    .sort((a, b) => b.amount - a.amount);
}

export function monthlySeries(txs: Transaction[], months: string[]): MonthPoint[] {
  const idx = new Map(months.map((m, i) => [m, i]));
  const pts = months.map(month => ({ month, income: 0, expense: 0, net: 0 }));
  for (const t of txs) {
    const i = idx.get(t.date.slice(0, 7));
    if (i === undefined) continue;
    t.type === 'income' ? pts[i].income += t.amount : pts[i].expense += t.amount;
  }
  return pts.map(p => ({ ...p, income: round2(p.income), expense: round2(p.expense), net: round2(p.income - p.expense) }));
}

/** Spesa cumulata giorno per giorno dall'inizio del periodo (lunghezza = giorni del periodo, o fino a `upTo`). */
export function cumulativeExpense(txs: Transaction[], start: string, days: number): number[] {
  const daily = new Array(days).fill(0);
  for (const t of txs) {
    if (t.type !== 'expense') continue;
    const i = daysBetween(start, dayOf(t)) - 1;
    if (i >= 0 && i < days) daily[i] += t.amount;
  }
  let acc = 0;
  return daily.map(v => round2(acc += v));
}

/** Spesa per giorno ("YYYY-MM-DD" → euro). */
export function dailyExpense(txs: Transaction[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const t of txs) if (t.type === 'expense') map.set(dayOf(t), round2((map.get(dayOf(t)) ?? 0) + t.amount));
  return map;
}

/** Spesa media per giorno della settimana (indice 0 = lunedì … 6 = domenica) sui giorni trascorsi del periodo. */
export function weekdayAverages(txs: Transaction[], p: Period): number[] {
  const totals = new Array(7).fill(0), occurrences = new Array(7).fill(0);
  const start = parseDay(p.start);
  for (let i = 0; i < p.elapsedDays; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    occurrences[(d.getDay() + 6) % 7]++;
  }
  for (const t of txs) if (t.type === 'expense') totals[(parseDay(dayOf(t)).getDay() + 6) % 7] += t.amount;
  return totals.map((v, i) => occurrences[i] ? round2(v / occurrences[i]) : 0);
}

/** Dove spendi di più: movimenti raggruppati per titolo (senza maiuscole, spazi e numeri finali). */
export function topMerchants(txs: Transaction[], n = 8): Merchant[] {
  const map = new Map<string, { names: Map<string, number>; amount: number; count: number }>();
  for (const t of txs) {
    if (t.type !== 'expense' || !t.title?.trim()) continue;
    const key = t.title.toLowerCase().replace(/[#*\d\s.\-_/]+$/g, '').replace(/\s+/g, ' ').trim();
    if (!key) continue;
    const e = map.get(key) ?? { names: new Map(), amount: 0, count: 0 };
    e.amount += t.amount; e.count++;
    e.names.set(t.title.trim(), (e.names.get(t.title.trim()) ?? 0) + 1);
    map.set(key, e);
  }
  return [...map.values()]
    .map(e => ({ name: [...e.names.entries()].sort((a, b) => b[1] - a[1])[0][0], amount: round2(e.amount), count: e.count }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, n);
}

export function largestExpenses(txs: Transaction[], n = 5): Transaction[] {
  return txs.filter(t => t.type === 'expense').sort((a, b) => b.amount - a.amount).slice(0, n);
}

export function byPaymentMethod(txs: Transaction[]): Slice[] {
  const map = new Map<string, { amount: number; count: number }>();
  let total = 0;
  for (const t of txs) {
    if (t.type !== 'expense') continue;
    const id = t.paymentMethod ?? 'non-indicato';
    const e = map.get(id) ?? { amount: 0, count: 0 };
    e.amount += t.amount; e.count++; total += t.amount;
    map.set(id, e);
  }
  return [...map.entries()]
    .map(([id, e]) => ({ id, amount: round2(e.amount), count: e.count, pct: total ? Math.round((e.amount / total) * 1000) / 10 : 0 }))
    .sort((a, b) => b.amount - a.amount);
}

/** Spese in valuta estera raggruppate per valuta (totale originale e controvalore in euro). */
export function byCurrency(txs: Transaction[]): CurrencyTotal[] {
  const map = new Map<string, CurrencyTotal>();
  for (const t of txs) {
    if (t.type !== 'expense' || !t.original) continue;
    const c = t.original.currency;
    const e = map.get(c) ?? { currency: c, original: 0, eur: 0, count: 0 };
    e.original = round2(e.original + t.original.amount); e.eur = round2(e.eur + t.amount); e.count++;
    map.set(c, e);
  }
  return [...map.values()].sort((a, b) => b.eur - a.eur);
}

/** Statistiche di una categoria mese per mese (per la scheda di dettaglio). */
export function categoryMonthly(txs: Transaction[], categoryId: string, months: string[]): number[] {
  const idx = new Map(months.map((m, i) => [m, i]));
  const out = new Array(months.length).fill(0);
  for (const t of txs) {
    if (t.category !== categoryId) continue;
    const i = idx.get(t.date.slice(0, 7));
    if (i !== undefined) out[i] += t.amount;
  }
  return out.map(round2);
}

/** Ultimi `n` mesi fino a quello di `today` incluso. */
export function lastMonths(n: number, today = new Date()): string[] {
  return monthsRange(new Date(today.getFullYear(), today.getMonth() - n + 1, 1), n);
}

export function monthShort(monthKey: string): string {
  return new Date(+monthKey.slice(0, 4), +monthKey.slice(5, 7) - 1, 1).toLocaleDateString('it-IT', { month: 'short' });
}
