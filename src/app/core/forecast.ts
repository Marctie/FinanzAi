// Stima di fine mese (entrate, uscite, saldo). Funzione pura (tests/forecast.test.mts).
//
// Idea: le uscite del mese = già fatte + scadenze fisse ancora da arrivare + spese "variabili" dei giorni che
// mancano. Il ritmo delle variabili è una media pesata tra questo mese e i 3 mesi precedenti (all'inizio del mese
// conta di più lo storico, verso la fine conta di più il mese in corso). Le spese eccezionali (molto più grandi del
// solito) restano nei totali ma non alzano il ritmo giornaliero, altrimenti un acquisto da 600 € il 2 del mese
// farebbe prevedere 9.000 € di spese.
import type { Transaction } from '../models/transaction.model';

export interface UpcomingItem {
  date: string;
  title: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  /** 'rule' = da una regola ricorrente; 'pattern' = ricorrente del mese scorso non ancora arrivato. */
  source: 'rule' | 'pattern';
}

export interface MonthForecast {
  month: string;
  day: number;
  daysInMonth: number;
  daysLeft: number;
  incomeSoFar: number;
  expenseSoFar: number;
  fixedSoFar: number;
  variableSoFar: number;
  /** Spese eccezionali del mese (escluse dal ritmo giornaliero). */
  exceptional: number;
  upcomingIncome: number;
  upcomingExpense: number;
  upcoming: UpcomingItem[];
  /** Ritmo delle spese variabili usato per i giorni che mancano (€/giorno). */
  dailyRate: number;
  /** Media giornaliera delle variabili nei 3 mesi prima (null se non ci sono dati). */
  typicalDaily: number | null;
  expectedIncome: number;
  expectedExpense: number;
  expectedNet: number;
  /** Intervallo plausibile delle uscite di fine mese. */
  low: number;
  high: number;
  /** Spesa a oggi rispetto a un mese "tipico" agli stessi giorni (%: +12 = stai spendendo il 12% in più). */
  pace: number | null;
  /** Quanto si può ancora spendere al giorno (variabili) per chiudere il mese in pari; null se non ci sono entrate. */
  safeDaily: number | null;
  /** Entrate medie dei 3 mesi prima (per confronto), null senza dati. */
  typicalIncome: number | null;
  /** 0–1: quanto è affidabile la stima (giorni trascorsi e storico disponibile). */
  confidence: number;
}

const pad = (n: number) => String(n).padStart(2, '0');
const r2 = (n: number) => Math.round(n * 100) / 100;
const isFixed = (t: Transaction) => t.isRecurring || !!t.recurringId;

function median(v: number[]): number {
  if (!v.length) return 0;
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Soglia oltre la quale una spesa variabile è "eccezionale". */
export function exceptionalThreshold(amounts: number[]): number {
  return Math.max(150, median(amounts) * 6);
}

export function forecastMonth(txs: Transaction[], upcomingRules: UpcomingItem[], today = new Date()): MonthForecast {
  const y = today.getFullYear(), m = today.getMonth();
  const month = `${y}-${pad(m + 1)}`;
  const day = today.getDate();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const daysLeft = daysInMonth - day;
  const todayKey = `${month}-${pad(day)}`;

  const prevMonths = [1, 2, 3].map(i => { const d = new Date(y, m - i, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; });
  const cur = txs.filter(t => t.date.startsWith(month) && t.date.slice(0, 10) <= todayKey);
  const hist = txs.filter(t => prevMonths.includes(t.date.slice(0, 7)));

  // Soglia delle spese eccezionali dallo storico (o dal mese in corso se lo storico manca).
  const varAmounts = [...hist, ...cur].filter(t => t.type === 'expense' && !isFixed(t)).map(t => t.amount);
  const threshold = exceptionalThreshold(varAmounts);

  let incomeSoFar = 0, expenseSoFar = 0, fixedSoFar = 0, variableSoFar = 0, exceptional = 0;
  for (const t of cur) {
    if (t.type === 'income') { incomeSoFar += t.amount; continue; }
    expenseSoFar += t.amount;
    if (isFixed(t)) fixedSoFar += t.amount;
    else if (t.amount > threshold) exceptional += t.amount;
    else variableSoFar += t.amount;
  }

  // Storico: media giornaliera delle variabili e entrate medie, solo sui mesi che hanno dati.
  const monthsWithData = prevMonths.filter(pm => hist.some(t => t.date.startsWith(pm)));
  let typicalDaily: number | null = null, typicalIncome: number | null = null, typicalToDate: number | null = null;
  if (monthsWithData.length) {
    let varTot = 0, days = 0, inc = 0, toDate = 0;
    for (const pm of monthsWithData) {
      const dim = new Date(+pm.slice(0, 4), +pm.slice(5, 7), 0).getDate();
      days += dim;
      const cut = `${pm}-${pad(Math.min(day, dim))}`;
      for (const t of hist) {
        if (!t.date.startsWith(pm)) continue;
        if (t.type === 'income') { inc += t.amount; continue; }
        if (t.date.slice(0, 10) <= cut) toDate += t.amount;
        if (!isFixed(t) && t.amount <= threshold) varTot += t.amount;
      }
    }
    typicalDaily = varTot / days;
    typicalIncome = r2(inc / monthsWithData.length);
    typicalToDate = toDate / monthsWithData.length;
  }

  // Ricorrenti del mese scorso non ancora comparsi questo mese e non coperti da una regola: probabilmente arriveranno.
  const lastMonth = prevMonths[0];
  const seenIds = new Set(cur.map(t => t.recurringId).filter(Boolean));
  const ruleIds = new Set(upcomingRules.map(u => u.title.toLowerCase() + '|' + u.type));
  const patterns: UpcomingItem[] = [];
  for (const t of txs) {
    if (!t.date.startsWith(lastMonth) || !t.recurringId || seenIds.has(t.recurringId)) continue;
    if (t.id.startsWith('rec-') || ruleIds.has(t.title.toLowerCase() + '|' + t.type)) continue;   // gestito dalle regole
    const d = Math.min(+t.date.slice(8, 10), daysInMonth);
    if (d <= day) continue;     // il giorno è passato e non è arrivato: non lo si dà per certo
    seenIds.add(t.recurringId);
    patterns.push({ date: `${month}-${pad(d)}`, title: t.title, amount: t.amount, type: t.type, category: t.category, source: 'pattern' });
  }
  const upcoming = [...upcomingRules.filter(u => u.date.startsWith(month) && u.date > todayKey), ...patterns]
    .sort((a, b) => a.date.localeCompare(b.date));
  const upcomingIncome = upcoming.filter(u => u.type === 'income').reduce((s, u) => s + u.amount, 0);
  const upcomingExpense = upcoming.filter(u => u.type === 'expense').reduce((s, u) => s + u.amount, 0);

  // Ritmo: media pesata tra mese in corso e storico.
  const currentDaily = day > 0 ? variableSoFar / day : 0;
  const w = day / daysInMonth;
  const dailyRate = typicalDaily === null ? currentDaily : w * currentDaily + (1 - w) * typicalDaily;
  const variableRest = dailyRate * daysLeft;

  const expectedIncome = incomeSoFar + upcomingIncome;
  const expectedExpense = expenseSoFar + upcomingExpense + variableRest;
  const spread = 0.35 - 0.25 * w;    // più si va avanti nel mese, più la stima è stretta
  const safeBase = expectedIncome - expenseSoFar - upcomingExpense;
  const confidence = Math.min(1, 0.25 + 0.5 * w + (monthsWithData.length / 3) * 0.25);

  return {
    month, day, daysInMonth, daysLeft,
    incomeSoFar: r2(incomeSoFar), expenseSoFar: r2(expenseSoFar), fixedSoFar: r2(fixedSoFar),
    variableSoFar: r2(variableSoFar), exceptional: r2(exceptional),
    upcomingIncome: r2(upcomingIncome), upcomingExpense: r2(upcomingExpense), upcoming,
    dailyRate: r2(dailyRate), typicalDaily: typicalDaily === null ? null : r2(typicalDaily),
    expectedIncome: r2(expectedIncome), expectedExpense: r2(expectedExpense), expectedNet: r2(expectedIncome - expectedExpense),
    low: r2(expenseSoFar + upcomingExpense + variableRest * (1 - spread)),
    high: r2(expenseSoFar + upcomingExpense + variableRest * (1 + spread)),
    pace: typicalToDate ? Math.round(((expenseSoFar - typicalToDate) / typicalToDate) * 100) : null,
    safeDaily: expectedIncome > 0 ? r2(Math.max(0, safeBase) / Math.max(1, daysLeft + 1)) : null,
    typicalIncome,
    confidence: Math.round(confidence * 100) / 100,
  };
}
