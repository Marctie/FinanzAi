import { SecretKind, SecureStore } from './secure-store';

/**
 * Schermata di sblocco e richiesta del PIN/password, in DOM semplice (niente Angular/Ionic):
 * all'avvio deve comparire PRIMA che l'app venga caricata, così nessun dato viene decifrato senza PIN.
 * Gli stili sono in global.scss (classi `fz-lock*`).
 */

export interface SecretPromptOptions {
  title: string;
  subtitle?: string;
  kind: SecretKind;
  /** Lunghezza del PIN (si conferma da solo all'ultima cifra). */
  pinLength?: number;
  /** Minimo di caratteri per la password. */
  minLength?: number;
  cancelable?: boolean;
  /** Controllo del valore inserito: restituisce un messaggio di errore oppure null se va bene. */
  validate?: (value: string) => Promise<string | null> | string | null;
  /** Link facoltativo sotto la tastiera (es. "Hai dimenticato il PIN?"). */
  footerLink?: { label: string; onClick: (ctl: PromptController) => void };
  /** Chiamata appena la schermata è visibile. */
  onOpen?: (ctl: PromptController) => void;
}

export interface PromptController {
  setError(msg: string): void;
  setMessage(title: string, subtitle?: string): void;
  close(value: string | null): void;
  root: HTMLElement;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

const LOGO_SVG = `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="currentColor" opacity=".12"/>
<path d="M20 46V18h20M20 31h14" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
<path d="M33 45l6-7 5 4 7-10" stroke="#2ecc71" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`;

const LOCK_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
<rect x="4.5" y="10" width="15" height="11" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="15.5" r="1.6" fill="currentColor"/></svg>`;

const DEL_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7 6-7z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
<path d="M12 9.5l5 5m0-5l-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;

/** Mostra la richiesta di PIN/password. Restituisce il valore (già validato) oppure null se annullata. */
export function promptSecret(o: SecretPromptOptions): Promise<string | null> {
  return new Promise(resolve => {
    const root = el('div', 'fz-lock');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    const panel = el('div', 'fz-lock-panel');
    root.appendChild(panel);

    const logo = el('div', 'fz-lock-logo');
    logo.innerHTML = LOGO_SVG;
    const badge = el('div', 'fz-lock-badge');
    badge.innerHTML = LOCK_ICON;
    logo.appendChild(badge);
    const title = el('h1', 'fz-lock-title', o.title);
    const subtitle = el('p', 'fz-lock-subtitle', o.subtitle ?? '');
    const error = el('p', 'fz-lock-error');
    error.setAttribute('role', 'alert');
    error.setAttribute('aria-live', 'assertive');
    panel.append(logo, title, subtitle);

    let busy = false;
    let value = '';
    const pinLength = o.pinLength ?? 6;

    const ctl: PromptController = {
      root,
      setError(msg) {
        error.textContent = msg;
        panel.classList.remove('fz-shake');
        void panel.offsetWidth;                 // riavvia l'animazione
        if (msg) panel.classList.add('fz-shake');
      },
      setMessage(t, s) { title.textContent = t; subtitle.textContent = s ?? ''; },
      close(v) {
        document.removeEventListener('keydown', onKey, true);
        root.classList.add('fz-lock-out');
        setTimeout(() => root.remove(), 220);
        resolve(v);
      },
    };

    const submit = async (v: string) => {
      if (busy) return;
      busy = true;
      root.classList.add('fz-busy');
      try {
        const msg = o.validate ? await o.validate(v) : null;
        if (msg) { ctl.setError(msg); reset(); return; }
        ctl.close(v);
      } finally {
        busy = false;
        root.classList.remove('fz-busy');
      }
    };

    // ── PIN: puntini + tastierino ──────────────────────────────────────────────
    let dots: HTMLElement[] = [];
    let pwd: HTMLInputElement | null = null;
    const reset = () => {
      value = '';
      dots.forEach(d => d.classList.remove('on'));
      if (pwd) { pwd.value = ''; pwd.focus(); }
    };

    const press = (k: string) => {
      if (busy) return;
      if (k === 'del') { value = value.slice(0, -1); }
      else if (value.length < pinLength) { value += k; error.textContent = ''; }
      dots.forEach((d, i) => d.classList.toggle('on', i < value.length));
      if (value.length === pinLength) submit(value);
    };

    if (o.kind === 'pin') {
      const row = el('div', 'fz-lock-dots');
      row.setAttribute('aria-label', 'Cifre inserite');
      dots = Array.from({ length: pinLength }, () => row.appendChild(el('span', 'fz-dot')));
      panel.append(row, error);
      const pad = el('div', 'fz-lock-pad');
      for (const k of KEYS) {
        if (!k) { pad.appendChild(el('span')); continue; }
        const b = el('button', 'fz-key' + (k === 'del' ? ' fz-key-del' : ''));
        b.type = 'button';
        if (k === 'del') { b.innerHTML = DEL_ICON; b.setAttribute('aria-label', 'Cancella'); }
        else b.textContent = k;
        b.addEventListener('click', () => press(k));
        pad.appendChild(b);
      }
      panel.appendChild(pad);
    } else {
      const form = el('form', 'fz-lock-form');
      pwd = el('input', 'fz-lock-input');
      pwd.type = 'password';
      pwd.autocomplete = 'current-password';
      pwd.placeholder = 'Password';
      pwd.setAttribute('aria-label', 'Password');
      pwd.enterKeyHint = 'done';
      const ok = el('button', 'fz-lock-submit', 'Conferma');
      ok.type = 'submit';
      form.append(pwd, ok);
      form.addEventListener('submit', ev => {
        ev.preventDefault();
        const v = pwd!.value;
        if (v.length < (o.minLength ?? 1)) { ctl.setError(`Almeno ${o.minLength} caratteri`); return; }
        submit(v);
      });
      panel.append(form, error);
      setTimeout(() => pwd?.focus(), 250);
    }

    const actions = el('div', 'fz-lock-actions');
    if (o.footerLink) {
      const l = el('button', 'fz-lock-link', o.footerLink.label);
      l.type = 'button';
      l.addEventListener('click', () => o.footerLink!.onClick(ctl));
      actions.appendChild(l);
    }
    if (o.cancelable) {
      const c = el('button', 'fz-lock-link', 'Annulla');
      c.type = 'button';
      c.addEventListener('click', () => ctl.close(null));
      actions.appendChild(c);
    }
    panel.appendChild(actions);

    const onKey = (ev: KeyboardEvent) => {
      if (o.kind !== 'pin') { if (ev.key === 'Escape' && o.cancelable) ctl.close(null); return; }
      if (/^\d$/.test(ev.key)) { press(ev.key); ev.preventDefault(); }
      else if (ev.key === 'Backspace') { press('del'); ev.preventDefault(); }
      else if (ev.key === 'Escape' && o.cancelable) ctl.close(null);
    };
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(root);
    o.onOpen?.(ctl);
  });
}

/** Sblocco all'avvio: si risolve solo quando il PIN è giusto (o dopo aver cancellato tutto). */
export async function runUnlockScreen(store: SecureStore): Promise<void> {
  const kind = store.secretKind ?? 'pin';
  const noun = kind === 'pin' ? 'il PIN' : 'la password';
  let countdown: ReturnType<typeof setInterval> | null = null;

  const waitMessage = (ctl: PromptController) => {
    if (countdown) clearInterval(countdown);
    const tick = () => {
      const s = store.retryInSeconds;
      if (s <= 0) { ctl.setMessage('FinanzAI è bloccata', `Inserisci ${noun} per continuare`); ctl.root.classList.remove('fz-wait'); if (countdown) clearInterval(countdown); return; }
      ctl.root.classList.add('fz-wait');
      ctl.setMessage('Troppi tentativi', `Riprova tra ${s >= 60 ? Math.ceil(s / 60) + ' min' : s + ' s'}`);
    };
    tick();
    countdown = setInterval(tick, 1000);
  };

  let ctlRef: PromptController | null = null;
  await promptSecret({
    title: 'FinanzAI è bloccata',
    subtitle: `Inserisci ${noun} per continuare`,
    kind,
    pinLength: store.pinLength,
    onOpen: ctl => { ctlRef = ctl; if (store.retryInSeconds > 0) waitMessage(ctl); },
    validate: async v => {
      try {
        await store.unlock(v);
        return null;
      } catch (e) {
        const code = (e as Error).message;
        if (code === 'ATTENDI' || store.retryInSeconds > 0) {
          if (ctlRef) waitMessage(ctlRef);
          return code === 'ATTENDI' ? 'Attendi prima di riprovare' : (kind === 'pin' ? 'PIN errato' : 'Password errata');
        }
        if (code === 'PIN_ERRATO') {
          const left = 5 - store.failedAttempts;
          const what = kind === 'pin' ? 'PIN errato' : 'Password errata';
          return left > 0 && left < 5 ? `${what} · ${left === 1 ? 'ultimo tentativo' : `ancora ${left} tentativi`} prima dell'attesa` : what;
        }
        return 'Errore durante lo sblocco, riprova';
      }
    },
    footerLink: { label: `Hai dimenticato ${noun}?`, onClick: () => forgotFlow(store, noun) },
  });
  if (countdown) clearInterval(countdown);
}

/** PIN dimenticato: i dati cifrati non si possono recuperare, si può solo ripartire da zero (o da un backup). */
async function forgotFlow(store: SecureStore, noun: string): Promise<void> {
  const box = el('div', 'fz-lock fz-lock-sheet');
  const panel = el('div', 'fz-lock-panel');
  box.appendChild(panel);
  panel.append(
    el('h1', 'fz-lock-title', `Hai dimenticato ${noun}?`),
    el('p', 'fz-lock-subtitle',
      `Per proteggerti, i tuoi dati sono cifrati con ${noun}: nessuno, nemmeno lo sviluppatore, può recuperarli senza. ` +
      'Puoi solo cancellare tutto da questo dispositivo e ricominciare; poi potrai ripristinare un backup ' +
      '(file cifrato o backup sul cloud) con la sua password.'),
  );
  const confirmInput = el('input', 'fz-lock-input');
  confirmInput.placeholder = 'Scrivi CANCELLA per confermare';
  confirmInput.autocapitalize = 'characters';
  const wipe = el('button', 'fz-lock-submit fz-danger', 'Cancella tutto e ricomincia');
  wipe.type = 'button';
  const back = el('button', 'fz-lock-link', 'Torna indietro');
  back.type = 'button';
  panel.append(confirmInput, wipe, back);
  back.addEventListener('click', () => box.remove());
  wipe.addEventListener('click', async () => {
    if (confirmInput.value.trim().toUpperCase() !== 'CANCELLA') { confirmInput.focus(); return; }
    await store.wipe();
    location.reload();
  });
  document.body.appendChild(box);
}
