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

// ─── Andamento per giorno / settimana / mese / anno ─────────────────────────────

export type Granularity = 'day' | 'week' | 'month' | 'year';

export interface Bucket {
  /** Primo giorno incluso, "YYYY-MM-DD". */
  start: string;
  /** Ultimo giorno incluso. */
  end: string;
  /** Etichetta completa ("lun 7 dic", "7–13 dic", "Dicembre 2026", "2026"). */
  label: string;
  /** Etichetta corta per l'asse del grafico. */
  short: string;
  income: number;
  expense: number;
  net: number;
  incomeCount: number;
  expenseCount: number;
  /** true se contiene oggi (periodo in corso). */
  current: boolean;
  /** true se è tutto nel futuro. */
  future: boolean;
}

export const BUCKET_COUNT: Record<Granularity, number> = { day: 31, week: 12, month: 12, year: 5 };

function bucketStart(g: Granularity, d: Date): Date {
  switch (g) {
    case 'day': return new Date(d.getFullYear(), d.getMonth(), d.getDate());
    case 'week': return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));   // lunedì
    case 'month': return new Date(d.getFullYear(), d.getMonth(), 1);
    case 'year': return new Date(d.getFullYear(), 0, 1);
  }
}

function shiftBucket(g: Granularity, d: Date, n: number): Date {
  switch (g) {
    case 'day': return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
    case 'week': return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * n);
    case 'month': return new Date(d.getFullYear(), d.getMonth() + n, 1);
    case 'year': return new Date(d.getFullYear() + n, 0, 1);
  }
}

function bucketLabels(g: Granularity, s: Date, e: Date): { label: string; short: string } {
  const it = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('it-IT', o);
  switch (g) {
    case 'day': return { label: it(s, { weekday: 'short', day: 'numeric', month: 'short' }), short: String(s.getDate()) };
    case 'week': {
      const sameMonth = s.getMonth() === e.getMonth();
      const label = sameMonth
        ? `${s.getDate()}–${e.getDate()} ${it(e, { month: 'short' })}`
        : `${it(s, { day: 'numeric', month: 'short' })} – ${it(e, { day: 'numeric', month: 'short' })}`;
      return { label, short: `${s.getDate()}/${s.getMonth() + 1}` };
    }
    case 'month': return { label: capitalize(it(s, { month: 'long', year: 'numeric' })), short: it(s, { month: 'short' }) };
    case 'year': return { label: String(s.getFullYear()), short: String(s.getFullYear()) };
  }
}

/**
 * Gli ultimi `count` periodi della granularità scelta fino a quello che contiene oggi, spostati di `offset` finestre
 * (-1 = la finestra precedente). In ordine cronologico.
 */
export function buckets(txs: Transaction[], g: Granularity, count = BUCKET_COUNT[g], offset = 0, today = new Date()): Bucket[] {
  const last = shiftBucket(g, bucketStart(g, today), offset * count);
  const t = ymd(today);
  const out: Bucket[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const s = shiftBucket(g, last, -i);
    const next = shiftBucket(g, s, 1);
    const e = new Date(next.getFullYear(), next.getMonth(), next.getDate() - 1);
    const start = ymd(s), end = ymd(e);
    out.push({ start, end, ...bucketLabels(g, s, e), income: 0, expense: 0, net: 0, incomeCount: 0, expenseCount: 0,
      current: start <= t && t <= end, future: start > t });
  }
  if (!out.length) return out;
  const first = out[0].start, lastEnd = out[out.length - 1].end;
  for (const tx of txs) {
    const d = dayOf(tx);
    if (d < first || d > lastEnd) continue;
    // ricerca binaria del periodo
    let lo = 0, hi = out.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (out[mid].start <= d) lo = mid; else hi = mid - 1; }
    const b = out[lo];
    if (tx.type === 'income') { b.income += tx.amount; b.incomeCount++; } else { b.expense += tx.amount; b.expenseCount++; }
  }
  return out.map(b => ({ ...b, income: round2(b.income), expense: round2(b.expense), net: round2(b.income - b.expense) }));
}

export interface SideStats {
  total: number;
  /** Media sui periodi trascorsi (escluso il futuro). */
  avg: number;
  median: number;
  max: Bucket | null;
  min: Bucket | null;
  /** Periodi trascorsi senza movimenti di questo tipo. */
  empty: number;
  count: number;
}

/**
 * Statistiche di entrate o uscite su una serie di periodi. Con `from` (data del primo movimento) i periodi
 * precedenti non contano: non sono "periodi a zero", semplicemente non c'erano ancora dati.
 */
export function sideStats(bs: Bucket[], side: 'income' | 'expense', from?: string): SideStats {
  const past = bs.filter(b => !b.future && (!from || b.end >= from));
  const vals = past.map(b => b[side]);
  const total = round2(vals.reduce((s, v) => s + v, 0));
  const sorted = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length ? (sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2) : 0;
  const nonEmpty = past.filter(b => b[side] > 0);
  const max = nonEmpty.reduce<Bucket | null>((m, b) => !m || b[side] > m[side] ? b : m, null);
  const min = nonEmpty.reduce<Bucket | null>((m, b) => !m || b[side] < m[side] ? b : m, null);
  return {
    total, avg: past.length ? round2(total / past.length) : 0, median: round2(median), max, min,
    empty: past.length - nonEmpty.length,
    count: past.reduce((s, b) => s + (side === 'income' ? b.incomeCount : b.expenseCount), 0),
  };
}

export interface AmountBand { label: string; from: number; to: number; amount: number; count: number; pct: number; }

/** Uscite per fascia di importo: quanto pesano le piccole spese rispetto a quelle grandi. */
export function amountBands(txs: Transaction[]): AmountBand[] {
  const bands = [
    { label: 'Fino a 10 €', from: 0, to: 10 }, { label: '10–50 €', from: 10, to: 50 }, { label: '50–100 €', from: 50, to: 100 },
    { label: '100–500 €', from: 100, to: 500 }, { label: 'Oltre 500 €', from: 500, to: Infinity },
  ].map(b => ({ ...b, amount: 0, count: 0, pct: 0 }));
  let total = 0;
  for (const t of txs) {
    if (t.type !== 'expense') continue;
    const b = bands.find(x => t.amount > x.from && t.amount <= x.to) ?? bands[0];
    b.amount += t.amount; b.count++; total += t.amount;
  }
  return bands.map(b => ({ ...b, amount: round2(b.amount), pct: total ? Math.round((b.amount / total) * 1000) / 10 : 0 }));
}

export interface FixedVariable { fixed: number; variable: number; fixedPct: number; fixedCount: number; variableCount: number; }

/** Uscite fisse (ricorrenti) e variabili. */
export function fixedVsVariable(txs: Transaction[]): FixedVariable {
  let fixed = 0, variable = 0, fixedCount = 0, variableCount = 0;
  for (const t of txs) {
    if (t.type !== 'expense') continue;
    if (t.isRecurring || t.recurringId) { fixed += t.amount; fixedCount++; } else { variable += t.amount; variableCount++; }
  }
  const tot = fixed + variable;
  return { fixed: round2(fixed), variable: round2(variable), fixedPct: tot ? Math.round((fixed / tot) * 100) : 0, fixedCount, variableCount };
}

export interface SpendingHabits {
  /** Importo medio e mediano di una spesa. */
  avgTicket: number;
  medianTicket: number;
  /** Giorni trascorsi senza nessuna uscita nell'intervallo. */
  noSpendDays: number;
  /** Serie più lunga di giorni consecutivi senza spese. */
  longestNoSpend: number;
  /** Giorni trascorsi nell'intervallo. */
  days: number;
  /** Giorno con la spesa più alta. */
  topDay: { date: string; amount: number } | null;
}

/** Abitudini di spesa tra due date (incluse), contando solo i giorni fino a oggi. */
export function spendingHabits(txs: Transaction[], start: string, end: string, today = new Date()): SpendingHabits {
  const t = ymd(today);
  const last = end < t ? end : t;
  const expenses = txs.filter(x => x.type === 'expense' && dayOf(x) >= start && dayOf(x) <= last);
  const amounts = expenses.map(x => x.amount).sort((a, b) => a - b);
  const mid = Math.floor(amounts.length / 2);
  const daily = dailyExpense(expenses);
  let noSpendDays = 0, run = 0, longest = 0, days = 0;
  let topDay: SpendingHabits['topDay'] = null;
  if (start <= last) {
    for (let d = parseDay(start); ymd(d) <= last && days < 4000; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      days++;
      const v = daily.get(ymd(d)) ?? 0;
      if (v <= 0) { noSpendDays++; run++; longest = Math.max(longest, run); continue; }
      run = 0;
      if (!topDay || v > topDay.amount) topDay = { date: ymd(d), amount: v };
    }
  }
  return {
    avgTicket: amounts.length ? round2(amounts.reduce((s, v) => s + v, 0) / amounts.length) : 0,
    medianTicket: amounts.length ? round2(amounts.length % 2 ? amounts[mid] : (amounts[mid - 1] + amounts[mid]) / 2) : 0,
    noSpendDays, longestNoSpend: longest, days, topDay,
  };
}

/** Saldo progressivo (cumulato) di una serie di periodi. */
export function runningBalance(bs: Bucket[]): number[] {
  let acc = 0;
  return bs.map(b => round2(acc += b.net));
}
