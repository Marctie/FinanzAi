// Test E2E della pagina Analisi, della scheda categoria, delle categorie personalizzabili e della Home personalizzabile.
// Dati di prova scritti "in chiaro" come una versione precedente: l'app li cifra al primo avvio.
// Prerequisiti come security.e2e.mjs (build web, server su 8765, Edge con debug su 9333).
// Uso: node tests/e2e/analytics.e2e.mjs
import assert from 'node:assert/strict';
import { connectBrowser, sleep } from './cdp.mjs';

const BASE = process.env.E2E_URL ?? 'http://localhost:8765/FinanzAi/';
const browser = await connectBrowser();
let step = 0;
const ok = msg => console.log(`ok ${++step}`, msg);

const pad = n => String(n).padStart(2, '0');
const now = new Date();
const day = (monthOffset, d) => {
  const x = new Date(now.getFullYear(), now.getMonth() + monthOffset, Math.min(d, now.getDate()));
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};
let n = 0;
const tx = (date, amount, category, title, extra = {}) => ({
  id: `e2e-${++n}`, type: 'expense', amount, currency: 'EUR', category, date, title, notes: '',
  isRecurring: false, recurringId: null, profileId: 'default', ...extra,
});
const custom = { id: 'custom-pub', name: 'Pub', emoji: '🍺', type: 'expense', color: '#795548', keywords: [], isCustom: true };
const transactions = [
  tx(day(0, 1), 50, 'spesa', 'Esselunga', { paymentMethod: 'carta-debito' }),
  tx(day(0, 2), 30, 'spesa', 'Esselunga', { paymentMethod: 'carta-debito' }),
  tx(day(0, 1), 20, 'custom-pub', 'The Crown'),
  tx(day(0, 1), 11.98, 'svago', 'Museo', { original: { amount: 10, currency: 'GBP', rate: 0.8347, rateDate: day(0, 1) } }),
  tx(day(0, 1), 2000, 'stipendio', 'Stipendio', { type: 'income' }),
  tx(day(-1, 1), 40, 'spesa', 'Lidl'),
  tx(day(-1, 1), 10, 'ristorante', 'Pizzeria'),
];
const expenseNow = 50 + 30 + 20 + 11.98;   // 111,98 €
const euro = v => v.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

try {
  const p = await browser.newPage('analisi');
  await p.goto(BASE + 'manifest.webmanifest');
  await p.eval(`localStorage.clear();
    localStorage.setItem('finanzai_onboarded','1'); localStorage.setItem('finanzai_seeded','1');
    localStorage.setItem('finanzai_transactions', ${JSON.stringify(JSON.stringify(transactions))});
    localStorage.setItem('finanzai_custom_categories', ${JSON.stringify(JSON.stringify([custom]))});
    true`);

  // ── Analisi: mese corrente ───────────────────────────────────────────────────
  await p.goto(BASE + 'tabs/insights');
  await p.waitFor(`!!document.querySelector('[data-testid=an-expense]')`, 20000, 'pagina Analisi');
  await sleep(600);
  const expense = await p.eval(`document.querySelector('[data-testid=an-expense]').textContent`);
  assert.ok(expense.includes(euro(expenseNow)), expense);
  const text = await p.text();
  assert.ok(/Spesa accumulata nel mese/.test(text) && /Giorno per giorno/.test(text) && /Dove spendi di più/.test(text), 'sezioni');
  assert.ok(text.includes('Esselunga') && text.includes('Spese in valuta estera') && text.includes('Sterlina britannica'), 'esercenti e valute');
  assert.ok(text.includes('Come paghi') && text.includes('Carta di debito'), 'metodi di pagamento');
  assert.equal(await p.eval(`document.querySelectorAll('canvas').length >= 3`), true, 'grafici disegnati');
  const cats = await p.eval(`[...document.querySelectorAll('.an-cat')].map(b => b.dataset.cat)`);
  assert.deepEqual(cats.slice(0, 3), ['spesa', 'custom-pub', 'svago'], cats.join());
  ok(`mese corrente: uscite ${expense.trim()}, categorie ordinate, calendario, esercenti, valute, metodi`);

  // ── Periodi: 3 mesi, anno, mese precedente ───────────────────────────────────
  await p.click('[data-kind="3m"]');
  await sleep(400);
  assert.ok((await p.text()).includes('Andamento mese per mese'));
  assert.ok((await p.eval(`document.querySelector('[data-testid=an-expense]').textContent`)).includes(euro(expenseNow + 50)));
  await p.click('[data-kind="month"]');
  await p.click('[data-testid=an-prev]');
  await sleep(400);
  const prevLabel = await p.eval(`document.querySelector('[data-testid=an-period]').textContent`);
  const expectedPrev = new Date(now.getFullYear(), now.getMonth() - 1, 1).toLocaleDateString('it-IT', { month: 'long' });
  assert.ok(prevLabel.toLowerCase().includes(expectedPrev), prevLabel);
  assert.ok((await p.eval(`document.querySelector('[data-testid=an-expense]').textContent`)).includes(euro(50)));
  await p.click('[data-testid=an-next]');
  ok(`periodi: 3 mesi (${euro(expenseNow + 50)} €), mese precedente "${prevLabel}", ritorno al mese corrente`);

  // ── Barre al posto della ciambella (preferenza ricordata) ────────────────────
  await p.click('[data-testid=an-cat-bars]');
  await sleep(300);
  assert.equal(await p.eval(`!!document.querySelector('.an-donut')`), false);
  assert.ok((await p.eval(`localStorage.getItem('finanzai_analysis_prefs')`)).includes('bars'));
  ok('categorie a barre, scelta ricordata');

  // ── Scheda categoria ─────────────────────────────────────────────────────────
  await p.click('.an-cat[data-cat="spesa"]');
  await p.waitFor(`!!document.querySelector('[data-testid=category-detail] canvas')`, 8000, 'scheda categoria');
  await sleep(500);
  const detail = await p.eval(`document.querySelector('[data-testid=category-detail]').innerText`);
  assert.ok(detail.includes(euro(120)) && /media mensile/i.test(detail) && detail.includes('Esselunga'), detail);
  await p.click('[data-testid=cd-show-all]');
  await p.waitFor(`location.pathname.endsWith('/tabs/transactions')`, 8000, 'movimenti filtrati');
  await sleep(800);
  const list = await p.text();
  assert.ok(list.includes('Lidl') && list.includes('Esselunga') && !list.includes('Pizzeria'), 'solo la categoria Spesa, tutti i mesi');
  ok('scheda categoria (12 mesi, media, dove spendi) → "Vedi tutti" apre i movimenti filtrati');

  // ── Categorie: rinomina una predefinita, nascondine una, unisci la personalizzata ──
  await p.goto(BASE + 'tabs/categories');
  await p.waitFor(`!!document.querySelector('ion-item[data-cat="spesa"]')`, 15000, 'pagina categorie');
  await sleep(500);
  assert.ok((await p.text()).includes('Pub'));
  await p.click('ion-item[data-cat="spesa"]');
  await p.waitFor(`!!document.querySelector('[data-testid=cat-name]')`, 8000, 'modulo categoria');
  await sleep(600);
  await p.type('[data-testid=cat-name]', 'Supermercato');
  await p.click('[data-testid=cat-save]');
  await sleep(800);
  await p.waitFor(`document.querySelector('ion-item[data-cat="spesa"]')?.innerText.includes('Supermercato')`, 8000, 'nome cambiato');
  assert.ok((await p.eval(`document.querySelector('ion-item[data-cat="spesa"]').innerText`)).includes('Modificata'));

  await p.click('ion-item[data-cat="svago"]');
  await p.waitFor(`!!document.querySelector('[data-testid=cat-hidden]')`, 8000, 'modulo svago');
  await sleep(600);
  await p.eval(`document.querySelector('[data-testid=cat-hidden]').click()`);
  await sleep(200);
  await p.click('[data-testid=cat-save]');
  await p.waitFor(`document.querySelector('ion-item[data-cat="svago"]')?.innerText.includes('Nascosta')`, 8000, 'svago nascosta');

  await p.click('ion-item[data-cat="custom-pub"]');
  await p.waitFor(`!!document.querySelector('[data-testid=cat-merge]')`, 8000, 'modulo Pub');
  await sleep(600);
  await p.click('[data-testid=cat-merge]');
  await p.waitFor(`!!document.querySelector('ion-alert .alert-radio-group')`, 8000, 'scelta categoria');
  await sleep(400);
  await p.eval(`[...document.querySelectorAll('ion-alert button.alert-radio')].find(b => b.textContent.includes('Ristorante')).click()`);
  await sleep(200);
  await p.alertButton('Continua');
  await p.alertButton('Unisci');
  await sleep(500);
  assert.equal(await p.eval(`!!document.querySelector('ion-item[data-cat="custom-pub"]')`), false, 'Pub eliminata');
  ok('predefinita rinominata ("Modificata"), Svago nascosta, Pub unita in Ristorante');

  // ── Effetti: nel modulo spesa Svago non c'è, l'Analisi usa il nuovo nome ──────
  await p.goto(BASE + 'tabs/add-transaction');
  await p.waitFor(`!!document.querySelector('ion-select-option')`, 15000, 'modulo spesa');
  const options = await p.eval(`[...document.querySelectorAll('ion-select-option')].map(o => o.textContent.trim()).join('|')`);
  assert.ok(options.includes('Supermercato') && !options.includes('Svago') && !options.includes('Pub'), options);
  await p.goto(BASE + 'tabs/insights');
  await p.waitFor(`!!document.querySelector('.an-cat')`, 15000, 'analisi');
  await sleep(500);
  const after = await p.eval(`[...document.querySelectorAll('.an-cat')].map(b => b.dataset.cat + ':' + b.querySelector('.an-cat-name').textContent.trim())`);
  assert.ok(after.includes('spesa:Supermercato') && after.some(a => a.startsWith('ristorante')) && !after.some(a => a.startsWith('custom-pub')), after.join());
  ok('scelta categoria senza le nascoste; Analisi con nome nuovo e movimenti spostati');

  // ── Home personalizzabile ────────────────────────────────────────────────────
  await p.goto(BASE + 'tabs/dashboard');
  await p.waitFor(`!!document.querySelector('[data-testid=customize-home]')`, 15000, 'home');
  await sleep(800);
  assert.ok(/vedi tutte/i.test(await p.text()));
  await p.click('[data-testid=customize-home]');
  await p.waitFor(`!!document.querySelector('ion-alert .alert-checkbox-group')`, 8000, 'personalizza');
  await sleep(400);
  await p.eval(`[...document.querySelectorAll('ion-alert button.alert-checkbox')].find(b => b.textContent.includes('Movimenti recenti')).click();
    [...document.querySelectorAll('ion-alert button.alert-checkbox')].find(b => b.textContent.includes('12 mesi')).click(); true`);
  await sleep(200);
  await p.alertButton('Salva');
  await sleep(600);
  const home = await p.text();
  assert.ok(!/vedi tutte/i.test(home) && /andamento 12 mesi/i.test(home), 'sezione nascosta e 12 mesi');
  await p.goto(BASE + 'tabs/dashboard');
  await p.waitFor(`!!document.querySelector('[data-testid=customize-home]')`, 15000, 'home');
  await sleep(800);
  assert.ok(!/vedi tutte/i.test(await p.text()), 'scelta ricordata');
  ok('Home: "Movimenti recenti" nascosti e andamento su 12 mesi, scelta ricordata');

  // ── Dati cifrati e nessun errore ─────────────────────────────────────────────
  const raw = await p.eval(`localStorage.getItem('finanzai_custom_categories') + localStorage.getItem('finanzai_transactions')`);
  assert.ok(!raw.includes('Supermercato') && !raw.includes('Esselunga'), 'archivio cifrato');
  const errors = p.logs.filter(l => /ECCEZIONE|console.error|Content Security Policy|Refused to/i.test(l));
  assert.deepEqual(errors, [], errors.join('\n'));
  ok('categorie e movimenti restano cifrati; nessun errore e nessuna violazione della CSP');
  console.log('\nTUTTO OK');
} catch (e) {
  console.error('FALLITO:', e.message);
  process.exitCode = 1;
} finally {
  browser.close();
}
