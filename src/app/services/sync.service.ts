import { Injectable } from '@angular/core';
import { BehaviorSubject, Subscription, debounceTime, filter } from 'rxjs';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { AuthService } from './auth.service';
import { PREFS_KEY, StorageService } from './storage.service';
import { TelemetryService } from './telemetry.service';
import { WalletService } from './wallet.service';
import { BackupData, BackupService, PasswordRequiredError, markBackupDone } from './backup.service';
import { localChanges$ } from '../core/local-changes';
import { PasswordEnvelope, isPasswordEnvelope, openWithPassword, sealWithPassword } from '../core/crypto.util';
import { CloudRowDoc, mutateCloudDoc } from './relay.service';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

/** Informazioni sull'ultimo backup sul cloud dei dati personali. */
export interface CloudBackupInfo {
  savedAt: string;
  /** false = backup in chiaro di una versione precedente (da sostituire o eliminare). */
  encrypted: boolean;
  /** Numero di movimenti: noto solo per i vecchi backup in chiaro (quelli cifrati non rivelano nulla). */
  transactions: number | null;
}

/** Contenuto della riga personal_data dalla 1.2.0: solo la busta cifrata. */
interface CloudDoc {
  app: 'finanzai';
  encrypted: true;
  savedAt: string;
  payload: PasswordEnvelope;
}

function isCloudEnvelope(v: unknown): v is CloudDoc {
  return !!v && (v as CloudDoc).encrypted === true && isPasswordEnvelope((v as CloudDoc).payload);
}

interface PersonalDoc {
  transactions: unknown[];
  budgets: unknown[];
  goals: unknown[];
  loyaltyCards: unknown[];
  customCategories: unknown[];
}

/**
 * Account e cloud.
 *
 * I DATI PERSONALI (movimenti, budget, obiettivi, categorie, carte personali) restano SOLO SUL DISPOSITIVO, cifrati,
 * anche con l'account: vanno sul cloud soltanto quando l'utente preme "Salva backup cifrato sul cloud" (cifrati sul
 * telefono con la password di backup) e tornano sul dispositivo solo con "Ripristina dal cloud".
 *
 * Restano invece sincronizzati in automatico:
 * - i WALLET CONDIVISI (per natura devono essere visibili agli altri membri) → WalletService, con unione a tre vie,
 *   coda offline e Realtime;
 * - le PREFERENZE (tema, valuta, notifiche, orario e fuso) → user_settings, servono alle notifiche push del server.
 */
@Injectable({ providedIn: 'root' })
export class SyncService {
  readonly status$ = new BehaviorSubject<SyncStatus>('idle');

  private userId: string | null = null;
  private subs: Subscription[] = [];
  private channel: RealtimeChannel | null = null;
  private running: Promise<void> | null = null;

  constructor(
    private auth: AuthService,
    private storage: StorageService,
    private backup: BackupService,
    private wallets: WalletService,
    private telemetry: TelemetryService,
  ) {}

  /** Modifiche ai wallet non ancora salvate (i dati personali sono comunque al sicuro sul dispositivo). */
  get pendingChanges(): boolean {
    return this.status$.value === 'offline' || this.status$.value === 'error';
  }

  async start(userId: string): Promise<void> {
    if (this.userId === userId) return;
    this.userId = userId;

    if (navigator.onLine) await this.pullSettings().catch(e => this.telemetry.captureError(e, 'sync', { fase: 'preferenze' }));
    await this.wallets.start(userId).catch(e => this.telemetry.captureError(e, 'sync', { fase: 'wallet_avvio' }));
    await this.sync();
    this.subscribeRealtime();

    this.subs.push(
      localChanges$.pipe(filter(k => k === PREFS_KEY), debounceTime(1500)).subscribe(() => this.pushSettings()),
    );
    window.addEventListener('online', this.onWake);
    document.addEventListener('visibilitychange', this.onVisible);
  }

  stop(): void {
    this.subs.forEach(s => s.unsubscribe());
    this.subs = [];
    if (this.channel) { this.auth.supabase.removeChannel(this.channel); this.channel = null; }
    this.wallets.stop();
    this.userId = null;
    window.removeEventListener('online', this.onWake);
    document.removeEventListener('visibilitychange', this.onVisible);
  }

  /** Sincronizza i wallet condivisi (chiamate ravvicinate raggruppate). */
  sync(): Promise<void> {
    if (!this.userId) return Promise.resolve();
    if (this.running) return this.running;
    this.running = (async () => {
      if (!navigator.onLine) { this.status$.next('offline'); return; }
      this.status$.next('syncing');
      try {
        await this.wallets.syncAll();
        this.status$.next('synced');
      } catch {
        this.status$.next(navigator.onLine ? 'error' : 'offline');
      }
    })().finally(() => { this.running = null; });
    return this.running;
  }

  // ── Backup sul cloud dei dati personali (solo su richiesta, cifrato end-to-end) ──
  //
  // Sul server (tabella personal_data, protetta dalle RLS) arriva SOLO la busta cifrata sul telefono con la password
  // di backup scelta dall'utente: Supabase, l'amministratore o chi rubasse il database vedono solo testo illeggibile.
  // I backup delle versioni 1.1.x (in chiaro) restano leggibili per il ripristino e vengono segnalati.

  async cloudBackupInfo(): Promise<CloudBackupInfo | null> {
    if (!this.userId) return null;
    const { data, error } = await this.auth.supabase.from('personal_data')
      .select('updated_at, data').eq('user_id', this.userId).maybeSingle();
    if (error) throw new Error('Non è stato possibile leggere il backup sul cloud');
    if (!data) return null;
    const doc = data.data as CloudDoc | Partial<PersonalDoc> | null;
    if (isCloudEnvelope(doc)) return { savedAt: doc.savedAt ?? data.updated_at, encrypted: true, transactions: null };
    const tx = (doc as Partial<PersonalDoc> | null)?.transactions;
    if (!Array.isArray(tx)) return null;      // nessun backup (la riga può contenere solo la casella del passaggio)
    return { savedAt: data.updated_at, encrypted: false, transactions: tx.length };
  }

  /** Salva sul cloud una copia CIFRATA dei dati di questo dispositivo (sostituisce la precedente). */
  async backupToCloud(password: string): Promise<CloudBackupInfo> {
    if (!this.userId) throw new Error('Accedi per salvare un backup sul cloud');
    if (!navigator.onLine) throw new Error('Nessuna connessione a internet');
    const savedAt = new Date().toISOString();
    const doc: CloudDoc = { app: 'finanzai', encrypted: true, savedAt, payload: await sealWithPassword(this.backup.collect(), password) };
    try {
      // si sostituisce solo il backup: la casella del passaggio tra dispositivi (campo relay) resta
      await mutateCloudDoc(this.auth.supabase, this.userId, old => ({ ...doc, ...(old.relay ? { relay: old.relay } : {}) }));
    } catch (error) {
      this.telemetry.captureError(error, 'sync', { fase: 'backup_cloud' });
      throw new Error('Backup non riuscito, riprova');
    }
    markBackupDone();
    this.telemetry.track('backup_cloud_salvato');
    return { savedAt, encrypted: true, transactions: null };
  }

  /**
   * Sostituisce i dati di questo dispositivo con il backup sul cloud (prima: backup automatico locale).
   * @throws PasswordRequiredError se il backup è cifrato e la password manca o è sbagliata.
   */
  async restoreFromCloud(password?: string): Promise<number> {
    if (!this.userId) throw new Error('Accedi per ripristinare il backup');
    if (!navigator.onLine) throw new Error('Nessuna connessione a internet');
    const { data, error } = await this.auth.supabase.from('personal_data').select('data').eq('user_id', this.userId).maybeSingle();
    if (error) throw new Error('Ripristino non riuscito, riprova');
    // la riga può contenere solo la casella del passaggio tra dispositivi: non è un backup
    const hasLegacy = Array.isArray((data?.data as Partial<PersonalDoc> | null)?.transactions);
    if (!data?.data || (!isCloudEnvelope(data.data) && !hasLegacy)) throw new Error('Non c\'è ancora nessun backup sul cloud');
    let d: Partial<BackupData>;
    if (isCloudEnvelope(data.data)) {
      if (!password) throw new PasswordRequiredError();
      try { d = await openWithPassword<BackupData>(data.data.payload, password); }
      catch { throw new PasswordRequiredError(true); }
    } else {
      // Backup in chiaro delle versioni 1.1.x: stessi campi, senza preferenze.
      const legacy = data.data as Partial<PersonalDoc>;
      d = { ...legacy, preferences: this.storage.prefsSnapshot } as Partial<BackupData>;
    }
    const r = await this.backup.restoreData(d);
    this.telemetry.track('backup_cloud_ripristinato');
    return r.transactions;
  }

  /** Elimina la copia sul cloud (i dati sul dispositivo restano). */
  async deleteCloudBackup(): Promise<void> {
    if (!this.userId) return;
    try {
      // resta solo l'eventuale casella del passaggio tra dispositivi; senza, la riga viene eliminata
      await mutateCloudDoc(this.auth.supabase, this.userId, old => old.relay ? { relay: old.relay } as CloudRowDoc : null);
    } catch {
      throw new Error('Eliminazione non riuscita, riprova');
    }
    this.telemetry.track('backup_cloud_eliminato');
  }

  // ── Preferenze personali ──────────────────────────────────────────────────

  private async pullSettings(): Promise<void> {
    const { data, error } = await this.auth.supabase.from('user_settings')
      .select('prefs').eq('user_id', this.userId!).maybeSingle<{ prefs: Record<string, unknown> }>();
    if (error) throw error;
    if (!data?.prefs || !Object.keys(data.prefs).length) { await this.pushSettings(); return; }
    this.storage.applyPreferences(data.prefs);
  }

  async pushSettings(): Promise<void> {
    if (!this.userId || !navigator.onLine) return;
    let timezone = 'Europe/Rome';
    try { timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || timezone; } catch { /* default */ }
    const { error } = await this.auth.supabase.from('user_settings').upsert({
      user_id: this.userId, prefs: this.storage.prefsSnapshot, timezone, updated_at: new Date().toISOString(),
    });
    if (error) this.telemetry.captureError(error, 'sync', { fase: 'preferenze_salvataggio' });
  }

  // ── Tempo reale (solo wallet condivisi) ───────────────────────────────────

  private subscribeRealtime(): void {
    this.channel = this.auth.supabase.channel(`finanzai-${this.userId}`)
      // Le RLS fanno arrivare solo i wallet di cui si è membri.
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'wallets' }, p => {
        const id = (p.new as any)?.id as string | undefined;
        if (id && (p.new as any)?.version !== this.wallets.knownVersion(id)) this.wallets.syncWallet(id);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wallet_members' }, () => this.wallets.refreshList())
      .subscribe();
  }

  private onWake = () => this.sync();

  private onVisible = () => {
    if (document.visibilityState === 'visible') {
      this.sync();
      this.wallets.refreshList();
    }
  };
}
