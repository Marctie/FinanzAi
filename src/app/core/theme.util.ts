import type { ThemeMode } from '../models/user-preferences.model';

export const THEME_KEY = 'finanzai_theme';

/** Colori di sfondo della barra in alto (Safari/PWA) per tema: uguali a --ion-toolbar-background. */
const BAR_COLOR = { light: '#f4f6fa', dark: '#0b111b' };

const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
let current: ThemeMode = 'system';
let listening = false;

export function savedTheme(): ThemeMode {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'system';
  } catch { return 'system'; }
}

export function isDarkActive(): boolean {
  return document.documentElement.classList.contains('ion-palette-dark');
}

/**
 * Applica il tema alla radice del documento (`html.ion-palette-dark`, che è anche il selettore della palette scura di
 * Ionic e delle nostre variabili). Con "Sistema" segue i cambi di iOS/Android in tempo reale.
 */
export function applyThemeClass(mode: ThemeMode = savedTheme()): void {
  current = mode;
  const dark = mode === 'dark' || (mode === 'system' && !!media?.matches);
  const root = document.documentElement;
  root.classList.toggle('ion-palette-dark', dark);
  root.style.colorScheme = dark ? 'dark' : 'light';

  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.appendChild(meta); }
  meta.content = dark ? BAR_COLOR.dark : BAR_COLOR.light;

  if (!listening && media) {
    listening = true;
    media.addEventListener?.('change', () => { if (current === 'system') applyThemeClass('system'); });
  }
}
