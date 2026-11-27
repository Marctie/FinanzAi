// Test E2E della sicurezza dei dati sul dispositivo (web, come la PWA su iPhone).
// 1. dati in chiaro di una versione precedente → cifrati al primo avvio, l'app li mostra comunque
// 2. PIN attivato dalle Impostazioni → al riavvio l'app NON si carica senza PIN; PIN sbagliato rifiutato
// 3. backup cifrato con password ripristinato da file
// 4. tema chiaro/scuro, importi nascosti, nessuna violazione della Content-Security-Policy
//
// Prerequisiti: npm run build:web; node tests/e2e/serve.mjs www 8765;
//               Edge con --headless=new --remote-debugging-port=9333
// Uso: node tests/e2e/security.e2e.mjs
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { connectBrowser, sleep } from './cdp.mjs';
import { sealWithPassword } from '../../src/app/core/crypto.util.ts';

const BASE = process.env.E2E_URL ?? 'http://localhost:8765/FinanzAi/';
const PIN = '482917';
const MARKER = 'Spesa MARCATORE-' + Date.now();

const tx = (id, title, amount, type = 'expense') => ({
  id, type, amount, currency: 'EUR', category: 'spesa', date: new Date().toISOString().slice(0, 10), title,
  notes: '', isRecurring: false, recurringId: null, profileId: 'default', paymentMethod: 'card',
});

const browser = await connectBrowser();
let step = 0;
const ok = msg => console.log(`ok ${++step}`, msg);
try {
  const p = await browser.newPage('sicurezza');

  // ── 1. Migrazione dei dati in chiaro ─────────────────────────────────────────
  await p.goto(BASE + 'manifest.webmanifest');
  await p.eval(`(() => {
    localStorage.clear();
    localStorage.setItem('finanzai_onboarded', '1');
    localStorage.setItem('finanzai_seeded', '1');
    localStorage.setItem('finanzai_transactions', ${JSON.stringify(JSON.stringify([tx('t1', MARKER, 42.5)]))});
    localStorage.setItem('finanzai_sync_base', '{"version":3,"data":{"transactions":[{"id":"t1","title":"vecchia copia"}]}}');
    return true;
  })()`);
  await p.goto(BASE + 'tabs/transactions');
  await p.waitFor(`!!document.querySelector('ion-tab-bar')`, 30000, 'avvio app');
  await p.waitFor(`document.body.innerText.includes(${JSON.stringify(MARKER)})`, 15000, 'movimento visibile');
  await sleep(500);
  const raw = await p.eval(`localStorage.getItem('finanzai_transactions')`);
  assert.ok(raw.startsWith('enc1:'), 'i movimenti devono essere cifrati');
  assert.ok(!raw.includes('MARCATORE'), 'il testo cifrato non deve contenere i dati');
  assert.equal(await p.eval(`localStorage.getItem('finanzai_sync_base')`), null, 'copia di sincronizzazione vecchia rimossa');
  const meta = JSON.parse(await p.eval(`localStorage.getItem('finanzai_vault')`));
  assert.equal(meta.mode, 'device');
  const dump = await p.eval(`JSON.stringify(Object.entries(localStorage))`);
  assert.ok(!dump.includes('MARCATORE'), 'nessun dato in chiaro nel localStorage');
  ok('dati in chiaro della versione precedente cifrati, app funzionante');

  // ── Tema e importi nascosti ──────────────────────────────────────────────────
  await p.click('ion-tab-button[tab="settings"]');
  await p.waitFor(`!!document.querySelector('[data-testid="theme-dark"]')`, 10000, 'impostazioni');
  await p.click('[data-testid="theme-dark"]');
  assert.ok(await p.eval(`document.documentElement.classList.contains('ion-palette-dark')`));
  await p.click('[data-testid="theme-light"]');
  assert.ok(!(await p.eval(`document.documentElement.classList.contains('ion-palette-dark')`)));
  assert.equal(await p.eval(`getComputedStyle(document.body).backgroundColor`), 'rgb(244, 246, 250)', 'sfondo chiaro');
  ok('tema chiaro/scuro applicato all\'intera pagina');

  await p.click('ion-tab-button[tab="dashboard"]');
  await p.click('[data-testid="toggle-amounts"]');
  assert.ok(await p.eval(`document.documentElement.classList.contains('fz-hide-amounts')`));
  assert.ok((await p.eval(`getComputedStyle(document.querySelector('.saldo-amount')).filter`)).includes('blur'));
  await p.click('[data-testid="toggle-amounts"]');
  assert.ok(!(await p.eval(`document.documentElement.classList.contains('fz-hide-amounts')`)));
  ok('importi nascosti e mostrati con l\'occhio in Home');

  // ── 2. PIN ──────────────────────────────────────────────────────────────────
  const typePin = async pin => {
    await p.waitFor(`document.querySelectorAll('.fz-lock .fz-key').length >= 10`, 10000, 'tastierino');
    for (const d of pin) {
      await p.eval(`[...document.querySelectorAll('.fz-lock:last-of-type .fz-key')].find(b => b.textContent === '${d}').click()`);
      await sleep(60);
    }
  };
  await p.click('ion-tab-button[tab="settings"]');
  await p.click('[data-testid="lock-enable"]');
  await p.waitFor(`[...document.querySelectorAll('ion-action-sheet button')].some(b => b.textContent.includes('PIN'))`, 8000, 'scelta PIN');
  await sleep(400);
  await p.eval(`[...document.querySelectorAll('ion-action-sheet button')].find(b => b.textContent.includes('PIN')).click()`);
  await sleep(700);
  await typePin('123456');                                     // troppo facile: rifiutato
  await p.waitFor(`document.querySelector('.fz-lock-error')?.textContent.includes('facile')`, 5000, 'PIN debole rifiutato');
  await typePin(PIN);
  await sleep(700);
  await typePin(PIN);                                          // conferma
  await p.waitFor(`JSON.parse(localStorage.getItem('finanzai_vault')).mode === 'pin'`, 20000, 'PIN salvato');
  await p.waitFor(`!document.querySelector('.fz-lock')`, 8000, 'richiesta chiusa');
  await p.waitFor(`document.body.innerText.includes('Dati protetti dal blocco')`, 8000, 'stato aggiornato');
  ok('PIN attivato dalle Impostazioni (PIN debole rifiutato)');

  // Riavvio: l'app non deve caricarsi senza PIN.
  await p.goto(BASE + 'tabs/transactions');
  await p.waitFor(`!!document.querySelector('.fz-lock .fz-key')`, 15000, 'schermata di blocco');
  await sleep(1500);
  assert.ok(!(await p.eval(`!!document.querySelector('ion-tab-bar')`)), 'senza PIN l\'app non deve partire');
  assert.ok(!(await p.eval(`document.body.innerText.includes(${JSON.stringify(MARKER)})`)));
  await typePin('000000');
  await p.waitFor(`document.querySelector('.fz-lock-error')?.textContent.includes('errato')`, 15000, 'PIN errato');
  assert.ok(!(await p.eval(`!!document.querySelector('ion-tab-bar')`)));
  ok('al riavvio serve il PIN; PIN sbagliato rifiutato');

  await typePin(PIN);
  await p.waitFor(`!!document.querySelector('ion-tab-bar')`, 30000, 'app sbloccata');
  await p.waitFor(`document.body.innerText.includes(${JSON.stringify(MARKER)})`, 15000, 'dati dopo lo sblocco');
  assert.equal(await p.eval(`localStorage.getItem('finanzai_vault_attempts')`), null, 'tentativi azzerati');
  ok('PIN giusto: app e dati di nuovo disponibili');

  // ── 3. Ripristino di un backup cifrato da file ───────────────────────────────
  const RESTORED = 'Ristorante RIPRISTINATO';
  const inner = { app: 'finanzai', backupVersion: 2, exportedAt: new Date().toISOString(), data: {
    transactions: [tx('r1', RESTORED, 30)], budgets: [], goals: [], preferences: {}, customCategories: [], loyaltyCards: [] } };
  const { createHash } = await import('node:crypto');
  inner.checksum = createHash('sha256').update(JSON.stringify(inner.data)).digest('hex');
  const file = { app: 'finanzai', backupVersion: 2, encrypted: true, exportedAt: inner.exportedAt,
    payload: await sealWithPassword(inner, 'password-backup-1', 100_000) };
  const dir = mkdtempSync(join(tmpdir(), 'fz-'));
  const path = join(dir, 'backup.json');
  writeFileSync(path, JSON.stringify(file));

  await p.click('ion-tab-button[tab="settings"]');
  await sleep(800);
  await p.setFile('[data-testid="backup-file"]', path);
  await p.alertButton('Ripristina');
  await p.alert(['password-sbagliata'], 'OK');
  await p.waitFor(`[...document.querySelectorAll('ion-toast')].some(t => (t.message||'').includes('Password errata'))`, 20000, 'password sbagliata');
  await p.setFile('[data-testid="backup-file"]', path);
  await p.alertButton('Ripristina');
  await p.alert(['password-backup-1'], 'OK');
  await p.waitFor(`[...document.querySelectorAll('ion-toast')].some(t => (t.message||'').includes('Ripristinati 1 movimenti'))`, 20000, 'ripristino');
  await p.click('ion-tab-button[tab="transactions"]');
  await p.waitFor(`document.body.innerText.includes(${JSON.stringify(RESTORED)})`, 10000, 'movimento ripristinato');
  ok('backup cifrato: password sbagliata rifiutata, password giusta ripristina');

  // ── 4. CSP ───────────────────────────────────────────────────────────────────
  const csp = await p.eval(`document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content ?? ''`);
  assert.ok(csp.includes("default-src 'self'") && csp.includes("object-src 'none'"), 'CSP presente');
  const violations = p.logs.filter(l => /Content Security Policy|Refused to/i.test(l));
  assert.deepEqual(violations, [], 'nessuna violazione della CSP');
  ok('Content-Security-Policy attiva, nessuna violazione');

  const errors = p.logs.filter(l => !/favicon|Failed to load resource: net::ERR_INTERNET_DISCONNECTED/i.test(l));
  if (errors.length) console.log('Avvisi nella console:', errors);
  console.log('\nTUTTO OK');
} catch (e) {
  console.error('FALLITO:', e.message);
  process.exitCode = 1;
} finally {
  browser.close();
}
