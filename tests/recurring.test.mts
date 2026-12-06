// Test di ricorrenze, stima di fine mese, suggerimento delle categorie e andamento per periodo.
// Uso: node tests/recurring.test.mts
import assert from 'node:assert/strict';
import {
  buildTransaction, describeRule, detectCandidates, dueDates, lastOccurrenceBefore, monthlyEquivalent, nextOccurrence, occurrenceAt,
  occurrencesBetween, upcoming, type RecurringRule,
} from '../src/app/core/recurring.ts';
import { forecastMonth } from '../src/app/core/forecast.ts';
import { buildHistoryIndex, merchantKey, normalize, suggestCategories } from '../src/app/core/category-match.ts';
import { amountBands, buckets, fixedVsVariable, runningBalance, sideStats, spendingHabits } from '../src/app/core/analytics.ts';
import { DEFAULT_CATEGORIES } from '../src/app/core/categories.constants.ts';

let n = 0; const t = (name: string, fn: () => void) => { fn(); n++; console.log('ok', name); };

const rule = (extra: Partial<RecurringRule> = {}): RecurringRule => ({
  id: 'r1', type: 'expense', amount: 800, title: 'Affitto', category: 'casa', notes: '', frequency: 'monthly', interval: 1,
  startDate: '2026-01-31', autoAdd: true, active: true, lastDate: null, createdAt: '2026-01-01', ...extra,
});

// ─── Ricorrenze ────────────────────────────────────────────────────────────────
t('mensile il 31: nei mesi corti si usa l\'ultimo giorno, poi si torna al 31', () => {
  const r = rule();
  assert.deepEqual([0, 1, 2, 3].map(i => occurrenceAt(r, i)), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
});
t('ogni 2 mesi, settimanale e annuale (29 febbraio)', () => {
  assert.deepEqual(occurrencesBetween(rule({ interval: 2, startDate: '2026-01-15' }), '2026-01-01', '2026-06-30'),
    ['2026-01-15', '2026-03-15', '2026-05-15']);
  assert.deepEqual(occurrencesBetween(rule({ frequency: 'weekly', startDate: '2026-12-07' }), '2026-12-01', '2026-12-31'),
    ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']);
  assert.equal(occurrenceAt(rule({ frequency: 'yearly', startDate: '2028-02-29' }), 1), '2029-02-28');
});
t('fine: data e numero massimo di ripetizioni', () => {
  assert.deepEqual(occurrencesBetween(rule({ startDate: '2026-01-10', maxOccurrences: 3 }), '2026-01-01', '2026-12-31'),
    ['2026-01-10', '2026-02-10', '2026-03-10']);
  assert.equal(nextOccurrence(rule({ startDate: '2026-01-10', endDate: '2026-02-15' }), '2026-02-10'), null);
});
t('scadenze da registrare: solo quelle dopo lastDate e fino a oggi', () => {
  const r = rule({ startDate: '2026-10-05', lastDate: '2026-10-05' });
  assert.deepEqual(dueDates(r, '2026-12-06'), ['2026-11-05', '2026-12-05']);
  assert.deepEqual(dueDates({ ...r, active: false }, '2026-12-06'), []);
  assert.equal(lastOccurrenceBefore(rule({ startDate: '2026-10-06' }), '2026-12-06'), '2026-11-06');
});
t('movimento generato: id stabile, ricorrente, collegato alla regola', () => {
  const tx = buildTransaction(rule({ startDate: '2026-12-05' }), '2026-12-05');
  assert.equal(tx.id, 'rec-r1-2026-12-05');
  assert.ok(tx.isRecurring); assert.equal(tx.recurringId, 'r1'); assert.equal(tx.amount, 800);
});
t('equivalente mensile e descrizione', () => {
  assert.equal(monthlyEquivalent(rule({ frequency: 'weekly', amount: 12 })), 52);
  assert.equal(monthlyEquivalent(rule({ frequency: 'yearly', amount: 120 })), 10);
  assert.equal(describeRule(rule({ startDate: '2026-12-27' })), 'Ogni mese, il giorno 27');
  assert.equal(describeRule(rule({ dayOfMonth: 31 })), 'Ogni mese, l’ultimo giorno');
  assert.equal(describeRule(rule({ frequency: 'weekly', interval: 2, startDate: '2026-12-07' })), 'Ogni 2 settimane, il lunedì');
});
t('prossime scadenze di più regole in ordine di data', () => {
  const list = upcoming([rule({ startDate: '2026-12-20' }), rule({ id: 'r2', title: 'Netflix', amount: 13, startDate: '2026-12-10' })],
    '2026-12-06', '2026-12-31');
  assert.deepEqual(list.map(o => [o.rule.title, o.date]), [['Netflix', '2026-12-10'], ['Affitto', '2026-12-20']]);
});

t('riconosce i fissi mensili e ignora le spese frequenti o già coperte da una regola', () => {
  const m = (mm: number, d: number) => `2026-${String(mm).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const txs = [
    ...[8, 9, 10, 11].map(mm => ({ id: 'n' + mm, type: 'expense', amount: 13.99, category: 'abbonamenti', date: m(mm, 4), title: 'Netflix' })),
    ...[8, 9, 10, 11].flatMap(mm => [1, 8, 15, 22].map(d => ({ id: `e${mm}${d}`, type: 'expense', amount: 40, category: 'spesa', date: m(mm, d), title: 'Esselunga' }))),
    ...[9, 10, 11].map(mm => ({ id: 'a' + mm, type: 'expense', amount: 800, category: 'casa', date: m(mm, 1), title: 'Affitto' })),
  ] as any[];
  const c = detectCandidates(txs, [rule()], new Date(2026, 11, 6));
  assert.deepEqual(c.map(x => [x.title, x.day, x.months]), [['Netflix', 4, 4]]);
});

// ─── Stima di fine mese ────────────────────────────────────────────────────────
let id = 0;
const tx = (date: string, amount: number, extra: Record<string, unknown> = {}) => ({
  id: String(++id), type: 'expense', amount, currency: 'EUR', category: 'spesa', date, title: 'x', notes: '',
  isRecurring: false, recurringId: null, profileId: '', ...extra,
}) as any;

t('stima: spesa eccezionale fuori dal ritmo, scadenze in arrivo, entrate attese', () => {
  const today = new Date(2026, 11, 10);    // 10 dicembre
  const txs = [
    tx('2026-12-02', 20), tx('2026-12-05', 30), tx('2026-12-08', 50),          // 100 € di variabili in 10 giorni
    tx('2026-12-03', 900),                                                      // eccezionale
    tx('2026-12-01', 2000, { type: 'income', category: 'stipendio' }),
  ];
  const f = forecastMonth(txs, [{ date: '2026-12-20', title: 'Affitto', amount: 800, type: 'expense', category: 'casa', source: 'rule' }], today);
  assert.equal(f.exceptional, 900);
  assert.equal(f.dailyRate, 10);                       // senza storico: ritmo del mese
  assert.equal(f.upcomingExpense, 800);
  assert.equal(f.expectedExpense, 1000 + 800 + 10 * 21);
  assert.equal(f.expectedIncome, 2000);
  assert.ok(f.low < f.expectedExpense && f.high > f.expectedExpense);
  assert.equal(f.safeDaily, Math.round(((2000 - 1000 - 800) / 22) * 100) / 100);
});
t('stima: lo storico pesa all\'inizio del mese e il ricorrente del mese scorso è previsto', () => {
  const today = new Date(2026, 11, 3);
  const txs = [
    ...[9, 10, 11].flatMap(m => [tx(`2026-${String(m).padStart(2, '0')}-10`, 300)]),   // ~10 €/giorno di variabili
    tx('2026-11-25', 1800, { type: 'income', isRecurring: true, recurringId: 'stip', title: 'Stipendio' }),
    tx('2026-12-02', 5),
  ];
  const f = forecastMonth(txs, [], today);
  assert.ok(f.dailyRate > 8 && f.dailyRate < 10, 'ritmo vicino allo storico: ' + f.dailyRate);
  assert.equal(f.upcomingIncome, 1800);
  assert.equal(f.upcoming[0].source, 'pattern');
  assert.equal(f.typicalIncome, 600);
});

// ─── Suggerimento categorie ────────────────────────────────────────────────────
const cats = DEFAULT_CATEGORIES;
t('normalizzazione e chiave del negozio', () => {
  assert.equal(normalize('Caffè  & Cornetto!'), 'caffe e cornetto');
  assert.equal(merchantKey('Esselunga 123 45'), 'esselunga');
});
t('parole intere: "barbiere" non è un bar, "ultimo" non è TIM', () => {
  assert.notEqual(suggestCategories({ title: 'Barbiere' }, 'expense', cats, null)[0]?.id, 'ristorante');
  assert.equal(suggestCategories({ title: 'Ultimo regalo' }, 'expense', cats, null).find(s => s.id === 'abbonamenti'), undefined);
  assert.equal(suggestCategories({ title: 'Caffè al bar' }, 'expense', cats, null)[0]?.id, 'ristorante');
});
t('la nota conta: titolo generico + nota "farmacia" → Salute', () => {
  const s = suggestCategories({ title: 'Pagamento POS', notes: 'medicine in farmacia' }, 'expense', cats, null);
  assert.equal(s[0]?.id, 'salute');
  assert.match(s[0].reason, /note/);
});
t('plurali: "farmacie" e "ristoranti" riconosciuti', () => {
  assert.equal(suggestCategories({ title: 'Giro farmacie' }, 'expense', cats, null)[0]?.id, 'salute');
  assert.equal(suggestCategories({ title: 'Cene ristoranti' }, 'expense', cats, null)[0]?.id, 'ristorante');
});
t('lo storico vince sulle parole chiave e impara i negozi nuovi', () => {
  const history = [
    { title: 'Tigotà', category: 'casa', type: 'expense' as const },
    { title: 'Tigotà', category: 'casa', type: 'expense' as const },
    { title: 'Amazon', category: 'istruzione', type: 'expense' as const, notes: 'libri università' },
    { title: 'Amazon', category: 'istruzione', type: 'expense' as const },
  ];
  const idx = buildHistoryIndex(history, 'expense');
  assert.equal(suggestCategories({ title: 'Tigotà' }, 'expense', cats, idx)[0]?.id, 'casa');
  assert.equal(suggestCategories({ title: 'Amazon' }, 'expense', cats, idx)[0]?.id, 'istruzione');   // non "Shopping"
  assert.equal(suggestCategories({ title: 'Stipendio' }, 'expense', cats, idx).length, 0);           // categoria di entrata
});
t('nessun suggerimento per testi vuoti e mai "Altro"', () => {
  assert.deepEqual(suggestCategories({ title: '' }, 'expense', cats, null), []);
  assert.ok(suggestCategories({ title: 'spesa varia' }, 'expense', cats, null).every(s => !s.id.startsWith('altro')));
});

// ─── Andamento per periodo ─────────────────────────────────────────────────────
const today = new Date(2026, 11, 6);   // domenica 6 dicembre 2026
t('settimane da lunedì a domenica, l\'ultima contiene oggi', () => {
  const bs = buckets([], 'week', 3, 0, today);
  assert.deepEqual(bs.map(b => [b.start, b.end]), [['2026-11-16', '2026-11-22'], ['2026-11-23', '2026-11-29'], ['2026-11-30', '2026-12-06']]);
  assert.ok(bs[2].current);
});
t('giorni, mesi e anni: entrate e uscite separate', () => {
  const txs = [tx('2026-12-05', 10), tx('2026-12-06', 5), tx('2026-12-06', 100, { type: 'income' }), tx('2026-11-30', 7)];
  const days = buckets(txs, 'day', 3, 0, today);
  assert.deepEqual(days.map(b => [b.start, b.expense, b.income]), [['2026-12-04', 0, 0], ['2026-12-05', 10, 0], ['2026-12-06', 5, 100]]);
  const months = buckets(txs, 'month', 2, 0, today);
  assert.deepEqual(months.map(b => [b.start, b.end, b.expense, b.net]), [['2026-11-01', '2026-11-30', 7, -7], ['2026-12-01', '2026-12-31', 15, 85]]);
  assert.equal(buckets(txs, 'year', 1, 0, today)[0].expenseCount, 3);
  assert.equal(buckets(txs, 'month', 2, -1, today)[1].start, '2026-10-01');
});
t('statistiche: media sui periodi trascorsi, massimo, periodi vuoti, saldo progressivo', () => {
  const txs = [tx('2026-12-05', 10), tx('2026-12-06', 30)];
  const bs = buckets(txs, 'day', 4, 0, today);
  const s = sideStats(bs, 'expense');
  assert.deepEqual([s.total, s.avg, s.empty, s.max?.start], [40, 10, 2, '2026-12-06']);
  assert.deepEqual(runningBalance(bs), [0, 0, -10, -40]);
  // i giorni prima del primo movimento non sono "giorni a zero"
  const s2 = sideStats(bs, 'expense', '2026-12-05');
  assert.deepEqual([s2.avg, s2.empty], [20, 0]);
});
t('fasce di importo, fisse/variabili, giorni senza spese', () => {
  const txs = [tx('2026-12-01', 4), tx('2026-12-01', 6), tx('2026-12-03', 600, { isRecurring: true }), tx('2026-12-06', 40)];
  const bands = amountBands(txs);
  assert.deepEqual([bands[0].count, bands[0].amount, bands[4].count], [2, 10, 1]);
  assert.deepEqual([fixedVsVariable(txs).fixed, fixedVsVariable(txs).fixedPct], [600, 92]);
  const h = spendingHabits(txs, '2026-12-01', '2026-12-31', today);
  assert.deepEqual([h.days, h.noSpendDays, h.longestNoSpend, h.topDay?.date], [6, 3, 2, '2026-12-03']);
});

console.log(`\n${n} test superati`);
