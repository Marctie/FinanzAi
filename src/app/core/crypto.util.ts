/**
 * Cifratura dei dati (Web Crypto, nessuna libreria esterna).
 *
 * - AES-GCM 256 bit: riservatezza + integrità (un dato alterato non si decifra).
 * - IV casuale da 12 byte per ogni cifratura.
 * - Chiavi da PIN/password: PBKDF2-SHA256 con sale casuale da 16 byte e 600.000 iterazioni (raccomandazione OWASP).
 *
 * Usato da: archivio cifrato sul dispositivo (secure-store), backup su file e backup sul cloud.
 * Funziona sia nel browser sia in Node 22 (test di unità), che hanno entrambi `crypto.subtle`.
 */

export const KDF_ITERATIONS = 600_000;
const ENC_PREFIX = 'enc1:';

const te = new TextEncoder();
const td = new TextDecoder();

export function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(n));
}

export function toB64(bytes: Uint8Array): string {
  let s = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) s += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(s);
}

export function fromB64(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** Nuova chiave AES-GCM casuale. `extractable` solo se va poi "avvolta" con un PIN. */
export function generateAesKey(extractable = false): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, extractable, ['encrypt', 'decrypt']) as Promise<CryptoKey>;
}

export function importAesKey(raw: Uint8Array<ArrayBuffer>, extractable = false): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, extractable, ['encrypt', 'decrypt']);
}

/** Chiave AES ricavata da un PIN/password con PBKDF2. */
export async function deriveKey(secret: string, salt: Uint8Array<ArrayBuffer>, iterations = KDF_ITERATIONS): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', te.encode(secret.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

/** Cifra dei byte: risultato = IV (12 byte) + testo cifrato con tag. */
export async function encryptBytes(key: CryptoKey, plain: Uint8Array<ArrayBuffer>, aad?: string): Promise<Uint8Array<ArrayBuffer>> {
  const iv = randomBytes(12);
  const params: AesGcmParams = { name: 'AES-GCM', iv };
  if (aad) params.additionalData = te.encode(aad);
  const ct = new Uint8Array(await crypto.subtle.encrypt(params, key, plain));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv, 0);
  out.set(ct, 12);
  return out;
}

/** @throws se la chiave è sbagliata o il dato è stato alterato. */
export async function decryptBytes(key: CryptoKey, data: Uint8Array<ArrayBuffer>, aad?: string): Promise<Uint8Array<ArrayBuffer>> {
  const params: AesGcmParams = { name: 'AES-GCM', iv: data.subarray(0, 12) };
  if (aad) params.additionalData = te.encode(aad);
  return new Uint8Array(await crypto.subtle.decrypt(params, key, data.subarray(12)));
}

/**
 * Cifra una stringa per l'archivio locale. Il nome della chiave è legato al dato cifrato (AAD):
 * spostare un valore cifrato sotto un'altra chiave lo rende illeggibile.
 */
export async function encryptString(key: CryptoKey, text: string, aad: string): Promise<string> {
  return ENC_PREFIX + toB64(await encryptBytes(key, te.encode(text), aad));
}

export async function decryptString(key: CryptoKey, stored: string, aad: string): Promise<string> {
  if (!isEncrypted(stored)) throw new Error('Valore non cifrato');
  return td.decode(await decryptBytes(key, fromB64(stored.slice(ENC_PREFIX.length)), aad));
}

export function isEncrypted(value: string | null | undefined): value is string {
  return !!value && value.startsWith(ENC_PREFIX);
}

// ─── Buste protette da password (backup su file e sul cloud) ────────────────

export interface PasswordEnvelope {
  enc: 'finanzai-aes-gcm-v1';
  kdf: 'PBKDF2-SHA256';
  iter: number;
  salt: string;
  data: string;
}

export async function sealWithPassword(value: unknown, password: string, iterations = KDF_ITERATIONS): Promise<PasswordEnvelope> {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt, iterations);
  const data = await encryptBytes(key, te.encode(JSON.stringify(value)), 'finanzai-backup');
  return { enc: 'finanzai-aes-gcm-v1', kdf: 'PBKDF2-SHA256', iter: iterations, salt: toB64(salt), data: toB64(data) };
}

export function isPasswordEnvelope(v: unknown): v is PasswordEnvelope {
  const e = v as Partial<PasswordEnvelope> | null;
  return !!e && e.enc === 'finanzai-aes-gcm-v1' && typeof e.salt === 'string' && typeof e.data === 'string';
}

/** @throws Error('PASSWORD_ERRATA') se la password non è corretta o il file è stato modificato. */
export async function openWithPassword<T = unknown>(env: PasswordEnvelope, password: string): Promise<T> {
  // Limite al numero di iterazioni: un file creato ad arte non deve poter bloccare l'app per minuti.
  const iter = Math.min(Math.max(Number(env.iter) || KDF_ITERATIONS, 100_000), 5_000_000);
  const key = await deriveKey(password, fromB64(env.salt), iter);
  try {
    return JSON.parse(td.decode(await decryptBytes(key, fromB64(env.data), 'finanzai-backup'))) as T;
  } catch {
    throw new Error('PASSWORD_ERRATA');
  }
}

// ─── Chiave condivisa tra i dispositivi dello stesso account (passaggio dei movimenti) ─────────

/**
 * Chiave AES (byte grezzi) ricavata dalla password di passaggio e dall'id dell'account: due dispositivi con la stessa
 * password ottengono la stessa chiave, il server (che non conosce la password) no.
 */
export async function deriveSharedKeyBytes(secret: string, accountId: string, iterations = KDF_ITERATIONS): Promise<Uint8Array<ArrayBuffer>> {
  const salt = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode('finanzai-relay-v1:' + accountId))).slice(0, 16);
  const base = await crypto.subtle.importKey('raw', te.encode(secret.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, 256));
}

/** Cifra un valore JSON con una chiave già pronta (risultato in base64). */
export async function sealJson(key: CryptoKey, value: unknown, aad: string): Promise<string> {
  return toB64(await encryptBytes(key, te.encode(JSON.stringify(value)), aad));
}

/** @throws se la chiave è sbagliata o il dato è stato alterato. */
export async function openJson<T>(key: CryptoKey, b64: string, aad: string): Promise<T> {
  return JSON.parse(td.decode(await decryptBytes(key, fromB64(b64), aad))) as T;
}
