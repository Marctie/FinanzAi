// Test dell'inserimento massivo (testo incollato, CSV, JSON, valute, doppioni). Uso: node tests/bulk-import.test.mts
import assert from 'node:assert/strict';
import { BULK_EXAMPLE, BULK_EXAMPLE_FX, parseAmount, parseBulk, parseCurrency, parseDate, parseMethod, toTransaction } from '../src/app/core/bulk-import.ts';
import { DEFAULT_CATEGORIES } from '../src/app/core/categories.constants.ts';
import { suggestCategories } from '../src/app/core/category-match.ts';
import { insertSummary } from '../src/app/core/insert-summary.ts';

let n = 0; const t = (name: string, fn: () => void) => { fn(); n++; console.log('ok', name); };
const today = new Date(2026, 11, 6);
const suggest = (title: string, notes: string, type: 'income' | 'expense') => suggestCategories({ title, notes }, type, DEFAULT_CATEGORIES, null, 1)[0]?.id ?? null;
const opts = (extra: Record<string, unknown> = {}) => ({ categories: DEFAULT_CATEGORIES, suggest, existing: [], today, ...extra }) as any;

t('date all\'italiana e ISO, date impossibili rifiutate', () => {
  assert.equal(parseDate('06/12/2026'), '2026-12-06');
  assert.equal(parseDate('6-12-26'), '2026-12-06');
  assert.equal(parseDate('2026-12-06'), '2026-12-06');
  assert.equal(parseDate('30/11', today), '2026-11-30');
  assert.equal(parseDate('31/02/2026'), null);
  assert.equal(parseDate('ieri'), null);
});
t('importi: virgola, punto delle migliaia, simboli, segno', () => {
  assert.equal(parseAmount('45,20'), 45.2);
  assert.equal(parseAmount('1.234,56'), 1234.56);
  assert.equal(parseAmount('1,234.56'), 1234.56);
  assert.equal(parseAmount('45.20'), 45.2);
  assert.equal(parseAmount('€ 12'), 12);
  assert.equal(parseAmount('£8,90'), 8.9);
  assert.equal(parseAmount('12.50 GBP'), 12.5);
  assert.equal(parseAmount('-12,50'), -12.5);
  assert.equal(parseAmount('abc'), null);
});
t('valute e metodi di pagamento', () => {
  assert.equal(parseCurrency('sterline'), 'GBP');
  assert.equal(parseCurrency('£'), 'GBP');
  assert.equal(parseCurrency('usd'), 'USD');
  assert.equal(parseCurrency('xyz'), null);
  assert.equal(parseMethod('contanti'), 'contanti');
  assert.equal(parseMethod('Carta di credito'), 'carta-credito');
  assert.equal(parseMethod('Apple Pay'), 'carta-debito');
});
t('esempio con intestazione: tre uscite, categorie trovate per nome', () => {
  const r = parseBulk(BULK_EXAMPLE, opts());
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.rows.map(x => [x.date, x.amount, x.title, x.category, x.type, x.currency]), [
    ['2026-12-06', 45.2, 'Esselunga', 'spesa', 'expense', 'EUR'],
    ['2026-12-05', 3.5, 'Bar Centrale', 'ristorante', 'expense', 'EUR'],
    ['2026-12-04', 1250, 'Affitto', 'casa', 'expense', 'EUR'],
  ]);
  assert.equal(r.rows[1].paymentMethod, 'contanti');
});
t('spese a Londra: valuta in colonna o nell\'importo, conversione con il cambio BCE', () => {
  const r = parseBulk(BULK_EXAMPLE_FX, opts());
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.rows.map(x => [x.amount, x.currency, x.category]), [[12.5, 'GBP', 'ristorante'], [8.9, 'GBP', 'trasporti'], [35, 'GBP', 'shopping']]);
  const tx = toTransaction(r.rows[0], { rate: 0.8347, date: '2026-11-30' });
  assert.equal(tx.amount, 14.98);
  assert.deepEqual(tx.original, { amount: 12.5, currency: 'GBP', rate: 0.8347, rateDate: '2026-11-30' });
  assert.throws(() => toTransaction(r.rows[0]), /cambio GBP/);
});
t('valuta predefinita per le righe che non la indicano', () => {
  const r = parseBulk('30/11/2026;4,20;Caffè Nero;Ristorante', opts({ defaultCurrency: 'GBP' }));
  assert.equal(r.rows[0].currency, 'GBP');
  assert.equal(parseBulk('30/11/2026;4,20 €;Caffè', opts({ defaultCurrency: 'GBP' })).rows[0].currency, 'EUR');
});
t('senza intestazione e senza data: titolo;importo;categoria, data di oggi; categoria suggerita dal titolo', () => {
  const r = parseBulk('Farmacia;12\nTrenitalia;29,90;', opts());
  assert.deepEqual(r.rows.map(x => [x.date, x.title, x.category]), [['2026-12-06', 'Farmacia', 'salute'], ['2026-12-06', 'Trenitalia', 'trasporti']]);
});
t('categoria che non esiste: segnalata e sostituita con quella suggerita', () => {
  const r = parseBulk('06/12/2026;20;Museo;Cultura', opts());
  assert.equal(r.rows[0].categoryMissing, true);
  assert.equal(r.rows[0].categoryText, 'Cultura');
  assert.equal(r.rows[0].category, 'svago');
});
t('entrate e righe sbagliate', () => {
  const r = parseBulk('data;importo;titolo;tipo\n01/12/2026;1800;Stipendio;entrata\n02/12/2026;;Vuota;\n33/12/2026;5;Data rotta;', opts());
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].type, 'income');
  assert.equal(r.rows[0].category, 'stipendio');
  assert.deepEqual(r.errors.map(e => e.line), [3, 4]);
});
t('doppioni: già presenti tra i movimenti o ripetuti nel testo → non selezionati', () => {
  const existing = [{ date: '2026-12-06', amount: 45.2, title: 'Esselunga', type: 'expense' }];
  const r = parseBulk(BULK_EXAMPLE + '\n05/12/2026;3,50;Bar Centrale;Ristorante', opts({ existing }));
  assert.deepEqual(r.rows.map(x => x.duplicate), [true, false, false, true]);
  assert.deepEqual(r.rows.map(x => x.include), [false, true, true, false]);
});
t('JSON, CSV con virgole e virgolette, tabulazioni', () => {
  const j = parseBulk(JSON.stringify([{ data: '30/11/2026', importo: 9.5, valuta: 'GBP', titolo: 'Tube', categoria: 'Trasporti' }]), opts());
  assert.deepEqual([j.rows[0].amount, j.rows[0].currency, j.rows[0].category], [9.5, 'GBP', 'trasporti']);
  const c = parseBulk('date,amount,title,notes\n2026-12-01,"12,50","Bar, caffè",colazione', opts());
  assert.deepEqual([c.rows[0].amount, c.rows[0].title], [12.5, 'Bar, caffè']);
  const tsv = parseBulk('01/12/2026\t7\tLidl\tSpesa', opts());
  assert.equal(tsv.rows[0].category, 'spesa');
});
t('id stabili: reimportare lo stesso testo dà gli stessi id', () => {
  const a = parseBulk(BULK_EXAMPLE, opts()).rows.map(r => toTransaction(r).id);
  const b = parseBulk(BULK_EXAMPLE, opts()).rows.map(r => toTransaction(r).id);
  assert.deepEqual(a, b);
  assert.equal(new Set(a).size, 3);
});

t('riepilogo dell\'inserimento: totale, sterline, per giorno e per categoria', () => {
  const rows = parseBulk(BULK_EXAMPLE_FX, opts()).rows;
  const txs = rows.map(r => toTransaction(r, { rate: 0.8, date: r.date }));
  const s = insertSummary([...txs, { ...txs[0], id: 'x', date: '2026-12-02', amount: 10, original: undefined }], 'Inseriti', id => id);
  const tot = (txs.reduce((a, x) => a + x.amount, 0) + 10).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  assert.ok(s.title.startsWith(`Inseriti 4 movimenti · uscite ${tot}`), s.title);
  assert.match(s.body, /In valuta: 56,40/);
  assert.match(s.body, /Per giorno: .*30 nov.*1 dic.*2 dic/);
  assert.match(s.body, /Per categoria: shopping 43,75\s€/);
  const one = insertSummary([txs[0]], 'Arrivati dall\'altro dispositivo:', () => 'Ristorante');
  assert.match(one.body, /Pret A Manger 15,63\s€ \(Ristorante\)/);
});

console.log(`\n${n} test superati`);
