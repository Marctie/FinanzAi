// Test della cifratura (AES-GCM + PBKDF2) usata per archivio locale, backup su file e backup sul cloud.
// Uso: node tests/crypto.test.mts
import assert from 'node:assert/strict';
import {
  decryptString, encryptString, generateAesKey, isEncrypted, isPasswordEnvelope, openWithPassword, sealWithPassword,
} from '../src/app/core/crypto.util.ts';
import { weakPin } from '../src/app/core/pin.util.ts';
import { currencyInfo, rateFromEurPerUnit, toEur } from '../src/app/core/currency.ts';

let n = 0;
const t = async (name: string, fn: () => Promise<void> | void) => { await fn(); n++; console.log('ok', name); };
const FAST = 100_000;   // iterazioni ridotte solo per velocizzare i test (l'app usa 600.000)

await t('archivio: cifra e decifra, il testo cifrato non contiene i dati', async () => {
  const key = await generateAesKey();
  const data = JSON.stringify([{ id: '1', title: 'Esselunga', amount: 87.5 }]);
  const enc = await encryptString(key, data, 'finanzai_transactions');
  assert.ok(isEncrypted(enc));
  assert.ok(!enc.includes('Esselunga') && !enc.includes('87.5'));
  assert.equal(await decryptString(key, enc, 'finanzai_transactions'), data);
});

await t('archivio: ogni cifratura è diversa (IV casuale)', async () => {
  const key = await generateAesKey();
  assert.notEqual(await encryptString(key, 'x', 'k'), await encryptString(key, 'x', 'k'));
});

await t('archivio: un valore spostato sotto un\'altra chiave non si decifra (AAD)', async () => {
  const key = await generateAesKey();
  const enc = await encryptString(key, 'segreto', 'finanzai_budgets');
  await assert.rejects(decryptString(key, enc, 'finanzai_transactions'));
});

await t('archivio: un dato alterato non si decifra (integrità)', async () => {
  const key = await generateAesKey();
  const enc = await encryptString(key, 'segreto', 'k');
  const i = enc.length - 6;
  const tampered = enc.slice(0, i) + (enc[i] === 'A' ? 'B' : 'A') + enc.slice(i + 1);
  await assert.rejects(decryptString(key, tampered, 'k'));
});

await t('archivio: con un\'altra chiave non si decifra', async () => {
  const enc = await encryptString(await generateAesKey(), 'segreto', 'k');
  await assert.rejects(decryptString(await generateAesKey(), enc, 'k'));
});

await t('backup con password: andata e ritorno', async () => {
  const data = { transactions: [{ id: 'a', amount: 12.3 }], note: 'àèìòù €' };
  const env = await sealWithPassword(data, 'Password-di-prova', FAST);
  assert.ok(isPasswordEnvelope(env));
  assert.ok(!JSON.stringify(env).includes('12.3'));
  assert.deepEqual(await openWithPassword(env, 'Password-di-prova'), data);
});

await t('backup con password: password sbagliata → PASSWORD_ERRATA', async () => {
  const env = await sealWithPassword({ a: 1 }, 'giusta-123', FAST);
  await assert.rejects(openWithPassword(env, 'sbagliata-123'), /PASSWORD_ERRATA/);
});

await t('backup con password: Unicode normalizzato (è composta / scomposta)', async () => {
  const env = await sealWithPassword({ a: 1 }, 'caffè-2026', FAST);
  assert.deepEqual(await openWithPassword(env, 'caffè-2026'), { a: 1 });
});

await t('backup con password: un file con troppe iterazioni non blocca l\'app', async () => {
  const env = await sealWithPassword({ a: 1 }, 'pw-12345678', FAST);
  const evil = { ...env, iter: 1e12 };
  await assert.rejects(openWithPassword(evil, 'pw-12345678'));   // limitato a 5M: chiave diversa → errore, non blocco
});

await t('PIN deboli riconosciuti', () => {
  for (const p of ['000000', '111111', '123456', '654321', '121212', '123123', '112233', '345678']) assert.ok(weakPin(p), p);
  for (const p of ['482917', '903164', '275038']) assert.ok(!weakPin(p), p);
});

await t('valute: conversione in euro con il cambio BCE, arrotondata ai centesimi', () => {
  assert.equal(toEur(10, 0.83504), 11.98);          // 10 £ con 1 € = 0,83504 £
  assert.equal(toEur(100, 1), 100);
  assert.equal(toEur(1000, 174.81), 5.72);           // yen
  assert.ok(Number.isNaN(toEur(10, 0)));
  // Cambio inserito a mano "1 £ = 1,20 €" → stessa conversione
  assert.equal(toEur(10, rateFromEurPerUnit(1.2)), 12);
  assert.equal(currencyInfo('GBP').symbol, '£');
});

console.log(`\n${n} test superati`);
