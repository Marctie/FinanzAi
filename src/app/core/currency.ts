/**
 * Valute per le spese in viaggio. Gli importi dell'app restano SEMPRE in euro (totali, budget, grafici); per una spesa
 * in un'altra valuta si salvano anche importo originale e cambio usato (Transaction.original).
 *
 * Convenzione del cambio come la BCE: `rate` = quante unità della valuta valgono 1 €  (es. GBP 0,835 → 1 € = 0,835 £).
 */

export interface CurrencyInfo { code: string; name: string; symbol: string; flag: string }

export const BASE_CURRENCY = 'EUR';

/** Valute con cambio ufficiale BCE (le più usate in viaggio per prime). */
export const CURRENCIES: CurrencyInfo[] = [
  { code: 'EUR', name: 'Euro',               symbol: '€',   flag: '🇪🇺' },
  { code: 'GBP', name: 'Sterlina britannica', symbol: '£',   flag: '🇬🇧' },
  { code: 'USD', name: 'Dollaro USA',         symbol: '$',   flag: '🇺🇸' },
  { code: 'CHF', name: 'Franco svizzero',     symbol: 'CHF', flag: '🇨🇭' },
  { code: 'JPY', name: 'Yen giapponese',      symbol: '¥',   flag: '🇯🇵' },
  { code: 'CAD', name: 'Dollaro canadese',    symbol: 'C$',  flag: '🇨🇦' },
  { code: 'AUD', name: 'Dollaro australiano', symbol: 'A$',  flag: '🇦🇺' },
  { code: 'SEK', name: 'Corona svedese',      symbol: 'kr',  flag: '🇸🇪' },
  { code: 'NOK', name: 'Corona norvegese',    symbol: 'kr',  flag: '🇳🇴' },
  { code: 'DKK', name: 'Corona danese',       symbol: 'kr',  flag: '🇩🇰' },
  { code: 'PLN', name: 'Złoty polacco',       symbol: 'zł',  flag: '🇵🇱' },
  { code: 'CZK', name: 'Corona ceca',         symbol: 'Kč',  flag: '🇨🇿' },
  { code: 'HUF', name: 'Fiorino ungherese',   symbol: 'Ft',  flag: '🇭🇺' },
  { code: 'TRY', name: 'Lira turca',          symbol: '₺',   flag: '🇹🇷' },
  { code: 'CNY', name: 'Yuan cinese',         symbol: '¥',   flag: '🇨🇳' },
  { code: 'THB', name: 'Baht thailandese',    symbol: '฿',   flag: '🇹🇭' },
];

export function currencyInfo(code: string | undefined | null): CurrencyInfo {
  return CURRENCIES.find(c => c.code === code) ?? { code: code ?? BASE_CURRENCY, name: code ?? '', symbol: code ?? '', flag: '🏳️' };
}

/** Importo in euro, arrotondato ai centesimi. */
export function toEur(amount: number, rate: number): number {
  if (!(rate > 0) || !Number.isFinite(amount)) return NaN;
  return Math.round((amount / rate) * 100) / 100;
}

/** Quanti euro vale 1 unità della valuta (per mostrarlo: "1 £ = 1,1975 €"). */
export function eurPerUnit(rate: number): number {
  return 1 / rate;
}

/** Dal valore scritto dall'utente ("1 £ = X €") al cambio nella convenzione BCE. */
export function rateFromEurPerUnit(eur: number): number {
  return eur > 0 ? 1 / eur : NaN;
}

export function formatMoney(amount: number, code: string): string {
  try {
    return new Intl.NumberFormat('it-IT', { style: 'currency', currency: code, minimumFractionDigits: code === 'JPY' || code === 'HUF' ? 0 : 2 }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${code}`;
  }
}
