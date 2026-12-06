// Inserimento massivo di movimenti da testo incollato o da file (CSV / testo separato / JSON).
// Funzioni pure (tests/bulk-import.test.mts): lettura righe, date e importi all'italiana, categorie, doppioni.
//
// Formato consigliato (una riga per movimento, separatore ";" — vanno bene anche tabulazione, "|" o ","):
//   data;importo;titolo;categoria;note;metodo
//   06/12/2026;45,20;Esselunga;Spesa;spesa settimanale;carta
// - la prima riga può essere un'intestazione (riconosciuta dai nomi delle colonne, in qualsiasi ordine);
// - importo: "45,20", "1.234,56", "45.20", "€ 12", "-12,50"; senza colonna "tipo" è un'USCITA, con "+12" o tipo
//   "entrata" è un'entrata;
// - categoria: nome o id (maiuscole e accenti non contano); se manca o non esiste si usa quella suggerita da titolo e note;
// - valuta (facoltativa): colonna "valuta" (GBP, sterline, £…) o simbolo nell'importo ("£12,50", "12 GBP"); le spese
//   in altra valuta si convertono in euro con il cambio BCE del loro giorno, oppure con la colonna "cambio" (€ per 1 unità).
// Senza import di valori (come gli altri moduli di core/): il suggerimento della categoria arriva nelle opzioni.
import type { MatchCategory } from './category-match';
import type { PaymentMethod, Transaction, TransactionType } from '../models/transaction.model';

const BASE_CURRENCY = 'EUR';
/** Stesse sigle di core/currency.ts (valute con cambio BCE). */
const CURRENCY_CODES = ['EUR', 'GBP', 'USD', 'CHF', 'JPY', 'CAD', 'AUD', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'TRY', 'CNY', 'THB'];

/** Minuscole, senza accenti né punteggiatura (come normalize di core/category-match.ts). */
function normalize(s: string | undefined | null): string {
  return (s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' e ').replace(/[^a-z0-9/+]+/g, ' ').trim();
}

export interface ParsedRow {
  line: number;
  date: string;
  /** Importo nella valuta della spesa (positivo). */
  amount: number;
  /** Valuta della spesa (EUR o altra). */
  currency: string;
  /** Cambio scritto nel file: euro per 1 unità di valuta (es. 1,19 per la sterlina). */
  eurPerUnit?: number;
  type: TransactionType;
  title: string;
  notes: string;
  /** Categoria scelta (id). */
  category: string;
  /** Testo della categoria scritto nel file, se c'era. */
  categoryText: string;
  /** true = la categoria del file non esiste nell'app (si è usata quella suggerita). */
  categoryMissing: boolean;
  paymentMethod?: PaymentMethod;
  /** Già presente tra i movimenti (stessa data, importo e titolo). */
  duplicate: boolean;
  include: boolean;
}

export interface ParseResult {
  rows: ParsedRow[];
  errors: { line: number; text: string; reason: string }[];
}

type Col = 'date' | 'amount' | 'title' | 'category' | 'notes' | 'method' | 'type' | 'currency' | 'rate';

const HEADERS: Record<Col, string[]> = {
  date: ['data', 'date', 'giorno', 'quando'],
  amount: ['importo', 'amount', 'spesa', 'euro', 'eur', 'totale', 'prezzo', 'costo', 'valore'],
  title: ['titolo', 'title', 'descrizione', 'description', 'negozio', 'esercente', 'causale', 'nome', 'voce'],
  category: ['categoria', 'category', 'cat'],
  notes: ['note', 'nota', 'notes', 'commento', 'dettagli'],
  method: ['metodo', 'pagamento', 'metodo di pagamento', 'payment', 'carta'],
  type: ['tipo', 'type', 'entrata/uscita', 'segno'],
  currency: ['valuta', 'currency', 'divisa', 'moneta'],
  rate: ['cambio', 'rate', 'tasso', 'tasso di cambio'],
};

const CURRENCY_WORDS: Record<string, string> = {
  sterlina: 'GBP', sterline: 'GBP', pound: 'GBP', pounds: 'GBP', gbp: 'GBP', '£': 'GBP',
  dollaro: 'USD', dollari: 'USD', usd: 'USD', '$': 'USD', euro: 'EUR', eur: 'EUR', '€': 'EUR',
  franco: 'CHF', franchi: 'CHF', chf: 'CHF', yen: 'JPY', '¥': 'JPY',
};

/** Codice valuta da "GBP", "sterline", "£", "usd"… (null se non riconosciuta). */
export function parseCurrency(s: string | undefined): string | null {
  const raw = (s ?? '').trim();
  if (!raw) return null;
  const t = raw.toLowerCase();
  if (CURRENCY_WORDS[t]) return CURRENCY_WORDS[t];
  const code = raw.toUpperCase();
  return CURRENCY_CODES.includes(code) ? code : null;
}

/** Valuta indicata dentro l'importo ("£12,50", "12.50 GBP", "$3"). */
function currencyInAmount(s: string): string | null {
  if (s.includes('£')) return 'GBP';
  if (s.includes('$')) return 'USD';
  if (s.includes('¥')) return 'JPY';
  if (s.includes('€')) return 'EUR';
  const m = /([A-Za-z]{3})\s*$|^\s*([A-Za-z]{3})/.exec(s);
  return m ? parseCurrency(m[1] ?? m[2]) : null;
}
const DEFAULT_ORDER: Col[] = ['date', 'amount', 'title', 'category', 'notes', 'method'];

const pad = (n: number) => String(n).padStart(2, '0');
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Data in AAAA-MM-GG da 06/12/2026, 6-12-26, 06.12.2026, 2026-12-06 (null se non è una data valida). */
export function parseDate(s: string, today = new Date()): string | null {
  const t = s.trim();
  let y: number, m: number, d: number;
  let x = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t);
  if (x) { y = +x[1]; m = +x[2]; d = +x[3]; }
  else if ((x = /^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{2,4}))?$/.exec(t))) {
    d = +x[1]; m = +x[2];
    y = x[3] ? (x[3].length === 2 ? 2000 + +x[3] : +x[3]) : today.getFullYear();
  } else return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Importo da "45,20", "1.234,56", "1,234.56", "45.20", "€ 12", "-12,50 €" (null se non è un numero). */
export function parseAmount(s: string): number | null {
  let t = s.replace(/[€£$¥\s]|euro?|\b[a-z]{3}\b/gi, '').replace(/^\+/, '');
  if (!t || !/^-?[\d.,]+$/.test(t)) return null;
  const lastComma = t.lastIndexOf(','), lastDot = t.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    t = lastComma > lastDot ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  } else if (lastComma > -1) {
    // "1,234" con tre cifre dopo la virgola e nient'altro è ambiguo: in italiano è un decimale solo con 1–2 cifre
    t = /,\d{3}$/.test(t) && t.split(',').length === 2 && t.length > 5 ? t.replace(',', '') : t.replace(/\./g, '').replace(',', '.');
  } else if (lastDot > -1 && /\.\d{3}$/.test(t) && t.split('.').length > 2) {
    t = t.replace(/\./g, '');
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function parseMethod(s: string): PaymentMethod | undefined {
  const t = normalize(s);
  if (!t) return undefined;
  if (/contant|cash/.test(t)) return 'contanti';
  if (/credit/.test(t)) return 'carta-credito';
  if (/bonific|iban|sepa/.test(t)) return 'bonifico';
  if (/debit|bancomat|carta|card|pos|apple pay|google pay|satispay/.test(t)) return 'carta-debito';
  return 'altro';
}

function splitLine(line: string, sep: string): string[] {
  if (sep !== ',') return line.split(sep).map(c => c.trim().replace(/^"(.*)"$/, '$1'));
  // virgola: rispetta le virgolette ("Bar, caffè")
  const out: string[] = [];
  let cur = '', q = false;
  for (const ch of line) {
    if (ch === '"') { q = !q; continue; }
    if (ch === ',' && !q) { out.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function detectSeparator(lines: string[]): string {
  const sample = lines.slice(0, 10);
  for (const sep of ['\t', ';', '|']) if (sample.filter(l => l.includes(sep)).length >= Math.ceil(sample.length / 2)) return sep;
  return ',';
}

function headerMap(cells: string[]): Map<Col, number> | null {
  const map = new Map<Col, number>();
  cells.forEach((c, i) => {
    const n = normalize(c);
    for (const [col, names] of Object.entries(HEADERS) as [Col, string[]][]) {
      if (!map.has(col) && names.includes(n)) { map.set(col, i); break; }
    }
  });
  return map.has('amount') && (map.has('title') || map.has('date')) ? map : null;
}

export interface ParseOptions {
  categories: MatchCategory[];
  /** Categoria suggerita da titolo e note (core/category-match.ts con lo storico dell'utente). */
  suggest?: (title: string, notes: string, type: TransactionType) => string | null;
  existing: Pick<Transaction, 'date' | 'amount' | 'title' | 'type' | 'original'>[];
  /** Valuta delle righe che non la indicano (es. GBP per le spese di un viaggio a Londra). */
  defaultCurrency?: string;
  today?: Date;
}

const dupKey = (date: string, amount: number, currency: string, title: string, type: string) =>
  `${date}|${r2(amount).toFixed(2)}|${currency}|${normalize(title)}|${type}`;

function findCategory(text: string, type: TransactionType, cats: MatchCategory[]): string | null {
  const n = normalize(text);
  if (!n) return null;
  const ok = cats.filter(c => c.type === type || c.type === 'both');
  return (ok.find(c => normalize(c.id) === n) ?? ok.find(c => normalize(c.name) === n)
    ?? ok.find(c => n.length >= 4 && (normalize(c.name).startsWith(n) || n.startsWith(normalize(c.name)))))?.id ?? null;
}

function buildRow(line: number, raw: { date?: string; amount: string; title?: string; category?: string; notes?: string; method?: string; type?: string; currency?: string; rate?: string },
  o: ParseOptions, seen: Set<string>): ParsedRow | string {
  const amountN = parseAmount(raw.amount ?? '');
  if (amountN === null || amountN === 0) return 'importo mancante o non valido';
  const typeText = normalize(raw.type);
  const type: TransactionType = /entrat|income|accredit|\+/.test(typeText) || /^\+/.test((raw.amount ?? '').trim()) ? 'income' : 'expense';
  const date = raw.date?.trim() ? parseDate(raw.date, o.today) : parseDate(`${(o.today ?? new Date()).getDate()}/${(o.today ?? new Date()).getMonth() + 1}`, o.today);
  if (!date) return `data non valida: «${raw.date}»`;
  const amount = r2(Math.abs(amountN));
  if (raw.currency?.trim() && !parseCurrency(raw.currency)) return `valuta non riconosciuta: «${raw.currency}»`;
  const currency = parseCurrency(raw.currency) ?? currencyInAmount(raw.amount ?? '') ?? o.defaultCurrency ?? BASE_CURRENCY;
  const rateN = raw.rate?.trim() ? parseAmount(raw.rate) : null;
  const eurPerUnit = currency !== BASE_CURRENCY && rateN && rateN > 0 ? rateN : undefined;
  const title = (raw.title ?? '').trim().slice(0, 80) || (raw.category ?? '').trim() || (type === 'income' ? 'Entrata' : 'Spesa');
  const notes = (raw.notes ?? '').trim().slice(0, 300);
  const categoryText = (raw.category ?? '').trim();
  let category = findCategory(categoryText, type, o.categories);
  const categoryMissing = !!categoryText && !category;
  if (!category) {
    category = o.suggest?.(title, [notes, categoryText].filter(Boolean).join(' '), type) ?? (type === 'income' ? 'altro-entrata' : 'altro-uscita');
  }
  const key = dupKey(date, amount, currency, title, type);
  const duplicate = seen.has(key);
  seen.add(key);
  return { line, date, amount, currency, ...(eurPerUnit ? { eurPerUnit } : {}), type, title, notes, category, categoryText, categoryMissing,
    paymentMethod: parseMethod(raw.method ?? ''), duplicate, include: !duplicate };
}

/** Legge testo incollato o il contenuto di un file (CSV/TSV/testo con separatori, oppure JSON). */
export function parseBulk(text: string, o: ParseOptions): ParseResult {
  const rows: ParsedRow[] = [];
  const errors: ParseResult['errors'] = [];
  const seen = new Set(o.existing.map(t => t.original
    ? dupKey(t.date.slice(0, 10), t.original.amount, t.original.currency, t.title, t.type)
    : dupKey(t.date.slice(0, 10), t.amount, BASE_CURRENCY, t.title, t.type)));
  const trimmed = text.replace(/^﻿/, '').trim();
  if (!trimmed) return { rows, errors };

  // JSON: array di oggetti con campi in italiano o inglese
  if (/^[[{]/.test(trimmed)) {
    try {
      const data = JSON.parse(trimmed);
      const list: any[] = Array.isArray(data) ? data : Array.isArray(data?.movimenti) ? data.movimenti : Array.isArray(data?.transactions) ? data.transactions : [data];
      list.forEach((x, i) => {
        const get = (col: Col) => { for (const k of [col, ...HEADERS[col]]) if (x?.[k] !== undefined && x[k] !== null) return String(x[k]); return ''; };
        const r = buildRow(i + 1, { date: get('date'), amount: get('amount'), title: get('title'), category: get('category'), notes: get('notes'), method: get('method'), type: get('type'), currency: get('currency'), rate: get('rate') }, o, seen);
        typeof r === 'string' ? errors.push({ line: i + 1, text: JSON.stringify(x).slice(0, 80), reason: r }) : rows.push(r);
      });
      return { rows, errors };
    } catch { /* non è JSON: si prova come testo */ }
  }

  const lines = trimmed.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  const sep = detectSeparator(lines);
  let map: Map<Col, number> | null = headerMap(splitLine(lines[0], sep));
  const start = map ? 1 : 0;
  if (!map) {
    map = new Map(DEFAULT_ORDER.map((c, i) => [c, i]));
    // senza intestazione: se la prima colonna non è una data, l'ordine è titolo;importo;categoria;note;metodo
    const first = splitLine(lines[0], sep);
    if (!parseDate(first[0] ?? '', o.today) && parseAmount(first[1] ?? '') !== null) {
      map = new Map<Col, number>([['title', 0], ['amount', 1], ['category', 2], ['notes', 3], ['method', 4]]);
    }
  }
  for (let i = start; i < lines.length; i++) {
    const c = splitLine(lines[i], sep);
    const at = (col: Col) => { const idx = map!.get(col); return idx === undefined ? undefined : c[idx]; };
    const r = buildRow(i + 1, { date: at('date'), amount: at('amount') ?? '', title: at('title'), category: at('category'), notes: at('notes'), method: at('method'), type: at('type'), currency: at('currency'), rate: at('rate') }, o, seen);
    typeof r === 'string' ? errors.push({ line: i + 1, text: lines[i].slice(0, 80), reason: r }) : rows.push(r);
  }
  return { rows, errors };
}

/** Id stabile: reimportare lo stesso testo non crea doppioni. */
export function importId(r: Pick<ParsedRow, 'date' | 'amount' | 'currency' | 'title' | 'type' | 'line'>): string {
  const s = `${r.date}|${r.amount}|${r.currency}|${normalize(r.title)}|${r.type}|${r.line}`;
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `imp-${r.date}-${(h >>> 0).toString(36)}`;
}

/**
 * Movimento da salvare. Per le righe in altra valuta serve il cambio (`fx.rate` = unità di valuta per 1 €, convenzione
 * BCE, con la sua data e se è stato scritto a mano): l'importo in euro è arrotondato ai centesimi.
 */
export function toTransaction(r: ParsedRow, fx?: { rate: number; date: string; manual?: boolean }): Transaction {
  const foreign = r.currency !== BASE_CURRENCY;
  if (foreign && !(fx && fx.rate > 0)) throw new Error(`Manca il cambio ${r.currency} del ${r.date}`);
  const eur = foreign ? Math.round((r.amount / fx!.rate) * 100) / 100 : r.amount;
  return {
    id: importId(r), type: r.type, amount: eur, currency: 'EUR',
    ...(foreign ? { original: { amount: r.amount, currency: r.currency, rate: fx!.rate, rateDate: fx!.date, ...(fx!.manual ? { manual: true } : {}) } } : {}),
    category: r.category, date: r.date,
    title: r.title, notes: r.notes, ...(r.paymentMethod ? { paymentMethod: r.paymentMethod } : {}),
    isRecurring: false, recurringId: null, profileId: 'default',
  };
}

export const BULK_EXAMPLE = `data;importo;titolo;categoria;note;metodo
06/12/2026;45,20;Esselunga;Spesa;spesa settimanale;carta
05/12/2026;3,50;Bar Centrale;Ristorante;colazione;contanti
04/12/2026;1.250,00;Affitto;Casa;dicembre;bonifico`;

/** Esempio con spese in sterline (viaggio): la valuta può stare in una colonna o accanto all'importo. */
export const BULK_EXAMPLE_FX = `data;importo;valuta;titolo;categoria;note
30/11/2026;12,50;GBP;Pret A Manger;Ristorante;pranzo
30/11/2026;£8,90;;Tube;Trasporti;Oyster
01/12/2026;35;GBP;Primark;Shopping;`;
