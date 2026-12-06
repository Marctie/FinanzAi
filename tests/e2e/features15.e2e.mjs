// Test E2E delle funzioni 1.5.0: accesso dal web, suggerimento categorie (titolo + note + storico), ricorrenti,
// andamento per giorno/settimana/mese/anno, stima di fine mese, promemoria di backup, nessun errore in console.
// Prerequisiti come security.e2e.mjs (build web, server su 8765, Edge con debug su 9333).
// Uso: node tests/e2e/features15.e2e.mjs
import assert from 'node:assert/strict';
import { connectBrowser, sleep } from './cdp.mjs';

const BASE = process.env.E2E_URL ?? 'http://localhost:8765/FinanzAi/';
const browser = await connectBrowser();
let step = 0;
const ok = msg => console.log(`ok ${++step}`, msg);

const pad = n => String(n).padStart(2, '0');
const now = new Date();
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = n => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
let n = 0;
const tx = (date, amount, category, title, extra = {}) => ({
  id: `e2e-${++n}`, type: 'expense', amount, currency: 'EUR', category, date, title, notes: '',
  isRecurring: false, recurringId: null, profileId: 'default', ...extra,
});
const transactions = [
  tx(daysAgo(1), 12.5, 'casa', 'Tigotà'), tx(daysAgo(20), 9.9, 'casa', 'Tigotà'), tx(daysAgo(45), 7, 'casa', 'Tigotà'),
  tx(daysAgo(2), 45, 'spesa', 'Esselunga'), tx(daysAgo(9), 60, 'spesa', 'Esselunga'), tx(daysAgo(16), 38, 'spesa', 'Lidl'),
  tx(daysAgo(3), 3.2, 'ristorante', 'Caffè'), tx(daysAgo(4), 2.8, 'ristorante', 'Caffè'), tx(daysAgo(40), 25, 'svago', 'Cinema'),
  tx(daysAgo(70), 120, 'shopping', 'Zara'), tx(daysAgo(100), 300, 'viaggi', 'Ryanair'),
  tx(daysAgo(5), 1800, 'stipendio', 'Stipendio', { type: 'income' }), tx(daysAgo(36), 1800, 'stipendio', 'Stipendio', { type: 'income' }),
];

const p = await browser.newPage('v15');
const errors = () => p.logs.filter(l => l.startsWith('ECCEZIONE'));
const go = async path => { await p.goto(BASE + path); await sleep(500); };

try {
  await p.goto(BASE + 'manifest.webmanifest');
  await p.eval(`localStorage.clear();
    localStorage.setItem('finanzai_onboarded','1'); localStorage.setItem('finanzai_seeded','1');
    localStorage.setItem('finanzai_transactions', ${JSON.stringify(JSON.stringify(transactions))});
    true`);

  // ── 1. Accesso dal web ─────────────────────────────────────────────────────────
  await go('tabs/dashboard');
  await p.waitFor(`!!document.querySelector('[data-testid=web-login]')`, 20000, 'invito ad accedere sul web');
  await p.click('[data-testid=web-login-btn]');
  await p.waitFor(`!!document.querySelector('ion-modal app-auth [data-testid=auth-email]')`, 8000, 'modulo di accesso');
  await p.eval(`document.querySelector('ion-modal').dismiss(); true`);
  await sleep(500);
  await p.click('[data-testid=home-account]');
  await p.waitFor(`!!document.querySelector('ion-modal app-auth')`, 8000, 'accesso dall\'icona account');
  await p.eval(`document.querySelector('ion-modal').dismiss(); true`);
  await sleep(500);
  await p.eval(`[...document.querySelectorAll('[data-testid=web-login] ion-button')].find(b => b.textContent.includes('Non ora')).click(); true`);
  await go('tabs/dashboard');
  await p.waitFor(`!!document.querySelector('[data-testid=home-account]')`, 15000, 'home');
  assert.equal(await p.eval(`!!document.querySelector('[data-testid=web-login]')`), false, '"Non ora" ricordato');
  ok('web: invito ad accedere in Home, icona account sempre visibile, "Non ora" ricordato');

  // ── 2. Stima di fine mese e promemoria backup ──────────────────────────────────
  await p.waitFor(`!!document.querySelector('[data-testid=forecast-net]')`, 10000, 'stima di fine mese');
  const fc = await p.eval(`document.querySelector('[data-testid=forecast]').innerText`);
  assert.ok(/Saldo previsto/.test(fc) && /Uscite/.test(fc) && /Entrate/.test(fc), fc);
  assert.equal(await p.eval(`!!document.querySelector('[data-testid=backup-reminder]')`), true, 'promemoria backup');
  await p.eval(`[...document.querySelectorAll('[data-testid=backup-reminder] ion-button')].find(b => b.textContent.includes('Dopo')).click(); true`);
  await sleep(300);
  assert.equal(await p.eval(`!!document.querySelector('[data-testid=backup-reminder]')`), false);
  ok('Home: stima di fine mese (saldo, uscite, entrate) e promemoria di backup rimandabile');

  // ── 3. Suggerimento categoria: note, storico, scelta manuale rispettata ────────
  await go('tabs/add-transaction');
  await p.type('[data-testid=amount-input]', '9');
  await p.type('[data-testid=title-input]', 'Pagamento POS');
  await p.type('[data-testid=notes-input]', 'antibiotico in farmacia');
  await sleep(500);
  let cat = await p.eval(`document.querySelector('[data-testid=category-select]').value`);
  assert.equal(cat, 'salute', 'dalla nota → Salute');
  assert.equal(await p.eval(`!!document.querySelector('[data-testid=cat-suggest] [data-sugg=salute]')`), true);
  await p.type('[data-testid=notes-input]', '');
  await p.type('[data-testid=title-input]', 'Tigotà');
  await sleep(500);
  cat = await p.eval(`document.querySelector('[data-testid=category-select]').value`);
  assert.equal(cat, 'casa', 'dallo storico → Casa');
  const why = await p.eval(`document.querySelector('.cat-suggest-why')?.textContent ?? ''`);
  assert.match(why, /altre volte/);
  await p.click('[data-sugg=casa]');
  await p.type('[data-testid=notes-input]', 'cena al ristorante');
  await sleep(500);
  assert.equal(await p.eval(`document.querySelector('[data-testid=category-select]').value`), 'casa', 'scelta manuale non sovrascritta');
  ok('categoria: dalla nota (farmacia → Salute), dallo storico (Tigotà → Casa), scelta manuale rispettata');

  // ── 4. "Ripeti ogni mese" da un movimento: una regola, nessun doppione ─────────
  await p.type('[data-testid=title-input]', 'Palestra');
  await p.type('[data-testid=amount-input]', '40');
  await p.eval(`document.querySelector('[data-testid=make-recurring]').click(); true`);
  await sleep(200);
  await p.click('[data-testid=tx-save]');
  await sleep(800);
  await go('tabs/recurring');
  await p.waitFor(`!!document.querySelector('[data-rule="Palestra"]')`, 10000, 'regola Palestra');
  const palestra = await p.eval(`JSON.parse(localStorage.getItem('finanzai_transactions') || 'null')`).catch(() => null);
  assert.equal(palestra, null, 'i movimenti restano cifrati');
  await go('tabs/transactions');
  await sleep(600);
  const palCount = await p.eval(`[...document.querySelectorAll('app-transaction-card')].filter(c => c.textContent.includes('Palestra')).length`);
  assert.equal(palCount, 1, 'un solo movimento Palestra');
  ok('"Ripeti ogni mese": regola creata, primo movimento non duplicato, dati sempre cifrati');

  // ── 5. Nuova ricorrenza automatica e una da confermare ─────────────────────────
  await go('tabs/recurring');
  await p.click('[data-testid=rec-add]');
  await p.waitFor(`!!document.querySelector('ion-modal [data-testid=rec-amount]')`, 8000, 'modulo ricorrenza');
  await p.type('ion-modal [data-testid=rec-amount]', '700');
  await p.type('ion-modal [data-testid=rec-title]', 'Affitto');
  await sleep(300);
  const desc = await p.eval(`document.querySelector('[data-testid=rec-desc]').textContent`);
  assert.match(desc, new RegExp(`Ogni mese, il giorno ${now.getDate()}|Ogni mese, l.ultimo giorno`));
  await p.click('ion-modal [data-testid=rec-save]');
  await sleep(900);
  await p.waitFor(`!!document.querySelector('[data-rule="Affitto"]')`, 8000, 'regola Affitto');
  const totalExp = await p.eval(`document.querySelector('[data-testid=rec-total-expense]').textContent`);
  assert.ok(totalExp.includes('740'), 'fisse al mese 700 + 40: ' + totalExp);

  await p.click('[data-testid=rec-add]');
  await p.waitFor(`!!document.querySelector('ion-modal [data-testid=rec-amount]')`, 8000, 'modulo ricorrenza 2');
  await p.type('ion-modal [data-testid=rec-amount]', '80');
  await p.type('ion-modal [data-testid=rec-title]', 'Bolletta luce');
  await p.click('ion-modal [data-testid=rec-confirm-mode]');
  await p.click('ion-modal [data-testid=rec-save]');
  await sleep(900);
  await p.waitFor(`!!document.querySelector('[data-testid=rec-pending]')`, 8000, 'scadenza da confermare');
  await go('tabs/dashboard');
  await p.waitFor(`!!document.querySelector('[data-testid=home-pending]')`, 10000, 'da confermare in Home');
  await p.eval(`document.querySelector('[data-testid=home-pending] ion-button').click(); true`);
  await sleep(700);
  assert.equal(await p.eval(`!!document.querySelector('[data-testid=home-pending]')`), false, 'confermata');
  await go('tabs/transactions');
  await sleep(700);
  const t = await p.text();
  assert.ok(t.includes('Affitto') && t.includes('Bolletta luce'), 'movimenti ricorrenti registrati');
  // dopo un riavvio non si duplica nulla
  await go('tabs/transactions');
  await sleep(700);
  const aff = await p.eval(`[...document.querySelectorAll('app-transaction-card')].filter(c => c.textContent.includes('Affitto')).length`);
  assert.equal(aff, 1, 'Affitto una sola volta dopo il riavvio');
  ok('ricorrenze: automatica registrata oggi, "da confermare" confermata dalla Home, nessun doppione al riavvio');

  // ── 6. Andamento per giorno / settimana / mese / anno ──────────────────────────
  await go('tabs/trends');
  for (const g of ['day', 'week', 'month', 'year']) {
    await p.click(`[data-gran=${g}]`);
    await sleep(500);
    const exp = await p.eval(`document.querySelector('[data-testid=tr-expense]')?.textContent ?? ''`);
    const inc = await p.eval(`document.querySelector('[data-testid=tr-income]')?.textContent ?? ''`);
    assert.ok(/€/.test(exp) && /€/.test(inc), `${g}: ${exp} / ${inc}`);
    assert.equal(await p.eval(`!!document.querySelector('app-trends canvas')`), true, 'grafico ' + g);
    const rows = await p.eval(`document.querySelectorAll('.tr-row').length`);
    assert.ok(rows >= 1, 'righe ' + g);
  }
  await p.click('[data-gran=month]');
  await sleep(400);
  await p.eval(`document.querySelector('.tr-row').click(); true`);
  await sleep(400);
  assert.equal(await p.eval(`!!document.querySelector('.tr-detail')`), true, 'dettaglio del mese');
  const tt = await p.text();
  assert.ok(/Spese fisse e variabili/.test(tt) && /Piccole e grandi spese/.test(tt) && /Abitudini/.test(tt), 'altre analisi');
  await p.click('[data-testid=tr-view-expense]');
  await sleep(300);
  ok('andamento: giorno, settimana, mese, anno con entrate e uscite separate, dettaglio del periodo, altre analisi');

  // ── 7. Nessun errore ───────────────────────────────────────────────────────────
  assert.deepEqual(errors(), []);
  ok('nessuna eccezione JavaScript');
  console.log('\nTUTTO OK');
} catch (e) {
  console.error('FALLITO:', e.message);
  console.error(p.logs.slice(-8).join('\n'));
  process.exitCode = 1;
} finally {
  browser.close();
}
