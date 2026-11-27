// Test dei calcoli della pagina Analisi (periodi, confronti, ripartizioni). Uso: node tests/analytics.test.mts
import assert from 'node:assert/strict';
import {
  byCategory, byCurrency, byPaymentMethod, categoryMonthly, cumulativeExpense, inPeriod, lastMonths, monthlySeries,
  pctChange, periodFor, previousPeriod, summarize, topMerchants, weekdayAverages,
} from '../src/app/core/analytics.ts';

let n = 0; const t = (name: string, fn: () => void) => { fn(); n++; console.log('ok', name); };
const today = new Date(2026, 10, 27);   // 27 novembre 2026 (venerdì)
let id = 0;
const tx = (date: string, amount: number, extra: Record<string, unknown> = {}) => ({
  id: String(++id), type: 'expense', amount, currency: 'EUR', category: 'spesa', date, title: 'x', notes: '',
  isRecurring: false, recurringId: null, profileId: '', ...extra,
}) as any;

t('periodo mese in corso: estremi, giorni trascorsi, etichetta', () => {
  const p = periodFor('month', 0, today);
  assert.equal(p.start, '2026-11-01'); assert.equal(p.end, '2026-11-30');
  assert.equal(p.elapsedDays, 27); assert.ok(p.current);
  assert.equal(p.label, 'Novembre 2026');
});
t('periodo mese precedente e anno, gennaio → dicembre dell\'anno prima', () => {
  assert.equal(periodFor('month', -11, today).start, '2025-12-01');
  const y = periodFor('year', -1, today);
  assert.deepEqual([y.start, y.end, y.elapsedDays, y.current], ['2025-01-01', '2025-12-31', 365, false]);
});
t('periodo 3 mesi: tre mesi fino al corrente, spostamento di 3 in 3', () => {
  assert.deepEqual(periodFor('3m', 0, today).months, ['2026-09', '2026-10', '2026-11']);
  assert.deepEqual(periodFor('3m', -1, today).months, ['2026-06', '2026-07', '2026-08']);
});
t('periodo "tutto" dal mese del primo movimento', () => {
  const p = periodFor('all', 0, today, '2025-03-15');
  assert.equal(p.start, '2025-03-01'); assert.equal(p.months.length, 21);
  assert.equal(previousPeriod(p, today), null);
});
t('confronto di un periodo in corso: stessi giorni del mese prima', () => {
  const prev = previousPeriod(periodFor('month', 0, today), today)!;
  assert.deepEqual([prev.start, prev.end, prev.elapsedDays], ['2026-10-01', '2026-10-27', 27]);
  const closed = previousPeriod(periodFor('month', -1, today), today)!;
  assert.deepEqual([closed.start, closed.end], ['2026-09-01', '2026-09-30']);
});
t('riepilogo: totali, risparmio, media giornaliera; variazione %', () => {
  const p = periodFor('month', 0, today);
  const list = [tx('2026-11-02', 27), tx('2026-11-10', 54), tx('2026-11-05', 1000, { type: 'income' }), tx('2026-10-30', 999)];
  const s = summarize(inPeriod(list, p), p);
  assert.deepEqual([s.income, s.expense, s.net, s.savingsRate, s.count, s.avgDailyExpense], [1000, 81, 919, 92, 3, 3]);
  assert.equal(pctChange(120, 100), 20); assert.equal(pctChange(5, 0), null);
});
t('ripartizione per categoria e per metodo di pagamento con percentuali', () => {
  const list = [tx('2026-11-01', 30), tx('2026-11-02', 10, { category: 'svago', paymentMethod: 'contanti' }), tx('2026-11-03', 60)];
  assert.deepEqual(byCategory(list, 'expense').map(s => [s.id, s.amount, s.count, s.pct]), [['spesa', 90, 2, 90], ['svago', 10, 1, 10]]);
  assert.deepEqual(byPaymentMethod(list).map(s => s.id), ['non-indicato', 'contanti']);
});
t('serie mensile e cumulata giornaliera', () => {
  const list = [tx('2026-10-05', 10), tx('2026-11-01', 5), tx('2026-11-03', 7), tx('2026-11-03', 200, { type: 'income' })];
  assert.deepEqual(monthlySeries(list, ['2026-10', '2026-11']).map(m => [m.expense, m.income, m.net]), [[10, 0, -10], [12, 200, 188]]);
  assert.deepEqual(cumulativeExpense(list, '2026-11-01', 4), [5, 5, 12, 12]);
});
t('media per giorno della settimana (lunedì = 0)', () => {
  const p = periodFor('month', 0, today);
  const avg = weekdayAverages([tx('2026-11-02', 40), tx('2026-11-09', 20)], p);   // due lunedì
  assert.equal(avg[0], 15);   // 60 € su 4 lunedì trascorsi (2, 9, 16, 23)
  assert.equal(avg[6], 0);
});
t('dove spendi di più: titoli simili raggruppati', () => {
  const list = [tx('2026-11-01', 10, { title: 'Esselunga' }), tx('2026-11-02', 15, { title: 'esselunga 123' }),
    tx('2026-11-03', 30, { title: 'Amazon' }), tx('2026-11-04', 5, { title: 'Esselunga' })];
  assert.deepEqual(topMerchants(list).map(m => [m.name, m.amount, m.count]), [['Esselunga', 30, 3], ['Amazon', 30, 1]]);
});
t('spese in valuta per valuta e storico di una categoria', () => {
  const list = [tx('2026-11-20', 11.98, { original: { amount: 10, currency: 'GBP', rate: 0.835, rateDate: '2026-11-20' } }),
    tx('2026-11-21', 25, { original: { amount: 20, currency: 'GBP', rate: 0.8, rateDate: '2026-11-21', manual: true } }),
    tx('2026-11-21', 4)];
  assert.deepEqual(byCurrency(list), [{ currency: 'GBP', original: 30, eur: 36.98, count: 2 }]);
  assert.deepEqual(lastMonths(3, today), ['2026-09', '2026-10', '2026-11']);
  assert.deepEqual(categoryMonthly(list, 'spesa', lastMonths(2, today)), [0, 40.98]);
});
console.log(`\n${n} test superati`);
