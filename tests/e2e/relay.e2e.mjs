// Test E2E reale del PASSAGGIO TRA DISPOSITIVI contro il vero progetto Supabase.
// Due dispositivi dello stesso account in contesti isolati: "iPhone" (principale) e "computer" (invia).
// - il principale manda una copia cifrata dei dati, il computer la riceve e la copia sparisce dal cloud;
// - un movimento aggiunto e uno eliminato sul computer arrivano al principale e la casella sul cloud si svuota;
// - sul server c'è solo testo cifrato; il backup sul cloud non viene toccato dal passaggio.
// L'account di prova si elimina da solo alla fine (funzione delete_my_account), anche se il test fallisce.
// Prerequisiti come security.e2e.mjs (build web, server su 8765, Edge con debug su 9333) + internet.
// Uso: node tests/e2e/relay.e2e.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { connectBrowser, sleep } from './cdp.mjs';

const BASE = process.env.E2E_URL ?? 'http://localhost:8765/FinanzAi/';
const envFile = readFileSync(new URL('../../src/environments/environment.prod.ts', import.meta.url), 'utf8');
const SUPA = /url:\s*'([^']+)'/.exec(envFile)[1];
const KEY = /publishableKey:\s*'([^']+)'/.exec(envFile)[1];
const run = Date.now().toString(36);
const U = { name: 'Relay' + run.slice(-3), email: `e2e-relay-${run}@example.org`, password: 'Prova-Relay-1234!' };
const RELAY_PW = 'passaggio-segreto-9';

let step = 0;
const ok = msg => console.log(`ok ${++step} - ${msg}`);
const browser = await connectBrowser();

/** Token dell'utente di prova (accesso diretto all'API, come farebbe l'app). */
async function token() {
  const r = await fetch(`${SUPA}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: U.email, password: U.password }),
  });
  if (!r.ok) return null;
  return (await r.json()).access_token;
}
async function cloudRow(tk) {
  const r = await fetch(`${SUPA}/rest/v1/personal_data?select=data`, { headers: { apikey: KEY, Authorization: `Bearer ${tk}` } });
  return (await r.json())[0]?.data ?? null;
}

async function device(label, txs) {
  const p = await browser.newPage(label);
  await p.goto(BASE + 'manifest.webmanifest');
  await p.eval(`localStorage.clear(); localStorage.setItem('finanzai_onboarded','1'); localStorage.setItem('finanzai_seeded','1');
    localStorage.setItem('finanzai_web_login_dismissed','1'); localStorage.setItem('finanzai_telemetry_local','1');
    localStorage.setItem('finanzai_transactions', ${JSON.stringify(JSON.stringify(txs))}); true`);
  await p.goto(BASE + 'tabs/settings');
  await p.waitFor(`!!document.querySelector('ion-tab-bar')`, 20000, 'app ' + label);
  await p.eval(`try { delete Navigator.prototype.share; } catch {} true`);
  return p;
}
const sheet = (p, starts) => p.eval(`(async () => {
  for (let i = 0; i < 40; i++) {
    const b = [...document.querySelectorAll('ion-action-sheet button')].find(x => x.textContent.trim().startsWith(${JSON.stringify(starts)}));
    if (b) { b.click(); return true; }
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error('voce non trovata: ' + ${JSON.stringify(starts)});
})()`);
/** Espressione: c'è un avviso (toast, nello shadow DOM di Ionic) che contiene il testo? */
const toast = text => `[...document.querySelectorAll('ion-toast')].some(t => String(t.message || '').includes(${JSON.stringify(text)}))`;

const tx = (id, title, amount) => ({ id, type: 'expense', amount, currency: 'EUR', category: 'spesa', date: new Date().toISOString().slice(0, 10),
  title, notes: '', isRecurring: false, recurringId: null, profileId: 'default' });

let tk = null;
try {
  // ── 1. Account sul "computer", accesso con lo stesso account sull'"iPhone" ─────
  const pc = await device('computer', []);
  await pc.click('[data-testid=settings-signup]');
  await pc.type('[data-testid=auth-name]', U.name);
  await pc.type('[data-testid=auth-email]', U.email);
  await pc.type('[data-testid=auth-password]', U.password);
  await pc.type('[data-testid=auth-password2]', U.password);
  await pc.click('[data-testid=auth-submit]');
  await pc.waitFor(`document.querySelector('[data-testid=recovery-code]')?.textContent.trim()`, 25000, 'codice di recupero');
  await pc.click('[data-testid=recovery-saved]');
  await pc.click('[data-testid=recovery-done]');
  tk = await token();
  assert.ok(tk, 'token utente');

  const phone = await device('iphone', [tx('p-1', 'Esselunga iPhone', 42.5), tx('p-2', 'Farmacia iPhone', 12)]);
  await phone.click('[data-testid=settings-login]');
  await phone.type('[data-testid=auth-email]', U.email);
  await phone.type('[data-testid=auth-password]', U.password);
  await phone.click('[data-testid=auth-submit]');
  await phone.waitFor(`!!document.querySelector('[data-testid=relay-enable]')`, 25000, 'sezione passaggio');
  ok('stesso account su due dispositivi (computer registrato, iPhone con accesso)');

  // ── 2. Attivazione: iPhone principale (sceglie la password), computer invia ─────
  await phone.click('[data-testid=relay-enable]');
  await sheet(phone, 'Principale');
  await phone.alert([RELAY_PW, RELAY_PW], 'OK');
  await phone.waitFor(`document.querySelector('[data-testid=relay-role]')?.textContent.includes('principale')`, 30000, 'iPhone principale');

  await pc.waitFor(`!!document.querySelector('[data-testid=relay-enable]')`, 15000, 'sezione passaggio sul computer');
  await pc.click('[data-testid=relay-enable]');
  await sheet(pc, 'Invia');
  await pc.alert(['password-sbagliata'], 'OK');
  await pc.waitFor(toast('Password diversa'), 30000, 'password sbagliata rifiutata');
  await sleep(1500);
  await pc.click('[data-testid=relay-enable]');
  await sheet(pc, 'Invia');
  await pc.alert([RELAY_PW], 'OK');
  await pc.waitFor(`document.querySelector('[data-testid=relay-role]')?.textContent.includes('Invia')`, 30000, 'computer che invia');
  ok('passaggio attivo: password scelta sull\'iPhone, password sbagliata rifiutata sul computer');

  // ── 3. Copia dei dati iPhone → computer, poi cancellata dal cloud ──────────────
  await phone.click('[data-testid=relay-send-copy]');
  await phone.alertButton('Manda');
  await phone.waitFor(toast('Copia pronta'), 30000, 'copia inviata');
  let row = await cloudRow(tk);
  assert.ok(row?.relay?.snapshot?.data, 'copia sul cloud');
  assert.ok(!JSON.stringify(row).includes('Esselunga'), 'sul cloud solo testo cifrato');
  await pc.click('[data-testid=relay-sync]');
  await pc.waitFor(`!!document.querySelector('[data-testid=relay-receive]')`, 20000, 'copia disponibile sul computer');
  await pc.click('[data-testid=relay-receive]');
  await pc.alertButton('Ricevi');
  await pc.waitFor(toast('copia cancellata dal cloud'), 30000, 'copia ricevuta');
  row = await cloudRow(tk);
  assert.ok(!row?.relay?.snapshot, 'copia cancellata dal cloud');
  await pc.goto(BASE + 'tabs/transactions');
  await pc.waitFor(`document.body.innerText.includes('Esselunga iPhone')`, 15000, 'movimenti dell\'iPhone sul computer');
  ok('copia cifrata iPhone → computer ricevuta e cancellata subito dal cloud');

  // ── 4. Movimento nuovo e uno eliminato sul computer → arrivano all'iPhone ──────
  await pc.goto(BASE + 'tabs/add-transaction');
  await pc.type('[data-testid=amount-input]', '23.45');
  await pc.type('[data-testid=title-input]', 'Dal computer');
  await sleep(400);
  await pc.click('[data-testid=tx-save]');
  await sleep(800);
  // elimina "Farmacia iPhone" dal computer (come lo farebbe l'utente: scorrimento + elimina)
  await pc.eval(`(async () => {
    const card = [...document.querySelectorAll('app-transaction-card')].find(c => c.textContent.includes('Farmacia iPhone'));
    card.querySelector('ion-item-option[color=danger], [data-testid=tx-delete]')?.click();
    return true; })()`);
  await sleep(600);
  const deleteAlert = await pc.eval(`!!document.querySelector('ion-alert')`);
  if (deleteAlert) await pc.alertButton('Elimina');
  await sleep(4500);     // invio automatico dopo 2,5 s
  row = await cloudRow(tk);
  const items = row?.relay?.items ?? [];
  assert.ok(items.length >= 1, 'modifiche nella casella del cloud');
  assert.ok(!JSON.stringify(row).includes('Dal computer'), 'casella cifrata');

  await phone.click('[data-testid=relay-sync]');
  await phone.waitFor(`${toast('altro dispositivo')} || document.querySelector('[data-testid=relay-status]')?.textContent.includes('Ultimo arrivo')`, 30000, 'arrivo sull\'iPhone');
  await phone.goto(BASE + 'tabs/transactions');
  await phone.waitFor(`document.body.innerText.includes('Dal computer')`, 15000, 'movimento del computer sull\'iPhone');
  const phoneText = await phone.text();
  assert.ok(!phoneText.includes('Farmacia iPhone'), 'eliminazione fatta sul computer applicata su iPhone');
  row = await cloudRow(tk);
  assert.deepEqual(row?.relay?.items ?? [], [], 'casella svuotata dopo la consegna');
  ok(`computer → iPhone: movimento aggiunto arrivato, eliminazione applicata; casella sul cloud svuotata`);

  // ── 4b. Inserimento massivo in sterline sul computer → un solo riepilogo sull'iPhone ──
  await pc.goto(BASE + 'tabs/settings');
  await pc.waitFor(`!!document.querySelector('[data-testid=bulk-open]')`, 15000, 'inserimento massivo');
  await pc.click('[data-testid=bulk-open]');
  await pc.waitFor(`!!document.querySelector('ion-modal [data-testid=bulk-text]')`, 8000, 'modale');
  await pc.eval(`(() => { const t = document.querySelector('ion-modal [data-testid=bulk-text]');
    t.value = ['data;importo;valuta;cambio;titolo;categoria;note', '01/12/2026;3,00;GBP;1,196667;Transport for London;Trasporti;Londra',
      '02/12/2026;6,99;GBP;1,198856;LEGO;Shopping;Londra', '03/12/2026;5,20;GBP;1,2;Beijing Dumpling;Ristorante;Londra'].join(String.fromCharCode(10));
    t.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await pc.click('ion-modal [data-testid=bulk-analyze]');
  await pc.waitFor(`!!document.querySelector('[data-testid=bulk-summary]')`, 8000, 'anteprima');
  await sleep(500);
  await pc.click('ion-modal [data-testid=bulk-import]');
  await pc.waitFor(toast('Per categoria') + ' || ' + toast('Beijing'), 15000, 'riepilogo sul computer');
  await sleep(4500);     // invio automatico
  await phone.goto(BASE + 'tabs/settings');
  await phone.waitFor(`!!document.querySelector('[data-testid=relay-sync]')`, 15000, 'impostazioni iPhone');
  await phone.click('[data-testid=relay-sync]');
  await phone.waitFor(`[...document.querySelectorAll('ion-toast.insert-toast')].some(t => /3 movimenti/.test(t.header || ''))`, 30000, 'riepilogo su iPhone');
  const head = await phone.eval(`[...document.querySelectorAll('ion-toast.insert-toast')].map(t => t.header + ' | ' + t.message).find(h => /3 movimenti/.test(h))`);
  assert.match(head, /Arrivati dall.altro dispositivo: 3 movimenti · uscite 18,\d\d/);
  assert.match(head, /In valuta: 15,19/);
  ok('inserimento massivo sul computer → un solo riepilogo completo su iPhone: ' + head.split(String.fromCharCode(10)).join(' '));

  // ── 4c. Movimento inserito sul computer con il passaggio spento → "Rimanda" → arriva ──
  await pc.goto(BASE + 'tabs/settings');
  await pc.waitFor(`!!document.querySelector('[data-testid=relay-sync]')`, 15000, 'impostazioni computer');
  await pc.eval(`[...document.querySelectorAll('ion-item')].find(i => i.textContent.includes('Disattiva qui')).click(); true`);
  await pc.alertButton('Disattiva');
  await pc.waitFor(`!!document.querySelector('[data-testid=relay-enable]')`, 10000, 'passaggio spento');
  await pc.goto(BASE + 'tabs/add-transaction');
  await pc.type('[data-testid=amount-input]', '7.77');
  await pc.type('[data-testid=title-input]', 'Prima del passaggio');
  await sleep(300);
  await pc.click('[data-testid=tx-save]');
  await sleep(800);
  await pc.goto(BASE + 'tabs/settings');
  await pc.waitFor(`!!document.querySelector('[data-testid=relay-enable]')`, 15000, 'riattiva');
  await pc.click('[data-testid=relay-enable]');
  await sheet(pc, 'Invia');
  await pc.alert([RELAY_PW], 'OK');
  await pc.waitFor(`!!document.querySelector('[data-testid=relay-resend]')`, 30000, 'pulsante Rimanda');
  await pc.click('[data-testid=relay-resend]');
  await pc.alertButton('Rimanda');
  await pc.waitFor(toast('in viaggio verso il principale'), 30000, 'rimandati');
  await phone.goto(BASE + 'tabs/settings');
  await phone.waitFor(`!!document.querySelector('[data-testid=relay-sync]')`, 15000, 'impostazioni iPhone');
  await phone.click('[data-testid=relay-sync]');
  await sleep(2500);
  await phone.goto(BASE + 'tabs/transactions');
  await phone.waitFor(`document.body.innerText.includes('Prima del passaggio')`, 20000, 'movimento rimandato sull iPhone');
  const dup = await phone.eval(`[...document.querySelectorAll('app-transaction-card')].filter(c => c.textContent.includes('Dal computer')).length`);
  assert.equal(dup, 1, 'i movimenti che il principale aveva già non si duplicano');
  ok('movimento inserito a passaggio spento: "Rimanda" lo porta sull’iPhone, senza doppioni');

  // ── 5. Backup sul cloud e passaggio convivono senza cancellarsi a vicenda ──────
  await phone.goto(BASE + 'tabs/settings');
  await phone.waitFor(`!!document.querySelector('[data-testid=cloud-backup]')`, 15000, 'backup cloud');
  await phone.click('[data-testid=cloud-backup]');
  await phone.alert(['backup-pass-123', 'backup-pass-123'], 'OK');
  await phone.waitFor(toast('Backup cifrato salvato'), 40000, 'backup salvato');
  row = await cloudRow(tk);
  assert.ok(row?.payload && row?.relay?.check, 'backup e passaggio insieme nella riga');
  await pc.goto(BASE + 'tabs/add-transaction');
  await pc.type('[data-testid=amount-input]', '5');
  await pc.type('[data-testid=title-input]', 'Secondo dal computer');
  await sleep(300);
  await pc.click('[data-testid=tx-save]');
  await sleep(4500);
  row = await cloudRow(tk);
  assert.ok(row?.payload && (row?.relay?.items ?? []).length === 1, 'invio dal computer non tocca il backup');
  await phone.eval(`[...document.querySelectorAll('ion-item')].find(i => i.textContent.includes('Elimina il backup dal cloud')).click(); true`);
  await phone.alertButton('Elimina');
  await phone.waitFor(toast('Backup sul cloud eliminato'), 20000, 'backup eliminato');
  row = await cloudRow(tk);
  assert.ok(!row?.payload && row?.relay?.check && row.relay.items.length === 1, 'eliminare il backup non cancella la casella');
  await phone.click('[data-testid=relay-sync]');
  await sleep(2500);
  row = await cloudRow(tk);
  assert.deepEqual(row?.relay?.items ?? [], []);
  ok('backup cifrato sul cloud e casella del passaggio indipendenti (salvataggio, invio, eliminazione)');

  // ── 6. Il computer vede che è tutto consegnato ─────────────────────────────────
  await pc.goto(BASE + 'tabs/settings');
  await pc.waitFor(`!!document.querySelector('[data-testid=relay-sync]')`, 15000, 'impostazioni computer');
  await pc.click('[data-testid=relay-sync]');
  await pc.waitFor(`document.querySelector('[data-testid=relay-status]')?.textContent.includes('Tutto consegnato')`, 20000, 'tutto consegnato');
  assert.deepEqual(pc.logs.filter(l => l.startsWith('ECCEZIONE')), []);
  assert.deepEqual(phone.logs.filter(l => l.startsWith('ECCEZIONE')), []);
  ok('stato "Tutto consegnato" sul computer, nessuna eccezione');
  console.log('\nTUTTO OK');
} catch (e) {
  console.error('FALLITO:', e.message);
  process.exitCode = 1;
} finally {
  // l'account di prova (e la sua riga sul cloud) si cancella da solo
  tk = tk ?? await token();
  if (tk) {
    const r = await fetch(`${SUPA}/rest/v1/rpc/delete_my_account`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json' }, body: '{}' });
    console.log(r.ok ? 'account di prova eliminato' : 'ATTENZIONE: account di prova non eliminato ' + r.status);
  }
  browser.close();
}
