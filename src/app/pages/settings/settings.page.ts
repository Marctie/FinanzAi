import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ToastController, AlertController, ModalController, ActionSheetController, IonContent, LoadingController } from '@ionic/angular';
import { Subscription } from 'rxjs';
import { User } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { NotificationService, PermissionState } from '../../services/notification.service';
import { CloudBackupInfo, SyncService, SyncStatus } from '../../services/sync.service';
import { CategoryService } from '../../services/category.service';
import { AuthComponent } from '../../components/auth/auth.component';
import { RecoveryCodeComponent } from '../../components/recovery-code/recovery-code.component';
import { MmImportComponent } from '../../components/mm-import/mm-import.component';
import { BulkImportComponent } from '../../components/bulk-import/bulk-import.component';
import { MmImportService } from '../../services/mm-import.service';
import { UserPreferences } from '../../models/user-preferences.model';
import { ThemeService } from '../../services/theme.service';
import { StorageService } from '../../services/storage.service';
import { AnalyticsService } from '../../services/analytics.service';
import { BackupService, PasswordRequiredError, RestoreResult, saveFile } from '../../services/backup.service';
import { SecurityService, SecurityState } from '../../services/security.service';
import { ThemeMode } from '../../models/user-preferences.model';
import { SecretKind } from '../../core/secure-store';
import { formatMoney } from '../../core/currency';
import { insertSummary } from '../../core/insert-summary';
import { RecurringService } from '../../services/recurring.service';
import { RelayRole, RelayService, RelayStatus } from '../../services/relay.service';

const BACKUP_PASSWORD_MIN = 8;

@Component({
  selector: 'app-settings',
  templateUrl: './settings.page.html',
  styleUrls: ['./settings.page.scss'],
  standalone: false,
})
export class SettingsPage implements OnInit, OnDestroy {
  @ViewChild(IonContent) content?: IonContent;
  currentTheme: ThemeMode = 'system';
  version = environment.appVersion;
  isImporting = false;
  user: User | null = null;
  displayName = '';
  syncStatus: SyncStatus = 'idle';
  permission: PermissionState = 'unsupported';
  prefs!: UserPreferences;
  recoveryCreatedAt: string | null | undefined = undefined;
  security!: SecurityState;
  /** undefined = in caricamento, null = nessun backup sul cloud. */
  cloud: CloudBackupInfo | null | undefined = undefined;
  cloudBusy = false;
  readonly autoLockOptions = [
    { value: 0, label: 'Subito' }, { value: 1, label: 'Dopo 1 minuto' },
    { value: 5, label: 'Dopo 5 minuti' }, { value: 15, label: 'Dopo 15 minuti' },
  ];
  relayStatus: RelayStatus = 'off';
  relayOutbox = 0;
  relayWaiting = 0;
  relaySnapshot: { at: string; transactions: number; mine: boolean } | null = null;
  relayLast: { at: string; count: number } | null = null;
  relayBusy = false;
  persisted: boolean | null = null;
  private subs: Subscription[] = [];

  constructor(
    private themeService: ThemeService,
    private storage:      StorageService,
    private analytics:    AnalyticsService,
    private backup:       BackupService,
    private toast:        ToastController,
    private alertCtrl:    AlertController,
    private sheetCtrl:    ActionSheetController,
    private modalCtrl:    ModalController,
    public  auth:         AuthService,
    public  notifications: NotificationService,
    private sync:         SyncService,
    private categories:   CategoryService,
    private mmImport:     MmImportService,
    public  securitySvc:  SecurityService,
    public  relay:        RelayService,
    private recurring:    RecurringService,
    private route:        ActivatedRoute,
    private loadingCtrl:  LoadingController,
  ) {}

  ngOnInit(): void {
    this.currentTheme = this.themeService.currentTheme;
    this.subs.push(
      this.auth.user$.subscribe(u => {
        this.user = u;
        this.recoveryCreatedAt = undefined;
        this.cloud = undefined;
        if (u) {
          this.auth.recoveryCodeCreatedAt().then(d => this.recoveryCreatedAt = d).catch(() => undefined);
          this.refreshCloud();
        }
      }),
      this.auth.displayName$.subscribe(() => this.displayName = this.auth.displayName),
      this.sync.status$.subscribe(s => this.syncStatus = s),
      this.notifications.permission$.subscribe(p => this.permission = p),
      this.storage.preferences.subscribe(p => this.prefs = p),
      this.securitySvc.state$.subscribe(s => this.security = s),
      this.relay.status$.subscribe(s => this.relayStatus = s),
      this.relay.outboxCount$.subscribe(n => this.relayOutbox = n),
      this.relay.waitingCount$.subscribe(n => this.relayWaiting = n),
      this.relay.snapshot$.subscribe(s => this.relaySnapshot = s),
      this.relay.lastArrival$.subscribe(l => this.relayLast = l),
    );
    navigator.storage?.persisted?.().then(p => this.persisted = p).catch(() => undefined);
  }

  /** Arrivando da un collegamento (es. "Accedi" o "Fai backup" in Home) si scorre alla sezione giusta. */
  ionViewDidEnter(): void {
    const frag = this.route.snapshot.fragment;
    if (!frag) return;
    setTimeout(() => {
      const el = document.getElementById('settings-' + frag);
      if (el && this.content) this.content.scrollToPoint(0, Math.max(0, el.offsetTop - 12), 350);
    }, 120);
  }

  // ─── Passaggio tra dispositivi ────────────────────────────────────────────
  get relayStatusLabel(): string {
    const role = this.relay.role;
    switch (this.relayStatus) {
      case 'working': return 'Aggiornamento in corso…';
      case 'offline': return 'Offline: riprovo appena torna la rete';
      case 'error': return 'Errore temporaneo: riprovo a breve';
      case 'wrong-key': return 'La password di passaggio non coincide con quella degli altri dispositivi';
      default:
        if (role === 'send') {
          const n = this.relayOutbox + this.relayWaiting;
          return n ? `${n} modific${n === 1 ? 'a' : 'he'} in attesa di arrivare al principale` : 'Tutto consegnato al dispositivo principale';
        }
        return this.relayLast
          ? `Ultimo arrivo: ${new Date(this.relayLast.at).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} (${this.relayLast.count})`
          : 'In attesa di movimenti dagli altri dispositivi';
    }
  }

  async enableRelay(): Promise<void> {
    const role = await this.pickRelayRole();
    if (!role) return;
    let exists = false;
    try { exists = await this.relay.hasRemoteKey(); } catch (e) { this.showToast((e as Error).message, 'danger'); return; }
    const pw = await this.askPassword(
      exists ? 'Password di passaggio' : 'Scegli la password di passaggio',
      exists ? 'Inserisci la stessa password scelta sull\u2019altro dispositivo.'
        : 'Cifra i movimenti che passano dal cloud. Dovrai inserirla uguale sugli altri dispositivi. Non viene mai inviata al server.',
      !exists);
    if (!pw) return;
    const loading = await this.loadingCtrl.create({ message: 'Preparo la chiave cifrata…' });
    await loading.present();
    try {
      await this.relay.enable(pw, role);
      this.showToast(role === 'main' ? 'Questo è il dispositivo principale' : 'Da qui i movimenti arriveranno al principale', 'success');
    } catch (e) {
      const msg = (e as Error).message;
      this.showToast(msg === 'PASSWORD_DIVERSA' ? 'Password diversa da quella scelta sull\u2019altro dispositivo' : msg, 'danger');
    } finally { loading.dismiss(); }
  }

  /** Rimanda al principale i movimenti di questo dispositivo (es. importati prima di attivare il passaggio). */
  async resendToMain(): Promise<void> {
    const all = this.storage.transactionsSnapshot.length;
    const a = await this.alertCtrl.create({
      header: 'Rimandare i movimenti al principale?',
      message: `Usalo se hai inserito o importato movimenti prima di attivare il passaggio. Sul dispositivo principale `
        + `vengono aggiunti solo quelli che non ha già (nessun doppione). Puoi limitarti a quelli da una certa data.`,
      inputs: [{ name: 'since', type: 'date', label: 'Dal giorno (facoltativo)' }],
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: `Rimanda`, role: 'confirm' }],
    });
    await a.present();
    const { role, data } = await a.onDidDismiss();
    if (role !== 'confirm') return;
    this.relayBusy = true;
    try {
      const n = await this.relay.resendAll((data?.values?.since || '') || undefined);
      this.showToast(`${n} di ${all} movimenti in viaggio verso il principale: apri l\u2019app sull\u2019iPhone`, 'success');
    } catch (e) { this.showToast((e as Error).message, 'danger'); }
    finally { this.relayBusy = false; }
  }

  async changeRelayRole(): Promise<void> {
    const role = await this.pickRelayRole();
    if (role) this.relay.setRole(role);
  }

  async relaySyncNow(): Promise<void> {
    this.relayBusy = true;
    try { await this.relay.sync(); } finally { this.relayBusy = false; }
    if (this.relayStatus === 'idle') this.showToast('Aggiornato', 'success');
  }

  async sendSnapshot(): Promise<void> {
    const a = await this.alertCtrl.create({
      header: 'Mandare i dati agli altri dispositivi?',
      message: 'Una copia cifrata di movimenti, budget, obiettivi, categorie e ricorrenze va sul cloud. Viene cancellata appena '
        + 'l\u2019altro dispositivo la riceve (o quando la elimini tu da qui).',
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Manda', role: 'confirm' }],
    });
    await a.present();
    if ((await a.onDidDismiss()).role !== 'confirm') return;
    this.relayBusy = true;
    try { await this.relay.sendSnapshot(); this.showToast('Copia pronta: aprila sull\u2019altro dispositivo', 'success'); }
    catch (e) { this.showToast((e as Error).message, 'danger'); }
    finally { this.relayBusy = false; }
  }

  async receiveSnapshot(): Promise<void> {
    const a = await this.alertCtrl.create({
      header: 'Ricevere i dati?',
      message: `I dati di questo dispositivo verranno sostituiti con quelli del principale (${this.relaySnapshot?.transactions ?? 0} movimenti). `
        + 'Prima viene salvato un backup automatico. Poi la copia viene cancellata dal cloud.',
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Ricevi', role: 'confirm' }],
    });
    await a.present();
    if ((await a.onDidDismiss()).role !== 'confirm') return;
    this.relayBusy = true;
    try {
      const n = await this.relay.receiveSnapshot();
      this.showToast(`Ricevuti ${n} movimenti · copia cancellata dal cloud`, 'success');
    } catch (e) {
      const msg = (e as Error).message;
      this.showToast(msg === 'PASSWORD_DIVERSA' ? 'La copia è cifrata con un\u2019altra password' : msg, 'danger');
    } finally { this.relayBusy = false; }
  }

  async deleteSnapshot(): Promise<void> {
    try { await this.relay.deleteSnapshot(); this.showToast('Copia eliminata dal cloud', 'medium'); }
    catch (e) { this.showToast((e as Error).message, 'danger'); }
  }

  async disableRelay(): Promise<void> {
    const pending = this.relayOutbox;
    const a = await this.alertCtrl.create({
      header: 'Disattivare il passaggio qui?',
      message: pending ? `${pending} modifiche non sono ancora partite e resteranno solo su questo dispositivo.` : 'Potrai riattivarlo con la stessa password.',
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Disattiva', role: 'destructive' }],
    });
    await a.present();
    if ((await a.onDidDismiss()).role === 'destructive') this.relay.disable();
  }

  async resetRelay(): Promise<void> {
    const a = await this.alertCtrl.create({
      header: 'Reimpostare la password di passaggio?',
      message: 'Dal cloud vengono cancellati la casella e la copia in attesa (il backup resta). Poi dovrai riattivare il passaggio '
        + 'su tutti i dispositivi con la nuova password.',
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Reimposta', role: 'destructive' }],
    });
    await a.present();
    if ((await a.onDidDismiss()).role !== 'destructive') return;
    try { await this.relay.resetRemote(); this.showToast('Passaggio reimpostato: riattivalo con la nuova password', 'medium'); }
    catch (e) { this.showToast((e as Error).message, 'danger'); }
  }

  private async pickRelayRole(): Promise<RelayRole | null> {
    const suggested = this.relay.suggestedRole;
    const s = await this.sheetCtrl.create({
      header: 'Che ruolo ha questo dispositivo?',
      subHeader: 'Il principale tiene i dati; gli altri gli mandano i movimenti che inserisci.',
      buttons: [
        { text: 'Principale (dove tengo i dati, es. iPhone)' + (suggested === 'main' ? ' · consigliato' : ''), data: 'main', icon: 'phone-portrait-outline' },
        { text: 'Invia al principale (es. computer)' + (suggested === 'send' ? ' · consigliato' : ''), data: 'send', icon: 'laptop-outline' },
        { text: 'Annulla', role: 'cancel' },
      ],
    });
    await s.present();
    const { data, role } = await s.onDidDismiss();
    return role === 'cancel' ? null : (data as RelayRole | undefined) ?? null;
  }

  /** Inserimento massivo da testo incollato o file (CSV/TXT/JSON), con anteprima. */
  async openBulkImport(): Promise<void> {
    const m = await this.modalCtrl.create({ component: BulkImportComponent, cssClass: 'bulk-modal' });
    await m.present();
    const { data } = await m.onDidDismiss();
    if (data?.txs?.length) {
      const s = insertSummary(data.txs, 'Inseriti', id => this.categories.getCategoryById(id)?.name ?? id);
      await this.notifications.announce(s.title, s.body);
    }
  }

  /** Dove stanno i dati e quanto sono al sicuro (spiegazione per l'utente). */
  async storageInfo(): Promise<void> {
    const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
    const where = this.notifications.isNative
      ? 'nella memoria privata dell\u2019app sul telefono'
      : standalone ? 'nella memoria privata dell\u2019app sulla schermata Home (separata da Safari)'
        : 'nella memoria di questo browser, per il sito di FinanzAI';
    const persist = this.persisted === true ? 'Il sistema ha confermato che non li cancellerà per fare spazio.'
      : this.persisted === false ? 'Il sistema non garantisce di conservarli se la memoria del dispositivo si riempie.' : '';
    const a = await this.alertCtrl.create({
      header: 'Dove sono i tuoi dati',
      message: `I movimenti sono salvati ${where}, cifrati (AES-256). Non vanno su nessun server, salvo il backup cifrato e il passaggio tra dispositivi. ${persist} `
        + 'Si perdono se elimini l\u2019app (o l\u2019icona dalla schermata Home), se cancelli i dati dei siti in Safari, o se perdi o cambi il telefono. '
        + 'Per questo conviene un backup cifrato regolare su File (iCloud Drive) o sul cloud.',
      buttons: [{ text: 'Chiudi', role: 'cancel' }, { text: 'Fai backup ora', role: 'confirm' }],
    });
    await a.present();
    if ((await a.onDidDismiss()).role === 'confirm') this.exportBackup();
  }

  ngOnDestroy(): void { this.subs.forEach(s => s.unsubscribe()); }

  // ─── Sicurezza e privacy ───────────────────────────────────────────────────
  get encryptionLabel(): string {
    if (this.security.mode === 'plain') return 'Non disponibile su questo browser';
    if (this.security.mode === 'pin') return this.security.kind === 'password' ? 'Attiva · protetta dalla password' : 'Attiva · protetta dal PIN';
    return 'Attiva · chiave del dispositivo';
  }

  get autoLockLabel(): string {
    return this.autoLockOptions.find(o => o.value === this.security.lock.autoLockMinutes)?.label ?? '';
  }

  async chooseLock(): Promise<void> {
    const kind = await this.pickSecretKind('Proteggi l’app');
    if (!kind) return;
    try {
      if (await this.securitySvc.enableLock(kind)) {
        await this.showAlert(kind === 'pin' ? 'PIN attivato' : 'Password attivata',
          'D’ora in poi i tuoi dati si aprono solo con il codice scelto. Se lo dimentichi non si possono recuperare: ' +
          'tieni sempre un backup cifrato aggiornato (qui sotto, in "Backup e dati").');
      }
    } catch (e) { this.showToast((e as Error).message, 'danger'); }
  }

  async changeLock(): Promise<void> {
    const kind = await this.pickSecretKind('Nuovo codice di blocco');
    if (!kind) return;
    try {
      if (await this.securitySvc.changeSecret(kind)) this.showToast(kind === 'pin' ? 'PIN cambiato' : 'Password cambiata', 'success');
    } catch (e) { this.showToast((e as Error).message, 'danger'); }
  }

  async disableLock(): Promise<void> {
    const a = await this.alertCtrl.create({
      header: 'Disattivare il blocco?',
      message: 'I dati restano cifrati sul dispositivo, ma chi ha in mano il telefono sbloccato potrà aprire FinanzAI.',
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Disattiva', role: 'destructive' }],
    });
    await a.present();
    if ((await a.onDidDismiss()).role !== 'destructive') return;
    try {
      if (await this.securitySvc.disableLock()) this.showToast('Blocco disattivato', 'medium');
    } catch (e) { this.showToast((e as Error).message, 'danger'); }
  }

  async chooseAutoLock(): Promise<void> {
    const s = await this.sheetCtrl.create({
      header: 'Chiedi il codice quando torni nell’app',
      buttons: [
        ...this.autoLockOptions.map(o => ({ text: o.label, data: o.value, role: o.value === this.security.lock.autoLockMinutes ? 'selected' : undefined })),
        { text: 'Annulla', role: 'cancel' },
      ],
    });
    await s.present();
    const { data, role } = await s.onDidDismiss();
    if (role !== 'cancel' && typeof data === 'number') this.securitySvc.setAutoLock(data);
  }

  setShield(ev: CustomEvent): void { this.securitySvc.setPrivacyShield((ev.detail as { checked: boolean }).checked); }
  setHideAmounts(ev: CustomEvent): void { this.securitySvc.setHideAmounts((ev.detail as { checked: boolean }).checked); }
  lockNow(): void { this.securitySvc.lockNow(); }

  private async pickSecretKind(header: string): Promise<SecretKind | null> {
    const s = await this.sheetCtrl.create({
      header,
      subHeader: 'Il codice cifra la chiave dei tuoi dati: senza, nessuno può leggerli.',
      buttons: [
        { text: 'PIN a 6 cifre (veloce)', data: 'pin', icon: 'keypad-outline' },
        { text: 'Password (massima sicurezza)', data: 'password', icon: 'key-outline' },
        { text: 'Annulla', role: 'cancel' },
      ],
    });
    await s.present();
    const { data, role } = await s.onDidDismiss();
    return role === 'cancel' ? null : (data as SecretKind | undefined) ?? null;
  }

  // ─── Account ───────────────────────────────────────────────────────────────
  get syncLabel(): string {
    const labels: Record<SyncStatus, string> = {
      idle: 'Wallet condivisi: in attesa',
      syncing: 'Wallet condivisi: aggiornamento…',
      synced: 'Wallet condivisi aggiornati',
      offline: 'Offline: le modifiche ai wallet partiranno appena torna la rete',
      error: 'Errore di sincronizzazione dei wallet: riprovo a breve',
    };
    return labels[this.syncStatus];
  }

  async openAuth(mode: 'login' | 'signup'): Promise<void> {
    const m = await this.modalCtrl.create({ component: AuthComponent, componentProps: { mode } });
    await m.present();
  }

  async changeName(): Promise<void> {
    const a = await this.alertCtrl.create({
      header: 'Nome visibile', message: 'È il nome che vedono gli altri membri dei tuoi wallet.',
      inputs: [{ name: 'name', value: this.displayName, attributes: { maxlength: 40 } }],
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Salva', role: 'confirm' }],
    });
    await a.present();
    const { role, data } = await a.onDidDismiss();
    const name = (data?.values?.name ?? '').trim();
    if (role !== 'confirm' || !name) return;
    try { await this.auth.setDisplayName(name); this.showToast('Nome aggiornato', 'success'); }
    catch (e) { this.showToast((e as Error).message, 'danger'); }
  }

  async changePassword(): Promise<void> {
    const a = await this.alertCtrl.create({
      header: 'Cambia password',
      inputs: [
        { name: 'p1', type: 'password', placeholder: 'Nuova password (min. 8 caratteri)', attributes: { autocomplete: 'new-password' } },
        { name: 'p2', type: 'password', placeholder: 'Ripeti la nuova password', attributes: { autocomplete: 'new-password' } },
      ],
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Cambia', role: 'confirm' }],
    });
    await a.present();
    const { role, data } = await a.onDidDismiss();
    if (role !== 'confirm') return;
    const { p1, p2 } = data.values;
    if ((p1 ?? '').length < 8) { this.showToast('La password deve avere almeno 8 caratteri', 'warning'); return; }
    if (p1 !== p2) { this.showToast('Le due password non coincidono', 'warning'); return; }
    try { await this.auth.updatePassword(p1); this.showToast('Password cambiata', 'success'); }
    catch (e) { this.showToast((e as Error).message, 'danger'); }
  }

  async newRecoveryCode(): Promise<void> {
    if (this.recoveryCreatedAt) {
      const a = await this.alertCtrl.create({
        header: 'Nuovo codice di recupero?', message: 'Il codice attuale smetterà di funzionare.',
        buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Genera', role: 'confirm' }],
      });
      await a.present();
      if ((await a.onDidDismiss()).role !== 'confirm') return;
    }
    try {
      const code = await this.auth.createRecoveryCode();
      this.recoveryCreatedAt = new Date().toISOString();
      const m = await this.modalCtrl.create({ component: RecoveryCodeComponent, componentProps: { code }, backdropDismiss: false });
      await m.present();
    } catch (e) { this.showToast((e as Error).message, 'danger'); }
  }

  get recoveryLabel(): string {
    if (this.recoveryCreatedAt === undefined) return '…';
    if (!this.recoveryCreatedAt) return 'Non ancora creato';
    return 'Creato il ' + new Date(this.recoveryCreatedAt).toLocaleDateString('it-IT');
  }

  async signOut(): Promise<void> {
    const a = await this.alertCtrl.create({
      header: 'Uscire dall’account?',
      message: this.sync.pendingChanges
        ? 'Ci sono modifiche ai wallet condivisi non ancora inviate: se esci adesso andranno perse. Collegati a internet e attendi.'
        : 'I tuoi movimenti, budget e obiettivi restano su questo dispositivo. I wallet condivisi torneranno quando accedi di nuovo.',
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Esci', role: 'destructive' }],
    });
    await a.present();
    if ((await a.onDidDismiss()).role === 'destructive') await this.auth.signOut();
  }

  async deleteAccount(): Promise<void> {
    const a = await this.alertCtrl.create({
      header: 'Eliminare l’account?',
      message: 'Account, backup sul cloud e appartenenza ai wallet verranno eliminati definitivamente. I dati su questo dispositivo restano. Scrivi ELIMINA per confermare.',
      inputs: [{ name: 'confirm', placeholder: 'ELIMINA' }],
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Elimina', role: 'destructive' }],
    });
    await a.present();
    const { role, data } = await a.onDidDismiss();
    if (role !== 'destructive' || (data?.values?.confirm ?? '').trim().toUpperCase() !== 'ELIMINA') return;
    try { await this.notifications.disablePush(); await this.auth.deleteAccount(); }
    catch (e) { this.showToast((e as Error).message, 'danger'); }
  }

  // ─── Backup sul cloud (cifrato end-to-end, solo su richiesta) ──────────────
  get cloudLabel(): string {
    if (this.cloud === undefined) return 'Controllo…';
    if (!this.cloud) return 'Nessun backup sul cloud';
    const d = new Date(this.cloud.savedAt).toLocaleString('it-IT', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    return this.cloud.encrypted ? `Cifrato · ${d}` : `Vecchio backup NON cifrato · ${d}`;
  }

  async refreshCloud(): Promise<void> {
    if (!this.user || !navigator.onLine) { this.cloud = null; return; }
    try { this.cloud = await this.sync.cloudBackupInfo(); } catch { this.cloud = null; }
  }

  async backupToCloud(): Promise<void> {
    const pw = await this.askPassword('Backup cifrato sul cloud',
      'I dati vengono cifrati su questo telefono con questa password prima di partire: sul server arriva solo testo ' +
      'illeggibile. Usa una password diversa da quella dell’account e conservala: senza non si può ripristinare.', true);
    if (!pw) return;
    this.cloudBusy = true;
    try {
      this.cloud = await this.sync.backupToCloud(pw);
      this.showToast('Backup cifrato salvato sul cloud', 'success');
    } catch (e) { this.showToast((e as Error).message, 'danger'); }
    finally { this.cloudBusy = false; }
  }

  async restoreFromCloud(): Promise<void> {
    const a = await this.alertCtrl.create({
      header: 'Ripristinare dal cloud?',
      message: 'I dati di questo dispositivo verranno sostituiti con quelli del backup (prima viene salvato un backup automatico locale).',
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Ripristina', role: 'destructive' }],
    });
    await a.present();
    if ((await a.onDidDismiss()).role !== 'destructive') return;
    let pw: string | undefined;
    if (this.cloud?.encrypted) {
      pw = (await this.askPassword('Password del backup', 'Inserisci la password scelta quando hai salvato il backup.', false)) ?? undefined;
      if (!pw) return;
    }
    this.cloudBusy = true;
    try {
      const n = await this.sync.restoreFromCloud(pw);
      this.showToast(`Ripristinati ${n} movimenti dal cloud`, 'success');
    } catch (e) {
      this.showToast(e instanceof PasswordRequiredError ? 'Password del backup errata' : (e as Error).message, 'danger');
    } finally { this.cloudBusy = false; }
  }

  async deleteCloudBackup(): Promise<void> {
    const a = await this.alertCtrl.create({
      header: 'Eliminare il backup dal cloud?',
      message: 'La copia sul server viene cancellata. I dati su questo dispositivo restano.',
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Elimina', role: 'destructive' }],
    });
    await a.present();
    if ((await a.onDidDismiss()).role !== 'destructive') return;
    this.cloudBusy = true;
    try { await this.sync.deleteCloudBackup(); this.cloud = null; this.showToast('Backup sul cloud eliminato', 'medium'); }
    catch (e) { this.showToast((e as Error).message, 'danger'); }
    finally { this.cloudBusy = false; }
  }

  // ─── Notifiche ─────────────────────────────────────────────────────────────
  /** L'interruttore è acceso solo se la preferenza è attiva E il permesso di sistema è concesso. */
  get notificationsOn(): boolean {
    return !!this.prefs?.notificationsEnabled && this.permission === 'granted';
  }

  /** Chiamata direttamente dal tocco dell'utente (iOS mostra la richiesta di sistema solo così). */
  async toggleNotifications(ev: CustomEvent): Promise<void> {
    const want = (ev.detail as { checked: boolean }).checked;
    if (want === this.notificationsOn) return;
    if (!want) {
      this.updatePrefs({ notificationsEnabled: false });
      await this.notifications.disablePush();
      return;
    }
    await this.enableNotifications();
  }

  async enableNotifications(): Promise<void> {
    const r = await this.notifications.activate();
    if (r === 'granted') {
      this.updatePrefs({ notificationsEnabled: true });
      this.showToast('Notifiche attivate', 'success');
      return;
    }
    this.updatePrefs({ notificationsEnabled: false });
    let msg: string;
    if (r === 'needs-home-screen') {
      msg = 'Su iPhone le notifiche funzionano solo con l’app nella schermata Home: in Safari tocca Condividi, poi "Aggiungi a schermata Home", e apri FinanzAI da lì.';
    } else if (r === 'unsupported') {
      msg = 'Questo browser non supporta le notifiche.';
    } else if (this.notifications.isNative) {
      msg = 'Permesso negato. Puoi attivarlo da Impostazioni di Android, App, FinanzAI, Notifiche.';
    } else {
      msg = 'Permesso negato. Puoi riattivarlo dalle impostazioni del sito nel browser o, su iPhone, da Impostazioni, Notifiche, FinanzAI.';
    }
    await this.showAlert('Notifiche non attive', msg);
  }

  updatePrefs(patch: Partial<UserPreferences>): void {
    this.storage.savePreferences({ ...this.storage.prefsSnapshot, ...patch });
  }

  setPref(key: keyof UserPreferences, ev: CustomEvent): void {
    this.updatePrefs({ [key]: (ev.detail as { checked: boolean }).checked } as Partial<UserPreferences>);
  }

  setNotifyTime(ev: CustomEvent): void {
    const v = String((ev.detail as { value?: string }).value ?? '');
    const m = /(\d{2}):(\d{2})/.exec(v);
    if (m) this.updatePrefs({ notifyTime: `${m[1]}:${m[2]}` });
  }

  async sendTest(): Promise<void> {
    this.showToast(await this.notifications.sendTest(), 'medium');
  }

  setTheme(mode: ThemeMode): void {
    this.currentTheme = mode;
    this.themeService.setTheme(mode);
  }

  // ─── Backup e dati ─────────────────────────────────────────────────────────
  async exportCsv(): Promise<void> {
    const txs = this.storage.transactionsSnapshot;
    if (!txs.length) {
      this.showToast('Nessuna transazione da esportare.', 'warning');
      return;
    }
    const a = await this.alertCtrl.create({
      header: 'Esportare in CSV?',
      message: 'Il file CSV NON è cifrato: chiunque lo apra può leggere i tuoi movimenti. Per conservare i dati usa il backup cifrato.',
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Esporta', role: 'confirm' }],
    });
    await a.present();
    if ((await a.onDidDismiss()).role !== 'confirm') return;

    const cell = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const header = ['Data', 'Tipo', 'Importo', 'Categoria', 'Descrizione', 'Note', 'Importo originale', 'Cambio'];
    const rows = txs.map(t => [
      t.date,
      t.type === 'income' ? 'Entrata' : 'Uscita',
      this.analytics.formatCurrency(t.amount),
      cell(this.categories.getCategoryById(t.category)?.name ?? t.category),
      // Niente formule nei fogli di calcolo: un testo che inizia con = + - @ viene reso innocuo.
      cell(this.safeCell(t.title ?? '')),
      cell(this.safeCell(t.notes ?? '')),
      t.original ? cell(formatMoney(t.original.amount, t.original.currency)) : '',
      t.original ? `1 ${t.original.currency} = ${(1 / t.original.rate).toFixed(4).replace('.', ',')} EUR` : '',
    ]);
    const csv = [header, ...rows].map(r => r.join(';')).join('\n');
    const r = await saveFile(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }),
      `finanzai_export_${new Date().toISOString().slice(0, 10)}.csv`);
    if (r !== 'cancelled') this.showToast(`Esportate ${txs.length} transazioni.`, 'success');
  }

  async exportBackup(): Promise<void> {
    const pw = await this.askPassword('Backup cifrato',
      'Il file sarà protetto da questa password (servirà per ripristinarlo). Conservala: senza, il file non si apre.', true);
    if (!pw) return;
    try {
      const r = await this.backup.exportBackup(pw);
      if (r !== 'cancelled') this.showToast('Backup cifrato creato', 'success');
    } catch (e) { this.showToast((e as Error).message || 'Backup non riuscito', 'danger'); }
  }

  async onBackupFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    const a = await this.alertCtrl.create({
      header: 'Ripristina backup',
      message: 'Il ripristino sovrascriverà tutti i dati attuali con quelli del file (prima viene salvato un backup automatico). Continuare?',
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Ripristina', role: 'destructive' }],
    });
    await a.present();
    if ((await a.onDidDismiss()).role !== 'destructive') return;

    let password: string | undefined;
    if (await this.backup.isEncryptedFile(file)) {
      password = (await this.askPassword('Password del backup', 'Il file è cifrato: inserisci la password usata per crearlo.', false)) ?? undefined;
      if (!password) return;
    }
    this.isImporting = true;
    try {
      this.showRestored(await this.backup.importBackup(file, password));
    } catch (e) {
      this.showToast(e instanceof PasswordRequiredError ? 'Password errata: riprova' : ((e as Error).message ?? 'Errore durante il ripristino del backup.'), 'danger');
    } finally {
      this.isImporting = false;
    }
  }

  get lastAutoBackupLabel(): string {
    const iso = this.backup.lastAutoBackupAt;
    if (!iso) return 'Nessuno ancora';
    return new Date(iso).toLocaleString('it-IT', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  async restoreAutoBackup(): Promise<void> {
    const a = await this.alertCtrl.create({
      header: 'Ripristina backup automatico',
      message: `Verranno ripristinati i dati salvati automaticamente il ${this.lastAutoBackupLabel}, sovrascrivendo quelli attuali. Continuare?`,
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Ripristina', role: 'destructive' }],
    });
    await a.present();
    if ((await a.onDidDismiss()).role !== 'destructive') return;
    try { this.showRestored(await this.backup.restoreFromAutoBackup()); }
    catch (e) { this.showToast((e as Error).message ?? 'Errore durante il ripristino.', 'danger'); }
  }

  /** Importazione da Money Manager: lettura sul dispositivo, anteprima con abbinamento delle categorie, conferma. */
  async onMmFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.isImporting = true;
    try {
      const data = await this.mmImport.read(file);
      if (!data.transactions.length) { this.showToast('Il file non contiene movimenti.', 'warning'); return; }
      const m = await this.modalCtrl.create({ component: MmImportComponent, componentProps: { data } });
      await m.present();
      const r = (await m.onDidDismiss()).data as { added: number; updated: number; skipped: number; categories: number; budgets: number } | undefined;
      if (r) {
        this.showToast(`Importati ${r.added} movimenti nuovi${r.skipped ? ` (${r.skipped} già presenti, lasciati com'erano)` : ''}, ${r.categories} categorie nuove, ${r.budgets} budget.`, 'success');
      }
    } catch (e) {
      this.showToast((e as Error).message || 'File non valido.', 'danger');
    } finally {
      this.isImporting = false;
    }
  }

  async clearData(): Promise<void> {
    const a = await this.alertCtrl.create({
      header: 'Cancellare tutti i dati?',
      message: 'Movimenti, budget, obiettivi, categorie e carte personali verranno eliminati da questo dispositivo. ' +
        'I wallet condivisi e il backup sul cloud non vengono toccati. Resta un backup automatico locale. Scrivi CANCELLA per confermare.',
      inputs: [{ name: 'confirm', placeholder: 'CANCELLA' }],
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Cancella', role: 'destructive' }],
    });
    await a.present();
    const { role, data } = await a.onDidDismiss();
    if (role !== 'destructive' || (data?.values?.confirm ?? '').trim().toUpperCase() !== 'CANCELLA') return;
    await this.backup.autoBackup();
    this.storage.clearPersonal();
    this.categories.restoreCustom([]);
    this.recurring.restore([]);
    this.showToast('Dati cancellati da questo dispositivo', 'success');
  }

  // ─── Utilità ───────────────────────────────────────────────────────────────

  /** Chiede una password (con conferma se `confirm`). Restituisce null se annullata. */
  private async askPassword(header: string, message: string, confirm: boolean): Promise<string | null> {
    return new Promise(resolve => {
      const inputs = [
        { name: 'p1', type: 'password' as const, placeholder: confirm ? `Password (min. ${BACKUP_PASSWORD_MIN} caratteri)` : 'Password',
          attributes: { autocomplete: confirm ? 'new-password' : 'current-password' } },
        ...(confirm ? [{ name: 'p2', type: 'password' as const, placeholder: 'Ripeti la password', attributes: { autocomplete: 'new-password' } }] : []),
      ];
      this.alertCtrl.create({
        header, message, inputs, backdropDismiss: false,
        buttons: [
          { text: 'Annulla', role: 'cancel', handler: () => resolve(null) },
          {
            text: 'OK',
            handler: (v: { p1?: string; p2?: string }) => {
              const p1 = v.p1 ?? '';
              if (confirm && p1.length < BACKUP_PASSWORD_MIN) { this.showToast(`Almeno ${BACKUP_PASSWORD_MIN} caratteri`, 'warning'); return false; }
              if (!p1) return false;
              if (confirm && p1 !== v.p2) { this.showToast('Le due password non coincidono', 'warning'); return false; }
              resolve(p1);
              return true;
            },
          },
        ],
      }).then(a => a.present());
    });
  }

  private safeCell(s: string): string {
    return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  }

  private showRestored(r: RestoreResult): void {
    this.showToast(`Ripristinati ${r.transactions} movimenti, ${r.budgets} budget, ${r.goals} obiettivi, ${r.categories} categorie personalizzate.`, 'success');
  }

  private async showAlert(header: string, message: string): Promise<void> {
    const a = await this.alertCtrl.create({ header, message, buttons: ['OK'] });
    await a.present();
  }

  private async showToast(msg: string, color: string): Promise<void> {
    const t = await this.toast.create({ message: msg, duration: 2800, color, position: 'bottom' });
    t.present();
  }
}
