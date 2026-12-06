import {
  KDF_ITERATIONS, decryptBytes, decryptString, deriveKey, encryptBytes, encryptString, fromB64, generateAesKey,
  importAesKey, isEncrypted, randomBytes, toB64,
} from './crypto.util';

/**
 * ARCHIVIO CIFRATO SUL DISPOSITIVO
 *
 * Tutti i dati finanziari (movimenti, budget, obiettivi, categorie, carte, wallet, backup automatico) e la sessione
 * dell'account vengono scritti nel localStorage SOLO cifrati con AES-GCM 256 (prefisso `enc1:`). Il nome della chiave è
 * legato al dato cifrato, quindi non si può spostare un valore da una chiave all'altra.
 *
 * Da dove viene la chiave di cifratura (DEK):
 * - modalità `device` (predefinita): chiave casuale NON ESPORTABILE salvata in IndexedDB. Il codice non può leggerne i
 *   byte (nemmeno uno script malevolo), il contenuto del localStorage copiato altrove è illeggibile.
 * - modalità `pin`: chiave casuale "avvolta" (cifrata) con una chiave ricavata dal PIN o dalla password con PBKDF2
 *   (600.000 iterazioni). Senza PIN i dati non si possono decifrare: all'avvio l'app chiede il PIN prima di caricarsi.
 * - modalità `plain`: solo se il browser non offre IndexedDB/Web Crypto (caso raro): i dati restano come prima.
 *
 * L'API è sincrona (getItem/setItem come il localStorage) grazie a una copia decifrata in memoria, caricata all'avvio;
 * le scritture cifrate partono subito in background, in ordine, e si completano anche quando l'app va in background.
 */

export type VaultMode = 'device' | 'pin' | 'plain';
export type SecretKind = 'pin' | 'password';

interface VaultMeta {
  v: 1;
  mode: 'device' | 'pin';
  kind?: SecretKind;
  pinLength?: number;
  salt?: string;
  iter?: number;
  wrapped?: string;
  createdAt: string;
}

interface Attempts { fails: number; lockedUntil: number }

export interface LockSettings {
  /** Minuti in background dopo i quali serve di nuovo il PIN (0 = subito). */
  autoLockMinutes: number;
  /** Copre il contenuto quando l'app va in background (anteprima nel selettore delle app). */
  privacyShield: boolean;
}

export const VAULT_META_KEY = 'finanzai_vault';
const ATTEMPTS_KEY = 'finanzai_vault_attempts';
export const LOCK_SETTINGS_KEY = 'finanzai_lock';
const DEFAULT_LOCK: LockSettings = { autoLockMinutes: 1, privacyShield: true };
const WRAP_AAD = 'finanzai-vault-key';

/** Chiavi che contengono dati personali/finanziari: sempre cifrate. */
const SENSITIVE_KEYS = new Set([
  'finanzai_transactions', 'finanzai_budgets', 'finanzai_goals', 'finanzai_loyalty_cards',
  'finanzai_custom_categories', 'finanzai_auto_backup', 'finanzai_wallets', 'finanzai_sync_base', 'finanzai_fx_rates',
  'finanzai_recurring', 'finanzai_relay_key', 'finanzai_relay_outbox',
]);
const SENSITIVE_PREFIXES = ['finanzai_walletbase_', 'sb-finanzai-auth'];

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEYS.has(key) || SENSITIVE_PREFIXES.some(p => key.startsWith(p));
}

// ─── IndexedDB (solo per la chiave non esportabile) ────────────────────────────

const IDB_NAME = 'finanzai-vault';
const IDB_STORE = 'keys';
const IDB_DEK = 'dek';

function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB non disponibile')); return; }
    const open = indexedDB.open(IDB_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(IDB_STORE);
    open.onerror = () => reject(open.error ?? new Error('IndexedDB non disponibile'));
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(IDB_STORE, mode);
      const req = fn(tx.objectStore(IDB_STORE));
      tx.oncomplete = () => { db.close(); resolve(req ? (req.result as T) : undefined); };
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error ?? new Error('IndexedDB: errore')); };
    };
  });
}
const idbGetKey = () => idb<CryptoKey>('readonly', s => s.get(IDB_DEK));
const idbPutKey = (k: CryptoKey) => idb<void>('readwrite', s => s.put(k, IDB_DEK));
const idbDeleteKey = () => idb<void>('readwrite', s => s.delete(IDB_DEK));

// ─── Archivio ──────────────────────────────────────────────────────────────────

export class SecureStore {
  private key: CryptoKey | null = null;
  private meta: VaultMeta | null = null;
  private _mode: VaultMode = 'plain';
  private ready = false;
  private cache = new Map<string, string>();
  private pending = new Map<string, string | null>();
  private draining: Promise<void> | null = null;
  /** Valori cifrati che non si sono potuti leggere (chiave persa): conservati, mai sovrascritti in silenzio. */
  readonly unreadable: string[] = [];
  onWriteError: (e: unknown) => void = e => console.error('Salvataggio cifrato non riuscito', e);

  get mode(): VaultMode { return this._mode; }
  get isReady(): boolean { return this.ready; }
  get encrypted(): boolean { return this._mode !== 'plain'; }
  get secretKind(): SecretKind | null { return this._mode === 'pin' ? (this.meta?.kind ?? 'pin') : null; }
  get pinLength(): number { return this.meta?.pinLength ?? 6; }

  /** Prima cosa all'avvio. 'locked' = serve il PIN (chiamare unlock). */
  async boot(): Promise<'ready' | 'locked'> {
    this.meta = readJson<VaultMeta>(VAULT_META_KEY);
    if (this.meta?.mode === 'pin') { this._mode = 'pin'; return 'locked'; }

    if (this.meta?.mode === 'device') {
      try { this.key = (await idbGetKey()) ?? null; } catch { this.key = null; }
      if (!this.key) {
        // Chiave persa (archivio del browser cancellato a metà): i vecchi valori cifrati non sono più leggibili.
        this.key = await this.createDeviceKey();
      }
      this._mode = 'device';
    } else {
      // Primo avvio di questa versione: si crea la chiave e si cifrano i dati già presenti.
      try {
        this.key = await this.createDeviceKey();
        this.writeMeta({ v: 1, mode: 'device', createdAt: new Date().toISOString() });
        this._mode = 'device';
      } catch {
        this.key = null;
        this._mode = 'plain';
      }
    }
    await this.preload();
    return 'ready';
  }

  /** Secondi di attesa prima di poter riprovare il PIN (0 = si può provare). */
  get retryInSeconds(): number {
    const a = readJson<Attempts>(ATTEMPTS_KEY);
    return a ? Math.max(0, Math.ceil((a.lockedUntil - Date.now()) / 1000)) : 0;
  }

  get failedAttempts(): number { return readJson<Attempts>(ATTEMPTS_KEY)?.fails ?? 0; }

  /** @throws Error('PIN_ERRATO') | Error('ATTENDI') */
  async unlock(secret: string): Promise<void> {
    this.key = await this.unwrap(secret);
    await this.preload();
  }

  /** Verifica il PIN attuale senza cambiare nulla (per le modifiche alle impostazioni di sicurezza). */
  async verify(secret: string): Promise<void> {
    await this.unwrap(secret);
  }

  getItem(key: string): string | null {
    if (this._mode === 'plain' || !isSensitiveKey(key)) return safeGet(key);
    return this.cache.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this._mode === 'plain' || !isSensitiveKey(key)) { localStorage.setItem(key, value); return; }
    this.assertReady();
    this.cache.set(key, value);
    this.queue(key, value);
  }

  removeItem(key: string): void {
    if (this._mode === 'plain' || !isSensitiveKey(key)) { localStorage.removeItem(key); return; }
    this.cache.delete(key);
    this.queue(key, null);
  }

  /** Tutte le chiavi presenti (anche quelle cifrate). */
  keys(): string[] {
    const out = new Set<string>(this.cache.keys());
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k) out.add(k); }
    return [...out];
  }

  /** Attende che tutte le scritture cifrate siano sul disco. */
  async flush(): Promise<void> {
    while (this.draining) await this.draining;
  }

  /** Imposta (o cambia) PIN/password: nuova chiave, tutti i dati cifrati di nuovo. */
  async setSecret(secret: string, kind: SecretKind): Promise<void> {
    this.assertReady();
    if (this._mode === 'plain') throw new Error('La cifratura non è disponibile su questo browser');
    const raw = randomBytes(32);
    const newKey = await importAesKey(raw);
    const salt = randomBytes(16);
    const kek = await deriveKey(secret, salt, KDF_ITERATIONS);
    const wrapped = await encryptBytes(kek, raw, WRAP_AAD);
    raw.fill(0);
    await this.rekey(newKey, {
      v: 1, mode: 'pin', kind, pinLength: kind === 'pin' ? secret.length : undefined,
      salt: toB64(salt), iter: KDF_ITERATIONS, wrapped: toB64(wrapped), createdAt: new Date().toISOString(),
    });
    this._mode = 'pin';
    idbDeleteKey().catch(() => undefined);
    localStorage.removeItem(ATTEMPTS_KEY);
  }

  /** Toglie il PIN (dopo averlo verificato): si torna alla chiave del dispositivo. */
  async removeSecret(currentSecret: string): Promise<void> {
    await this.verify(currentSecret);
    const newKey = await this.createDeviceKey();
    await this.rekey(newKey, { v: 1, mode: 'device', createdAt: new Date().toISOString() });
    this._mode = 'device';
  }

  /** Cancella TUTTI i dati cifrati e la chiave (PIN dimenticato). */
  async wipe(): Promise<void> {
    this.cache.clear();
    this.pending.clear();
    for (const k of this.keys()) if (isSensitiveKey(k) || k === VAULT_META_KEY || k === ATTEMPTS_KEY) localStorage.removeItem(k);
    await idbDeleteKey().catch(() => undefined);
  }

  get lockSettings(): LockSettings {
    return { ...DEFAULT_LOCK, ...(readJson<Partial<LockSettings>>(LOCK_SETTINGS_KEY) ?? {}) };
  }

  saveLockSettings(s: LockSettings): void {
    localStorage.setItem(LOCK_SETTINGS_KEY, JSON.stringify(s));
  }

  /** Blocca subito: scrive i dati in sospeso e ricarica (la memoria viene svuotata, al riavvio serve il PIN). */
  async lockNow(): Promise<void> {
    await this.flush();
    location.reload();
  }

  /**
   * Blocco automatico e schermo di privacy: quando l'app va in background si copre il contenuto; al ritorno, se è
   * passato più del tempo scelto, si blocca.
   */
  installAutoLock(): void {
    let hiddenAt = 0;
    const onHide = () => {
      this.flush();
      if (this._mode !== 'pin') return;
      hiddenAt = Date.now();
      if (this.lockSettings.privacyShield) document.documentElement.classList.add('fz-shielded');
    };
    const onShow = () => {
      if (this._mode !== 'pin' || !hiddenAt) return;
      const away = Date.now() - hiddenAt;
      hiddenAt = 0;
      if (away >= this.lockSettings.autoLockMinutes * 60_000) { this.lockNow(); return; }
      document.documentElement.classList.remove('fz-shielded');
    };
    document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? onHide() : onShow()));
    window.addEventListener('pagehide', onHide);
    window.addEventListener('pageshow', onShow);
  }

  // ─── Interni ─────────────────────────────────────────────────────────────────

  private async createDeviceKey(): Promise<CryptoKey> {
    const k = await generateAesKey(false);
    await idbPutKey(k);
    const check = await idbGetKey();
    if (!check) throw new Error('IndexedDB non conserva la chiave');
    return check;
  }

  private async unwrap(secret: string): Promise<CryptoKey> {
    const meta = this.meta;
    if (!meta || meta.mode !== 'pin' || !meta.salt || !meta.wrapped) throw new Error('PIN non impostato');
    if (this.retryInSeconds > 0) throw new Error('ATTENDI');
    const kek = await deriveKey(secret, fromB64(meta.salt), meta.iter ?? KDF_ITERATIONS);
    let raw: Uint8Array<ArrayBuffer>;
    try {
      raw = await decryptBytes(kek, fromB64(meta.wrapped), WRAP_AAD);
    } catch {
      this.registerFailure();
      throw new Error('PIN_ERRATO');
    }
    localStorage.removeItem(ATTEMPTS_KEY);
    const key = await importAesKey(raw);
    raw.fill(0);
    return key;
  }

  private registerFailure(): void {
    const a = readJson<Attempts>(ATTEMPTS_KEY) ?? { fails: 0, lockedUntil: 0 };
    a.fails += 1;
    // Dal 5° errore: 30 s, poi 1, 2, 4, 8 minuti… fino a 15 minuti di attesa.
    if (a.fails >= 5) a.lockedUntil = Date.now() + Math.min(30_000 * 2 ** (a.fails - 5), 15 * 60_000);
    localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(a));
  }

  /** Legge e decifra tutto; i dati ancora in chiaro (versioni precedenti) vengono cifrati subito. */
  private async preload(): Promise<void> {
    this.cache.clear();
    this.unreadable.length = 0;
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k) keys.push(k); }
    for (const k of keys) {
      const v = localStorage.getItem(k);
      if (v == null) continue;
      if (isEncrypted(v)) {
        if (!this.key) { this.unreadable.push(k); continue; }
        try { this.cache.set(k, await decryptString(this.key, v, k)); }
        catch { this.unreadable.push(k); }
      } else if (this._mode !== 'plain' && isSensitiveKey(k)) {
        this.cache.set(k, v);
        this.queue(k, v);                         // migrazione: da chiaro a cifrato
      }
    }
    this.ready = true;
    await this.flush();
  }

  private async rekey(newKey: CryptoKey, meta: VaultMeta): Promise<void> {
    await this.flush();
    // Prima si prepara tutto in memoria, poi si scrive in un colpo solo (localStorage è sincrono).
    const out: [string, string][] = [];
    for (const [k, v] of this.cache) out.push([k, await encryptString(newKey, v, k)]);
    this.writeMeta(meta);
    for (const [k, v] of out) localStorage.setItem(k, v);
    this.key = newKey;
  }

  private writeMeta(meta: VaultMeta): void {
    this.meta = meta;
    localStorage.setItem(VAULT_META_KEY, JSON.stringify(meta));
  }

  private assertReady(): void {
    if (!this.ready) throw new Error('Archivio non ancora sbloccato');
  }

  private queue(key: string, value: string | null): void {
    this.pending.set(key, value);
    if (!this.draining) this.draining = this.drain().finally(() => { this.draining = null; });
  }

  private async drain(): Promise<void> {
    while (this.pending.size) {
      const [k, v] = this.pending.entries().next().value as [string, string | null];
      this.pending.delete(k);
      try {
        if (v === null) { localStorage.removeItem(k); continue; }
        if (!this.key) throw new Error('Chiave non disponibile');
        const enc = await encryptString(this.key, v, k);
        // Se nel frattempo è arrivato un valore più nuovo, si scrive quello al giro successivo.
        if (!this.pending.has(k)) localStorage.setItem(k, enc);
      } catch (e) {
        this.onWriteError(e);
      }
    }
  }
}

function readJson<T>(key: string): T | null {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) as T : null; } catch { return null; }
}

function safeGet(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

/** Istanza unica, condivisa da tutta l'app (serve già prima dell'avvio di Angular). */
export const secureStore = new SecureStore();
