import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { LockSettings, SecretKind, VaultMode, secureStore } from '../core/secure-store';
import { promptSecret } from '../core/lock-screen';
import { TelemetryService } from './telemetry.service';
import { weakPin } from '../core/pin.util';

export interface SecurityState {
  mode: VaultMode;
  kind: SecretKind | null;
  lock: LockSettings;
  hideAmounts: boolean;
}

const HIDE_AMOUNTS_KEY = 'finanzai_hide_amounts';
const PIN_LENGTH = 6;
const PASSWORD_MIN = 8;

/** Applica (o toglie) la modalità "importi nascosti" alla pagina. */
export function applyHideAmounts(on = readHideAmounts()): void {
  document.documentElement.classList.toggle('fz-hide-amounts', on);
}

function readHideAmounts(): boolean {
  try { return localStorage.getItem(HIDE_AMOUNTS_KEY) === '1'; } catch { return false; }
}

/**
 * Impostazioni di sicurezza: PIN o password di blocco (che cifra la chiave dei dati), blocco automatico,
 * schermo di privacy in background, importi nascosti.
 */
@Injectable({ providedIn: 'root' })
export class SecurityService {
  readonly state$ = new BehaviorSubject<SecurityState>(this.read());

  constructor(private telemetry: TelemetryService) {
    applyHideAmounts();
  }

  get state(): SecurityState { return this.state$.value; }

  /** Attiva il blocco con un PIN a 6 cifre o con una password (più robusta). @returns true se attivato. */
  async enableLock(kind: SecretKind): Promise<boolean> {
    const secret = await this.askNew(kind);
    if (!secret) return false;
    await secureStore.setSecret(secret, kind);
    this.telemetry.track('blocco_attivato', { tipo: kind });
    this.refresh();
    return true;
  }

  /** Cambia PIN/password (anche passando da PIN a password e viceversa). */
  async changeSecret(kind: SecretKind): Promise<boolean> {
    if (!(await this.askCurrent('Conferma con il codice attuale'))) return false;
    const secret = await this.askNew(kind);
    if (!secret) return false;
    await secureStore.setSecret(secret, kind);
    this.telemetry.track('blocco_cambiato', { tipo: kind });
    this.refresh();
    return true;
  }

  /** Toglie il blocco: i dati restano cifrati con la chiave del dispositivo. */
  async disableLock(): Promise<boolean> {
    const current = await this.askCurrent('Disattiva il blocco');
    if (!current) return false;
    await secureStore.removeSecret(current);
    this.telemetry.track('blocco_disattivato');
    this.refresh();
    return true;
  }

  setAutoLock(minutes: number): void {
    secureStore.saveLockSettings({ ...secureStore.lockSettings, autoLockMinutes: minutes });
    this.refresh();
  }

  setPrivacyShield(on: boolean): void {
    secureStore.saveLockSettings({ ...secureStore.lockSettings, privacyShield: on });
    this.refresh();
  }

  setHideAmounts(on: boolean): void {
    try { localStorage.setItem(HIDE_AMOUNTS_KEY, on ? '1' : '0'); } catch { /* */ }
    applyHideAmounts(on);
    this.refresh();
  }

  toggleHideAmounts(): void { this.setHideAmounts(!this.state.hideAmounts); }

  lockNow(): Promise<void> { return secureStore.lockNow(); }

  // ─── Interni ─────────────────────────────────────────────────────────────────

  private async askCurrent(title: string): Promise<string | null> {
    const kind = secureStore.secretKind ?? 'pin';
    return promptSecret({
      title, subtitle: kind === 'pin' ? 'Inserisci il PIN attuale' : 'Inserisci la password attuale',
      kind, pinLength: secureStore.pinLength, minLength: 1, cancelable: true,
      validate: async v => {
        try { await secureStore.verify(v); return null; }
        catch (e) {
          if ((e as Error).message === 'ATTENDI') return `Troppi tentativi: riprova tra ${secureStore.retryInSeconds} s`;
          return kind === 'pin' ? 'PIN errato' : 'Password errata';
        }
      },
    });
  }

  private async askNew(kind: SecretKind): Promise<string | null> {
    const isPin = kind === 'pin';
    const first = await promptSecret({
      title: isPin ? 'Scegli un PIN' : 'Scegli una password',
      subtitle: isPin
        ? `${PIN_LENGTH} cifre. Senza PIN nessuno può aprire i tuoi dati: annotalo in un posto sicuro.`
        : `Almeno ${PASSWORD_MIN} caratteri. Senza password nessuno può aprire i tuoi dati: annotala in un posto sicuro.`,
      kind, pinLength: PIN_LENGTH, minLength: PASSWORD_MIN, cancelable: true,
      validate: v => {
        if (isPin && weakPin(v)) return 'PIN troppo facile da indovinare, scegline un altro';
        if (!isPin && v.length < PASSWORD_MIN) return `Almeno ${PASSWORD_MIN} caratteri`;
        if (!isPin && /^\d+$/.test(v) && v.length < 10) return 'Usa anche lettere: solo cifre è debole';
        return null;
      },
    });
    if (!first) return null;
    const second = await promptSecret({
      title: isPin ? 'Ripeti il PIN' : 'Ripeti la password',
      subtitle: 'Per sicurezza, inseriscilo di nuovo',
      kind, pinLength: PIN_LENGTH, minLength: 1, cancelable: true,
      validate: v => (v === first ? null : isPin ? 'I PIN non coincidono' : 'Le password non coincidono'),
    });
    return second ? first : null;
  }

  private read(): SecurityState {
    return { mode: secureStore.mode, kind: secureStore.secretKind, lock: secureStore.lockSettings, hideAmounts: readHideAmounts() };
  }

  private refresh(): void { this.state$.next(this.read()); }
}
