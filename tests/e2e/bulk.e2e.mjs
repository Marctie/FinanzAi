// Test E2E dell'inserimento massivo (Altro → Backup e dati → Inserimento massivo): spese in sterline convertite al
// cambio BCE del giorno, anteprima per giorno e per categoria, categoria mancante creata, righe sbagliate scartate,
// doppioni non selezionati, reinserimento dello stesso elenco senza doppioni. Serve internet (cambi BCE).
// Prerequisiti come security.e2e.mjs. Uso: node tests/e2e/bulk.e2e.mjs
import assert from 'node:assert/strict';
import { connectBrowser, sleep } from './cdp.mjs';

const BASE = process.env.E2E_URL ?? 'http://localhost:8765/FinanzAi/';
const browser = await connectBrowser();
let step = 0;
const ok = msg => console.log(`ok ${++step}`, msg);
const toast = text => `[...document.querySelectorAll('ion-toast')].some(t => String(t.message || '').includes(${JSON.stringify(text)}))`;

const LIST = `data;importo;valuta;titolo;categoria;note
30/11/2026;12,50;GBP;Pret A Manger;Ristorante;pranzo
30/11/2026;£8,90;;Tube;Trasporti;Oyster
01/12/2026;35;GBP;Primark;Shopping;
01/12/2026;22;GBP;British Museum shop;Souvenir;cartoline
02/12/2026;abc;GBP;Riga rotta;;
02/12/2026;4,20;;Caffè Nero;;`;

const p = await browser.newPage('bulk');
/** Scrive nella textarea nativa e avvisa Angular. */
const fill = text => p.eval(`(() => { const t = document.querySelector('ion-modal [data-testid=bulk-text]');
  t.value = ${JSON.stringify(text)}; t.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
const open = async () => {
  await p.goto(BASE + 'tabs/settings');
  await p.waitFor(`!!document.querySelector('[data-testid=bulk-open]')`, 20000, 'voce inserimento massivo');
  await p.click('[data-testid=bulk-open]');
  await p.waitFor(`!!document.querySelector('ion-modal [data-testid=bulk-text]')`, 8000, 'modale');
};
try {
  await p.goto(BASE + 'manifest.webmanifest');
  await p.eval(`localStorage.clear(); localStorage.setItem('finanzai_onboarded','1'); localStorage.setItem('finanzai_seeded','1');
    localStorage.setItem('finanzai_web_login_dismissed','1'); true`);

  // ── 1. Anteprima: valuta predefinita GBP, righe per giorno, errori, categoria mancante ──
  await open();
  await fill(LIST);
  await p.eval(`document.querySelector('[data-testid=bulk-currency]').value = 'GBP'; document.querySelector('[data-testid=bulk-currency]').dispatchEvent(new CustomEvent('ionChange', { detail: { value: 'GBP' } })); true`);
  await sleep(300);
  await p.click('ion-modal [data-testid=bulk-analyze]');
  await p.waitFor(`!!document.querySelector('[data-testid=bulk-summary]')`, 8000, 'anteprima');
  await p.waitFor(`!document.querySelector('.bulk-warn ion-spinner')`, 30000, 'cambi BCE');
  await sleep(300);
  const rows = await p.eval(`document.querySelectorAll('.bulk-row').length`);
  assert.equal(rows, 5, 'righe valide');
  assert.equal(await p.eval(`document.querySelectorAll('.bulk-day').length`), 3, 'tre giorni');
  assert.match(await p.eval(`document.querySelector('[data-testid=bulk-errors]').textContent`), /riga 6/);
  const text = await p.eval(`document.querySelector('ion-modal app-bulk-import').innerText`);
  assert.ok(/Categorie non trovate: Souvenir/.test(text), "categoria mancante segnalata: " + text.slice(0, 900));
  assert.ok((text.match(/≈/g) ?? []).length === 5, 'tutte convertite in euro (Caffè Nero in GBP per la valuta predefinita)');
  await p.click('ion-modal [data-testid=bulk-create-cats]');
  await sleep(300);
  const total = await p.eval(`document.querySelector('[data-testid=bulk-total]').textContent`);
  assert.match(total, /€/);
  ok(`anteprima: 5 spese in sterline su 3 giorni, riga sbagliata scartata, categoria "Souvenir" creata, totale ${total.trim()}`);

  // ── 2. Inserimento ─────────────────────────────────────────────────────────────
  await p.click('ion-modal [data-testid=bulk-import]');
  await p.waitFor(toast('Per categoria'), 15000, 'avviso inserimento con il riepilogo');
  const header = await p.eval(`[...document.querySelectorAll('ion-toast')].map(t => t.header || '').find(h => h.startsWith('Inseriti')) ?? [...document.querySelectorAll('ion-toast')].map(t => (t.className + ':' + t.header + ':' + t.message).slice(0, 120)).join(' || ')`);
  assert.match(header, /^Inseriti 5 movimenti · uscite/);
  await p.goto(BASE + 'tabs/transactions');
  // la pagina Movimenti mostra il mese corrente: le 3 spese di dicembre (le 2 del 30 novembre sono nel mese prima)
  await p.waitFor(`document.querySelectorAll('app-transaction-card').length >= 3`, 15000, 'movimenti');
  const cards = await p.eval(`[...document.querySelectorAll('app-transaction-card')].map(c => c.textContent)`);
  assert.ok(cards.some(c => c.includes('Primark') && c.includes('£')), 'importo originale in sterline sulla card');
  assert.ok(cards.some(c => c.includes('British Museum shop') && c.includes('Souvenir')), 'nuova categoria assegnata');
  ok('5 movimenti aggiunti, con importo originale in £ e categoria creata');

  // ── 3. Stesso elenco di nuovo: tutto già presente ────────────────────────────────
  await open();
  await fill(LIST);
  await p.eval(`document.querySelector('[data-testid=bulk-currency]').value = 'GBP'; document.querySelector('[data-testid=bulk-currency]').dispatchEvent(new CustomEvent('ionChange', { detail: { value: 'GBP' } })); true`);
  await sleep(300);
  await p.click('ion-modal [data-testid=bulk-analyze]');
  await p.waitFor(`!!document.querySelector('[data-testid=bulk-summary]')`, 8000, 'anteprima 2');
  await sleep(1500);
  assert.equal(await p.eval(`document.querySelectorAll('.bulk-row.off').length`), 5, 'tutti segnati come già presenti');
  assert.equal(await p.eval(`document.querySelector('ion-modal [data-testid=bulk-import]').disabled`), true);
  ok('reinserire lo stesso elenco: 5 già presenti, nulla da aggiungere');

  // ── 4. (facoltativo) file vero: BULK_FILE=percorso.csv — non va mai nel repository ──
  if (process.env.BULK_FILE) {
    const { readFileSync } = await import('node:fs');
    const content = readFileSync(process.env.BULK_FILE, 'utf8');
    await p.cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape' });
    await p.eval(`document.querySelector('ion-modal')?.dismiss(); true`);
    await sleep(500);
    await open();
    await fill(content);
    await p.click('ion-modal [data-testid=bulk-analyze]');
    await p.waitFor(`!!document.querySelector('[data-testid=bulk-summary]')`, 8000, 'anteprima file');
    await sleep(800);
    const n = await p.eval(`document.querySelectorAll('.bulk-row:not(.off)').length`);
    const tot = await p.eval(`document.querySelector('[data-testid=bulk-total]').textContent.trim()`);
    const errs = await p.eval(`document.querySelector('[data-testid=bulk-errors]')?.textContent ?? ''`);
    await p.click('ion-modal [data-testid=bulk-import]');
    await p.waitFor(toast('Per categoria'), 15000, 'riepilogo file');
    const body = await p.eval(`document.querySelector('ion-toast.insert-toast').header + ' | ' + document.querySelector('ion-toast.insert-toast').message`);
    ok(`file vero: ${n} righe, totale ${tot}${errs ? ', ERRORI ' + errs : ''} → ${body}`);
  }

  assert.deepEqual(p.logs.filter(l => l.startsWith('ECCEZIONE')), []);
  console.log('\nTUTTO OK');
} catch (e) {
  console.error('FALLITO:', e.message);
  process.exitCode = 1;
} finally {
  browser.close();
}
