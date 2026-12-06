import { Injectable } from '@angular/core';
import { StorageService } from './storage.service';
import { CategoryService } from './category.service';
import { RecurringService } from './recurring.service';
import { secureStore } from '../core/secure-store';
import { PasswordEnvelope, isPasswordEnvelope, openWithPassword, sealWithPassword } from '../core/crypto.util';

const AUTO_BACKUP_KEY = 'finanzai_auto_backup';
/** Data dell'ultimo backup su file o sul cloud fatto dall'utente (per il promemoria in Home). */
export const LAST_BACKUP_KEY = 'finanzai_last_backup';

export function markBackupDone(): void {
  try { localStorage.setItem(LAST_BACKUP_KEY, new Date().toISOString()); } catch { /* facoltativo */ }
}

export interface BackupData {
  transactions: unknown[];
  budgets: unknown[];
  goals: unknown[];
  preferences: unknown;
  customCategories: unknown[];
  loyaltyCards?: unknown[];
  /** Regole dei movimenti ricorrenti (dalla 1.5.0; assenti nei backup precedenti). */
  recurring?: unknown[];
}

interface BackupFile {
  app: 'finanzai';
  backupVersion: 1 | 2;
  exportedAt: string;
  checksum: string;
  data: BackupData;
}

/** File di backup cifrato (versione 2): la busta contiene il BackupFile completo. */
interface EncryptedBackupFile {
  app: 'finanzai';
  backupVersion: 2;
  encrypted: true;
  exportedAt: string;
  payload: PasswordEnvelope;
}

export interface RestoreResult { transactions: number; budgets: number; goals: number; categories: number }

/** Errore lanciato quando il file è cifrato e serve la password (il chiamante la chiede e riprova). */
export class PasswordRequiredError extends Error {
  constructor(readonly wrong = false) { super(wrong ? 'Password errata' : 'Password richiesta'); }
}

@Injectable({ providedIn: 'root' })
export class BackupService {
  constructor(private storage: StorageService, private categories: CategoryService, private recurring: RecurringService) {}

  /**
   * Esporta un backup completo CIFRATO con la password scelta (AES-GCM, PBKDF2 600.000 iterazioni).
   * Su iPhone apre il foglio di condivisione ("Salva su File", AirDrop…), altrove scarica il file.
   */
  async exportBackup(password: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
    const inner = await this.buildBackupFile();
    const file: EncryptedBackupFile = {
      app: 'finanzai', backupVersion: 2, encrypted: true, exportedAt: inner.exportedAt,
      payload: await sealWithPassword(inner, password),
    };
    const name = `finanzai_backup_${inner.exportedAt.slice(0, 10)}.json`;
    const r = await saveFile(new Blob([JSON.stringify(file)], { type: 'application/json' }), name);
    if (r !== 'cancelled') markBackupDone();
    return r;
  }

  /**
   * Ripristina da file. Se il file è cifrato e manca la password (o è sbagliata) lancia PasswordRequiredError.
   * @throws Error con messaggio leggibile se il file non è un backup valido o l'integrità non corrisponde.
   */
  async importBackup(file: File, password?: string): Promise<RestoreResult> {
    const text = await file.text();
    let parsed: BackupFile | EncryptedBackupFile;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('Il file non è un backup valido.');
    }
    if ((parsed as EncryptedBackupFile).encrypted) {
      const enc = parsed as EncryptedBackupFile;
      if (enc.app !== 'finanzai' || !isPasswordEnvelope(enc.payload)) throw new Error('Il file non è un backup di FinanzAI.');
      if (!password) throw new PasswordRequiredError();
      try {
        parsed = await openWithPassword<BackupFile>(enc.payload, password);
      } catch {
        throw new PasswordRequiredError(true);
      }
    }
    return this.applyBackup(parsed as BackupFile);
  }

  /** Il file selezionato è un backup cifrato? (per chiedere la password prima di confermare). */
  async isEncryptedFile(file: File): Promise<boolean> {
    try { return !!JSON.parse(await file.text())?.encrypted; } catch { return false; }
  }

  /**
   * Salva silenziosamente uno snapshot dei dati correnti in locale (cifrato come il resto dei dati)
   * come rete di sicurezza. Va richiamato ad ogni avvio dell'app e prima di operazioni distruttive.
   */
  async autoBackup(): Promise<void> {
    try {
      const backup = await this.buildBackupFile();
      secureStore.setItem(AUTO_BACKUP_KEY, JSON.stringify(backup));
    } catch {
      // Il backup automatico non deve mai bloccare l'avvio dell'app.
    }
  }

  get lastAutoBackupAt(): string | null {
    const raw = secureStore.getItem(AUTO_BACKUP_KEY);
    if (!raw) return null;
    try {
      return (JSON.parse(raw) as BackupFile).exportedAt;
    } catch {
      return null;
    }
  }

  async restoreFromAutoBackup(): Promise<RestoreResult> {
    const raw = secureStore.getItem(AUTO_BACKUP_KEY);
    if (!raw) throw new Error('Nessun backup automatico disponibile.');
    return this.applyBackup(JSON.parse(raw) as BackupFile);
  }

  /** Dati per il backup sul cloud (stessa struttura del file). */
  collect(): BackupData {
    return {
      transactions:     this.storage.transactionsSnapshot,
      budgets:          this.storage.budgetsSnapshot,
      goals:            this.storage.goalsSnapshot,
      preferences:      this.storage.prefsSnapshot,
      customCategories: this.categories.storedEntries,
      loyaltyCards:     this.storage.loyaltyCardsSnapshot,
      recurring:        this.recurring.snapshot,
    };
  }

  private async buildBackupFile(): Promise<BackupFile> {
    const data = this.collect();
    const checksum = await this.hash(JSON.stringify(data));
    return { app: 'finanzai', backupVersion: 2, exportedAt: new Date().toISOString(), checksum, data };
  }

  private async applyBackup(parsed: BackupFile): Promise<RestoreResult> {
    if (parsed?.app !== 'finanzai' || !parsed.data || !parsed.checksum) {
      throw new Error('Il file non è un backup di FinanzAI.');
    }

    const expected = await this.hash(JSON.stringify(parsed.data));
    if (expected !== parsed.checksum) {
      throw new Error('Il backup risulta corrotto o modificato (integrità non verificata).');
    }

    return this.restoreData(parsed.data);
  }

  /** Sostituisce i dati del dispositivo con quelli indicati (prima salva un backup automatico dello stato attuale). */
  async restoreData(data: Partial<BackupData>): Promise<RestoreResult> {
    const { transactions, budgets, goals, preferences, customCategories, loyaltyCards, recurring } = data;
    if (!Array.isArray(transactions) || !Array.isArray(budgets) || !Array.isArray(goals)) {
      throw new Error('Struttura del backup non valida.');
    }

    // Rete di sicurezza: prima di sovrascrivere si salva lo stato attuale.
    await this.autoBackup();
    this.storage.restoreAll({
      transactions: transactions as any,
      budgets:      budgets as any,
      goals:        goals as any,
      preferences:  preferences as any,
      loyaltyCards: Array.isArray(loyaltyCards) ? loyaltyCards as any : undefined,
    });
    this.categories.restoreCustom(Array.isArray(customCategories) ? customCategories as any : []);
    // i backup delle versioni precedenti non hanno le regole: quelle del dispositivo restano
    if (Array.isArray(recurring)) this.recurring.restore(recurring);

    return {
      transactions: transactions.length,
      budgets:      budgets.length,
      goals:        goals.length,
      categories:   Array.isArray(customCategories) ? customCategories.length : 0,
    };
  }

  private async hash(text: string): Promise<string> {
    const buf   = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
}

/**
 * Salva un file generato dall'app. Su iPhone/iPad (anche come PWA) il download diretto è scomodo: si usa il foglio
 * di condivisione di sistema, da cui si sceglie "Salva su File". Altrove: download classico.
 */
export async function saveFile(blob: Blob, name: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], name, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const isTouchApple = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isTouchApple && nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name });
      return 'shared';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled';
      // Condivisione non riuscita: si prova con il download.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
