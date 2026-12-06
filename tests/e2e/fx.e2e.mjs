// Test E2E delle spese in valuta estera (web, come la PWA su iPhone).
// Spesa in sterline con il cambio BCE scaricato, controvalore in euro nei totali, importo originale sulla card,
// cambio inserito a mano, valuta ricordata per la spesa successiva, funzionamento offline con il cambio salvato.
// Prerequisiti come security.e2e.mjs (build web, server su 8765, Edge con debug su 9333). Serve internet (BCE).
// Uso: node tests/e2e/fx.e2e.mjs
import assert from 'node:assert/strict';
import { connectBrowser, sleep } from './cdp.mjs';

const BASE = process.env.E2E_URL ?? 'http://localhost:8765/FinanzAi/';
const browser = await connectBrowser();
let step = 0;
const ok = msg => console.log(`ok ${++step}`, msg);

async function newExpense(p, title, amount) {
  await p.goto(BASE + 'tabs/add-transaction');
  await p.waitFor(`!!document.querySelector('[data-testid=amount-input]')`, 20000, 'modulo');
  await sleep(500);
  await p.type('[data-testid=amount-input]', amount);
  await p.type('[data-testid=title-input]', title);
}

async function pickCurrency(p, code) {
  await p.click('[data-testid=currency-btn]');
  await p.waitFor(`[...document.querySelectorAll('ion-action-sheet button')].some(b => b.textContent.includes('${code}'))`, 8000, 'elenco valute');
  await sleep(400);
  await p.eval(`[...document.querySelectorAll('ion-action-sheet button')].find(b => b.textContent.includes('${code} ·')).click()`);
  await sleep(600);
}

try {
  const p = await browser.newPage('valute');
  await p.goto(BASE + 'manifest.webmanifest');
  await p.eval(`localStorage.clear(); localStorage.setItem('finanzai_onboarded','1'); localStorage.setItem('finanzai_seeded','1'); true`);

  // ── Spesa in sterline con cambio BCE ─────────────────────────────────────────
  await newExpense(p, 'Pret a Manger', '10');
  await pickCurrency(p, 'GBP');
  const label = await p.waitFor(`(() => { const t = document.querySelector('[data-testid=fx-line]')?.textContent || ''; return t.includes('BCE') ? t : ''; })()`, 15000, 'cambio BCE');
  assert.match(label, /≈ 1\d,\d\d\s€/, label);   // Intl usa uno spazio non separabile prima di €
  assert.ok(label.includes('1 £ ='), label);
  await p.click('[data-testid=tx-save]');
  await p.waitFor(`location.pathname.endsWith('/tabs/transactions')`, 8000, 'salvataggio');
  // sulla card: importo grande in sterline, sotto in piccolo il controvalore in euro
  await p.waitFor(`document.querySelector('[data-testid=tx-original]')?.textContent.includes('€')`, 8000, 'euro sotto le sterline');
  const card = await p.eval(`document.querySelector('app-transaction-card .tx-amount').innerText`);
  assert.ok(/-10,00\s?£/.test(card) && /≈ 1\d,\d\d\s?€/.test(card), card);
  ok(`10 £ convertite in euro con il cambio BCE: "${label.trim()}"`);

  // ── Valuta ricordata + cambio inserito a mano ────────────────────────────────
  await newExpense(p, 'Taxi', '20');
  await p.waitFor(`document.querySelector('[data-testid=currency-btn]')?.textContent.includes('£')`, 8000, 'sterlina ricordata');
  await p.waitFor(`document.querySelector('[data-testid=fx-line]')?.textContent.includes('1 £')`, 15000, 'cambio');
  await p.click('[data-testid=fx-line]');
  await p.alert(['1.25'], 'OK');
  const manual = await p.eval(`document.querySelector('[data-testid=fx-line]').textContent`);
  assert.ok(manual.includes('25,00') && manual.includes('inserito da te'), manual);
  await p.click('[data-testid=tx-save]');
  // card: "-20,00 £" grande, "≈ 25,00 €" sotto
  await p.waitFor(`document.body.innerText.includes('-20,00') && document.body.innerText.includes('≈ 25,00')`, 8000, 'spesa con cambio manuale');
  ok('valuta ricordata per la spesa successiva; cambio a mano 1 £ = 1,25 € → 20 £ = 25,00 €');

  // ── Offline: cambio salvato sul telefono ─────────────────────────────────────
  await p.offline(true);
  await newExpense(p, 'Museo', '5');
  await p.waitFor(`(() => { const t = document.querySelector('[data-testid=fx-line]')?.textContent || ''; return t.includes('salvato') || t.includes('BCE'); })()`, 15000, 'cambio offline');
  await p.click('[data-testid=tx-save]');
  await p.waitFor(`document.body.innerText.includes('Museo')`, 8000, 'spesa offline');
  await p.offline(false);
  ok('offline: usato il cambio salvato sul telefono');

  // ── Tornati in euro ──────────────────────────────────────────────────────────
  await newExpense(p, 'Bar sotto casa', '3');
  await pickCurrency(p, 'EUR');
  assert.ok(!(await p.eval(`!!document.querySelector('[data-testid=fx-line]')`)));
  await p.click('[data-testid=tx-save]');
  await p.waitFor(`document.body.innerText.includes('Bar sotto casa')`, 8000, 'spesa in euro');
  ok('di nuovo in euro: nessuna conversione');

  const csp = p.logs.filter(l => /Content Security Policy|Refused to/i.test(l));
  assert.deepEqual(csp, [], 'nessuna violazione della CSP');
  ok('nessuna violazione della CSP (api.frankfurter.dev autorizzato)');
  console.log('\nTUTTO OK');
} catch (e) {
  console.error('FALLITO:', e.message);
  process.exitCode = 1;
} finally {
  browser.close();
}
