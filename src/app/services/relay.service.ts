import { Injectable } from '@angular/core';
import { BehaviorSubject, Subject, Subscription, debounceTime } from 'rxjs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthService } from './auth.service';
import { StorageService, TxChange } from './storage.service';
import { CategoryService } from './category.service';
import { RecurringService } from './recurring.service';
import { BackupData, BackupService } from './backup.service';
import { TelemetryService } from './telemetry.service';
import { secureStore } from '../core/secure-store';
import { deriveSharedKeyBytes, fromB64, importAesKey, openJson, sealJson, toB64 } from '../core/crypto.util';
import type { Category } from '../models/category.model';
import type { Transaction } from '../models/transaction.model';
import type { RecurringRule } from '../core/recurring';

/**
 * PASSAGGIO TRA DISPOSITIVI (dalla 1.5.0)
 *
 * I movimenti restano sul dispositivo. Per inserirli anche dal computer senza tenerli sul cloud:
 * - il dispositivo PRINCIPALE (di solito l'iPhone) è quello dove vivono i dati;
 * - gli altri dispositivi (web) INVIANO al principale ogni movimento aggiunto, modificato o eliminato:
 *   le modifiche vengono cifrate sul dispositivo con la "password di passaggio" e messe in una casella sul cloud;
 * - il principale, appena si apre, scarica la casella, applica le modifiche e la SVUOTA sul cloud.
 * - al contrario, il principale può mandare una copia completa dei dati (cifrata) che l'altro dispositivo scarica una
 *   volta e cancella subito dal cloud.
 *
 * Sul server finisce solo testo cifrato (AES-256-GCM, chiave da PBKDF2 600.000 iterazioni); la password non lascia
 * mai il dispositivo. Si usa la stessa riga del backup sul cloud (tabella personal_data), nel campo `relay`, senza
 * toccare il backup.
 */

export type RelayRole = 'main' | 'send';
export type RelayStatus = 'off' | 'idle' | 'working' | 'offline' | 'error' | 'wrong-key';

interface RelayItem { id: string; from: string; at: string; count: number; data: string; }
interface RelaySnapshot { from: string; at: string; transactions: number; data: string; }
interface RelayDoc { v: 1; check: string; items: RelayItem[]; snapshot?: RelaySnapshot | null; }
interface RelayBatch { ops: TxChange[]; categories: Category[]; rules: RecurringRule[]; }

/** Documento della riga personal_data: backup cifrato (facoltativo) + casella del passaggio (facoltativa). */
export interface CloudRowDoc { app?: 'finanzai'; encrypted?: true; savedAt?: string; payload?: unknown; relay?: RelayDoc; [k: string]: unknown; }

const KEY_STORE = 'finanzai_relay_key';
const OUTBOX = 'finanzai_relay_outbox';
const ROLE = 'finanzai_relay_role';
const DEVICE = 'finanzai_device_id';
const LAST = 'finanzai_relay_last';
const CHECK_TEXT = 'finanzai-relay-ok';
const AAD_CHECK = 'finanzai-relay-check';
const AAD_ITEM = 'finanzai-relay-item';
const AAD_SNAP = 'finanzai-relay-snapshot';
/** Oltre questo numero di modifiche in attesa la casella si riempie troppo: si avvisa l'utente. */
const MAX_ITEMS = 200;

/**
 * Legge e modifica la riga personal_data dell'utente con controllo di versione (se un altro dispositivo l'ha cambiata
 * nel frattempo si rilegge e si riprova): così backup e casella del passaggio non si cancellano a vicenda.
 */
export async function mutateCloudDoc(sb: SupabaseClient, userId: string, fn: (doc: CloudRowDoc) => CloudRowDoc | null): Promise<void> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: row, error } = await sb.from('personal_data').select('data, version').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    const next = fn({ ...((row?.data as CloudRowDoc | null) ?? {}) });
    if (!row) {
      if (!next) return;
      const { error: e } = await sb.from('personal_data').insert({ user_id: userId, data: next, version: 1 });
      if (!e) return;
      if (e.code === '23505') continue;     // creata nel frattempo da un altro dispositivo
      throw e;
    }
    if (!next || !Object.keys(next).length) {
      const { error: e } = await sb.from('personal_data').delete().eq('user_id', userId).eq('version', row.version);
      if (e) throw e;
      return;
    }
    const { data: upd, error: e } = await sb.from('personal_data')
      .update({ data: next, version: row.version + 1 }).eq('user_id', userId).eq('version', row.version).select('version');
    if (e) throw e;
    if (upd?.length) return;
  }
  throw new Error('Il cloud è occupato da un altro dispositivo, riprova');
}

@Injectable({ providedIn: 'root' })
export class RelayService {
  readonly status$ = new BehaviorSubject<RelayStatus>('off');
  /** Modifiche di questo dispositivo non ancora caricate sul cloud. */
  readonly outboxCount$ = new BehaviorSubject<number>(0);
  /** Pacchetti caricati da qui e non ancora ricevuti dal principale (solo dispositivi che inviano). */
  readonly waitingCount$ = new BehaviorSubject<number>(0);
  /** C'è una copia completa dei dati in attesa sul cloud (mandata dal principale). */
  readonly snapshot$ = new BehaviorSubject<{ at: string; transactions: number; mine: boolean } | null>(null);
  /** Ultimo arrivo sul principale. */
  readonly lastArrival$ = new BehaviorSubject<{ at: string; count: number } | null>(this.readLast());
  /** Notifica all'interfaccia: movimenti arrivati da un altro dispositivo (aggiunti/modificati) e quanti eliminati. */
  readonly arrived$ = new Subject<{ txs: Transaction[]; deleted: number }>();

  private key: CryptoKey | null = null;
  private userId: string | null = null;
  private subs: Subscription[] = [];
  private timer?: ReturnType<typeof setInterval>;
  private busy: Promise<void> | null = null;
  readonly deviceId = this.ensureDeviceId();

  constructor(
    private auth: AuthService,
    private storage: StorageService,
    private categories: CategoryService,
    private recurring: RecurringService,
    private backup: BackupService,
    private telemetry: TelemetryService,
  ) {}

  get role(): RelayRole | null {
    try { const r = localStorage.getItem(ROLE); return r === 'main' || r === 'send' ? r : null; } catch { return null; }
  }
  get enabled(): boolean { return !!this.key && !!this.role; }

  /** Ruolo consigliato: l'app sulla schermata Home di iPhone (o l'app Android) è il principale, il browser invia. */
  get suggestedRole(): RelayRole {
    const standalone = matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
    const mobile = /iPhone|iPad|iPod|Android/.test(navigator.userAgent);
    return standalone || (mobile && !/Windows|Macintosh/.test(navigator.userAgent)) ? 'main' : 'send';
  }

  // ── Avvio / arresto (con l'account) ──────────────────────────────────────────

  async start(userId: string): Promise<void> {
    if (this.userId === userId) return;
    this.stop();
    this.userId = userId;
    const raw = secureStore.getItem(KEY_STORE);
    if (raw) {
      try {
        const { user, key } = JSON.parse(raw) as { user: string; key: string };
        if (user === userId) this.key = await importAesKey(fromB64(key));
      } catch { this.key = null; }
    }
    this.outboxCount$.next(this.readOutbox().length);
    if (!this.enabled) { this.status$.next('off'); return; }
    this.status$.next('idle');

    this.subs.push(this.storage.txChanges$.subscribe(c => this.queue(c)));
    this.subs.push(this.storage.txChanges$.pipe(debounceTime(2500)).subscribe(() => this.sync()));
    window.addEventListener('online', this.onWake);
    document.addEventListener('visibilitychange', this.onVisible);
    this.timer = setInterval(() => { if (document.visibilityState === 'visible') this.sync(); }, 90_000);
    await this.sync();
  }

  stop(): void {
    this.subs.forEach(s => s.unsubscribe());
    this.subs = [];
    clearInterval(this.timer);
    window.removeEventListener('online', this.onWake);
    document.removeEventListener('visibilitychange', this.onVisible);
    this.userId = null;
    this.key = null;
    this.status$.next('off');
  }

  // ── Attivazione ──────────────────────────────────────────────────────────────

  /** C'è già una password di passaggio impostata da un altro dispositivo? */
  async hasRemoteKey(): Promise<boolean> {
    const { data, error } = await this.auth.supabase.from('personal_data').select('check:data->relay->check').eq('user_id', this.uid).maybeSingle();
    if (error) throw new Error('Non è stato possibile leggere il cloud, riprova');
    return !!(data as { check?: string } | null)?.check;
  }

  /**
   * Attiva il passaggio su questo dispositivo. La prima volta la password viene scelta, sugli altri dispositivi va
   * reinserita uguale (si verifica con un testo di controllo cifrato).
   * @throws Error('PASSWORD_DIVERSA') se non coincide con quella scelta sull'altro dispositivo.
   */
  async enable(password: string, role: RelayRole): Promise<void> {
    if (!navigator.onLine) throw new Error('Nessuna connessione a internet');
    const raw = await deriveSharedKeyBytes(password, this.uid);
    const key = await importAesKey(raw);
    const { data, error } = await this.auth.supabase.from('personal_data').select('check:data->relay->check').eq('user_id', this.uid).maybeSingle();
    if (error) throw new Error('Non è stato possibile leggere il cloud, riprova');
    const check = (data as { check?: string } | null)?.check;
    if (check) {
      try {
        if ((await openJson<string>(key, check, AAD_CHECK)) !== CHECK_TEXT) throw new Error();
      } catch { throw new Error('PASSWORD_DIVERSA'); }
    } else {
      const sealed = await sealJson(key, CHECK_TEXT, AAD_CHECK);
      await mutateCloudDoc(this.auth.supabase, this.uid, doc => ({ ...doc, relay: { v: 1, check: sealed, items: doc.relay?.items ?? [], snapshot: doc.relay?.snapshot ?? null } }));
    }
    secureStore.setItem(KEY_STORE, JSON.stringify({ user: this.uid, key: toB64(raw) }));
    try { localStorage.setItem(ROLE, role); } catch { /* */ }
    this.telemetry.track('passaggio_attivato', { ruolo: role });
    const id = this.uid;
    this.userId = null;
    await this.start(id);
  }

  setRole(role: RelayRole): void {
    try { localStorage.setItem(ROLE, role); } catch { /* */ }
    this.sync();
  }

  /** Disattiva su questo dispositivo (le modifiche non ancora caricate restano solo qui). */
  disable(): void {
    secureStore.removeItem(KEY_STORE);
    secureStore.removeItem(OUTBOX);
    try { localStorage.removeItem(ROLE); } catch { /* */ }
    this.stop();
    this.outboxCount$.next(0);
    this.waitingCount$.next(0);
    this.snapshot$.next(null);
  }

  /**
   * Cancella dal cloud tutto ciò che riguarda il passaggio (casella, copia dei dati, testo di controllo):
   * serve per cambiare la password. Il backup sul cloud resta.
   */
  async resetRemote(): Promise<void> {
    await mutateCloudDoc(this.auth.supabase, this.uid, doc => { const d = { ...doc }; delete d.relay; return d; });
    this.disable();
  }

  // ── Sincronizzazione ─────────────────────────────────────────────────────────

  /** Carica le modifiche in uscita (chi invia) o scarica e applica quelle in arrivo (principale). */
  sync(): Promise<void> {
    if (!this.enabled || !this.userId) return Promise.resolve();
    if (this.busy) return this.busy;
    this.busy = (async () => {
      if (!navigator.onLine) { this.status$.next('offline'); return; }
      this.status$.next('working');
      try {
        if (this.role === 'send') await this.pushOutbox();
        else await this.pullInbox();
        await this.refreshInfo();
        if (this.status$.value === 'working') this.status$.next('idle');
      } catch (e) {
        this.telemetry.captureError(e, 'passaggio', { ruolo: this.role ?? '' });
        this.status$.next(navigator.onLine ? 'error' : 'offline');
      }
    })().finally(() => { this.busy = null; });
    return this.busy;
  }

  /** Il principale manda una copia completa dei suoi dati: l'altro dispositivo la scarica una volta e la cancella. */
  async sendSnapshot(): Promise<void> {
    const key = this.requireKey();
    const data = this.backup.collect();
    const sealed = await sealJson(key, data, AAD_SNAP);
    const snapshot: RelaySnapshot = { from: this.deviceId, at: new Date().toISOString(), transactions: data.transactions.length, data: sealed };
    await mutateCloudDoc(this.auth.supabase, this.uid, doc => {
      if (!doc.relay) throw new Error('Passaggio non attivo sul cloud: riattivalo');
      return { ...doc, relay: { ...doc.relay, snapshot } };
    });
    this.telemetry.track('passaggio_copia_inviata');
    await this.refreshInfo();
  }

  /** Scarica la copia dei dati mandata dal principale, la applica a questo dispositivo e la cancella dal cloud. */
  async receiveSnapshot(): Promise<number> {
    const key = this.requireKey();
    const { data, error } = await this.auth.supabase.from('personal_data').select('snap:data->relay->snapshot').eq('user_id', this.uid).maybeSingle();
    if (error) throw new Error('Non è stato possibile leggere il cloud, riprova');
    const snap = (data as { snap?: RelaySnapshot } | null)?.snap;
    if (!snap) throw new Error('Non c\'è nessuna copia in attesa');
    let payload: BackupData;
    try { payload = await openJson<BackupData>(key, snap.data, AAD_SNAP); } catch { throw new Error('PASSWORD_DIVERSA'); }
    const r = await this.backup.restoreData(payload);
    // le modifiche fatte qui e non ancora consegnate restano in coda (verranno mandate) e visibili qui
    const pending = this.readOutbox();
    const ups = pending.filter(o => o.op === 'upsert').map(o => (o as { tx: any }).tx);
    if (ups.length) this.storage.upsertTransactions(ups, false);
    pending.forEach(o => { if (o.op === 'delete') this.storage.deleteTransaction(o.id, false); });
    await this.deleteSnapshot(snap.at);
    this.telemetry.track('passaggio_copia_ricevuta');
    return r.transactions;
  }

  async deleteSnapshot(at?: string): Promise<void> {
    await mutateCloudDoc(this.auth.supabase, this.uid, doc => {
      if (!doc.relay?.snapshot || (at && doc.relay.snapshot.at !== at)) return doc;
      return { ...doc, relay: { ...doc.relay, snapshot: null } };
    });
    await this.refreshInfo();
  }

  // ── Interni ──────────────────────────────────────────────────────────────────

  private get uid(): string {
    const id = this.userId ?? this.auth.user?.id;
    if (!id) throw new Error('Accedi al tuo account');
    return id;
  }

  private requireKey(): CryptoKey {
    if (!this.key) throw new Error('Attiva prima il passaggio su questo dispositivo');
    return this.key;
  }

  /**
   * Rimanda al principale TUTTI i movimenti di questo dispositivo (o solo quelli dal `since`, AAAA-MM-GG).
   * Serve se sono stati inseriti prima di attivare il passaggio o di accedere all'account: allora non erano finiti in
   * coda. Sul principale si aggiungono o aggiornano per id, quindi quelli che ha già non si duplicano.
   */
  async resendAll(since?: string): Promise<number> {
    if (this.role !== 'send') throw new Error('Questo dispositivo non è impostato per inviare al principale');
    const txs = this.storage.transactionsSnapshot.filter(t => !since || t.date.slice(0, 10) >= since);
    txs.forEach(tx => this.queue({ op: 'upsert', tx }));
    await this.sync();
    if (this.status$.value === 'error' || this.status$.value === 'wrong-key') throw new Error('Invio non riuscito: controlla lo stato del passaggio');
    return txs.length;
  }

  /** Mette in coda una modifica fatta qui (solo se questo dispositivo invia). */
  private queue(c: TxChange): void {
    if (this.role !== 'send') return;
    const list = this.readOutbox().filter(x => (x.op === 'delete' ? x.id : x.tx.id) !== (c.op === 'delete' ? c.id : c.tx.id));
    list.push(c);
    secureStore.setItem(OUTBOX, JSON.stringify(list));
    this.outboxCount$.next(list.length);
  }

  private async pushOutbox(): Promise<void> {
    const ops = this.readOutbox();
    if (!ops.length) return;
    const key = this.requireKey();
    // con i movimenti viaggiano le categorie personalizzate che usano (sul principale potrebbero non esistere)
    const used = new Set(ops.filter(o => o.op === 'upsert').map(o => (o as { tx: { category: string } }).tx.category));
    const categories = this.categories.storedEntries.filter(c => used.has(c.id));
    const ruleIds = new Set(ops.filter(o => o.op === 'upsert').map(o => (o as { tx: { recurringId: string | null } }).tx.recurringId).filter(Boolean));
    const rules = this.recurring.snapshot.filter(r => ruleIds.has(r.id));
    const batch: RelayBatch = { ops, categories, rules };
    const item: RelayItem = { id: crypto.randomUUID(), from: this.deviceId, at: new Date().toISOString(), count: ops.length, data: await sealJson(key, batch, AAD_ITEM) };
    await mutateCloudDoc(this.auth.supabase, this.uid, doc => {
      if (!doc.relay) throw new Error('RELAY_MISSING');
      if (doc.relay.items.length >= MAX_ITEMS) throw new Error('Troppe modifiche in attesa: apri l\'app sul dispositivo principale');
      return { ...doc, relay: { ...doc.relay, items: [...doc.relay.items, item] } };
    }).catch(e => {
      // la password di passaggio è stata reimpostata da un altro dispositivo
      if ((e as Error).message === 'RELAY_MISSING') { this.status$.next('wrong-key'); return Promise.reject(e); }
      throw e;
    });
    // tolte dalla coda solo le modifiche caricate (nel frattempo potrebbero esserne arrivate altre)
    const sent = new Set(ops.map(o => JSON.stringify(o)));
    const rest = this.readOutbox().filter(o => !sent.has(JSON.stringify(o)));
    secureStore.setItem(OUTBOX, JSON.stringify(rest));
    this.outboxCount$.next(rest.length);
    this.telemetry.track('passaggio_inviato', { movimenti: ops.length });
  }

  private async pullInbox(): Promise<void> {
    const key = this.requireKey();
    const { data, error } = await this.auth.supabase.from('personal_data').select('items:data->relay->items').eq('user_id', this.uid).maybeSingle();
    if (error) throw error;
    const items = ((data as { items?: RelayItem[] } | null)?.items ?? []).filter(i => i.from !== this.deviceId);
    if (!items.length) return;

    const applied: string[] = [];
    const arrived: Transaction[] = [];
    let count = 0, unreadable = 0, deleted = 0;
    for (const item of items.sort((a, b) => a.at.localeCompare(b.at))) {
      let batch: RelayBatch;
      try { batch = await openJson<RelayBatch>(key, item.data, AAD_ITEM); } catch { unreadable++; continue; }
      if (batch.categories?.length) this.categories.upsertCustom(batch.categories.filter(c => c.isCustom));
      if (batch.rules?.length) this.recurring.merge(batch.rules);
      const upserts = batch.ops.filter(o => o.op === 'upsert').map(o => (o as { tx: any }).tx);
      if (upserts.length) this.storage.upsertTransactions(upserts, false);
      arrived.push(...upserts);
      for (const o of batch.ops) if (o.op === 'delete') { this.storage.deleteTransaction(o.id, false); deleted++; }
      count += batch.ops.length;
      applied.push(item.id);
    }
    if (applied.length) {
      const done = new Set(applied);
      // svuotamento: sul cloud non resta nulla di ciò che è arrivato
      await mutateCloudDoc(this.auth.supabase, this.uid, doc => doc.relay
        ? { ...doc, relay: { ...doc.relay, items: doc.relay.items.filter(i => !done.has(i.id)) } } : doc);
      const last = { at: new Date().toISOString(), count };
      try { localStorage.setItem(LAST, JSON.stringify(last)); } catch { /* */ }
      this.lastArrival$.next(last);
      this.arrived$.next({ txs: arrived, deleted });
      this.telemetry.track('passaggio_ricevuto', { movimenti: count });
    }
    if (unreadable) this.status$.next('wrong-key');
  }

  private async refreshInfo(): Promise<void> {
    const { data, error } = await this.auth.supabase.from('personal_data')
      .select('items:data->relay->items, at:data->relay->snapshot->at, from:data->relay->snapshot->from, n:data->relay->snapshot->transactions')
      .eq('user_id', this.uid).maybeSingle();
    if (error) return;
    const d = data as { items?: RelayItem[]; at?: string; from?: string; n?: number } | null;
    this.waitingCount$.next((d?.items ?? []).filter(i => i.from === this.deviceId).reduce((s, i) => s + (i.count || 1), 0));
    this.snapshot$.next(d?.at ? { at: d.at, transactions: d.n ?? 0, mine: d.from === this.deviceId } : null);
  }

  private readOutbox(): TxChange[] {
    try { const v = JSON.parse(secureStore.getItem(OUTBOX) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
  }

  private readLast(): { at: string; count: number } | null {
    try { return JSON.parse(localStorage.getItem(LAST) || 'null'); } catch { return null; }
  }

  private ensureDeviceId(): string {
    try {
      let id = localStorage.getItem(DEVICE);
      if (!id) { id = crypto.randomUUID(); localStorage.setItem(DEVICE, id); }
      return id;
    } catch { return 'device'; }
  }

  private onWake = () => this.sync();
  private onVisible = () => { if (document.visibilityState === 'visible') this.sync(); };
}
