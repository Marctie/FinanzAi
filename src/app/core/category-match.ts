// Suggerimento della categoria di un movimento da titolo e note. Funzioni pure (tests/category-match.test.mts).
//
// Tre fonti, sommate in un punteggio:
// 1. lo STORICO dell'utente: se "Esselunga" è sempre stata "Spesa", la prossima lo sarà (vale più di tutto);
// 2. le PAROLE CHIAVE delle categorie (modificabili dall'utente) e il nome della categoria, cercate come parole
//    intere (così "bar" non scatta su "barbiere" e "tim" non scatta su "ultimo"), anche al plurale/singolare;
// 3. le parole delle note, con peso minore del titolo.

export interface MatchCategory {
  id: string;
  name: string;
  type: 'income' | 'expense' | 'both';
  keywords: string[];
  hidden?: boolean;
}

export interface MatchHistory {
  title: string;
  notes?: string;
  category: string;
  type: 'income' | 'expense';
}

export interface CategorySuggestion {
  id: string;
  score: number;
  /** Perché è stata suggerita (testo breve per l'interfaccia). */
  reason: string;
}

const STOP = new Set([
  'di', 'a', 'da', 'in', 'con', 'su', 'per', 'tra', 'fra', 'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una',
  'e', 'ed', 'o', 'del', 'dello', 'della', 'dei', 'degli', 'delle', 'al', 'allo', 'alla', 'ai', 'agli', 'alle',
  'dal', 'dalla', 'nel', 'nella', 'sul', 'sulla', 'mio', 'mia', 'miei', 'mie', 'che', 'non', 'ho', 'pagato',
  'pagamento', 'acquisto', 'euro', 'eur', 'the', 'and', 'of', 'to', 'srl', 'spa', 'snc', 'sas',
]);

/** Minuscole, senza accenti né punteggiatura, spazi singoli. */
export function normalize(s: string | undefined | null): string {
  return (s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' e ').replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Parole significative (niente numeri puri, parole di 1–2 lettere o di uso comune). */
export function tokens(s: string | undefined | null): string[] {
  return normalize(s).split(' ').filter(w => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w));
}

/** Chiave del "negozio": titolo normalizzato senza numeri finali (es. "Esselunga 123" → "esselunga"). */
export function merchantKey(title: string): string {
  return normalize(title).replace(/(\s\d+)+$/g, '').trim();
}

/** Radice approssimativa per plurali e varianti ("farmacie" ~ "farmacia", "ristoranti" ~ "ristorante"). */
function stem(w: string): string {
  return w.length > 4 ? w.replace(/(i|e|a|o)$/, '') : w;
}

/** La frase (una o più parole) compare come parole intere nel testo? 2 = esatta, 1 = per radice/prefisso, 0 = no. */
function phraseMatch(text: string, words: string[], phrase: string): 0 | 1 | 2 {
  const p = normalize(phrase);
  if (!p) return 0;
  if (` ${text} `.includes(` ${p} `)) return 2;
  if (p.includes(' ')) return 0;
  const ps = stem(p);
  for (const w of words) {
    if (stem(w) === ps && ps.length >= 4) return 1;
    // prefisso solo per parole chiave lunghe: "benzina" ~ "benzinaio", ma "gas" non scatta su "gasolio"
    if (p.length >= 5 && w.length > p.length && w.startsWith(p)) return 1;
  }
  return 0;
}

export interface HistoryIndex {
  byMerchant: Map<string, Map<string, number>>;
  byToken: Map<string, Map<string, number>>;
}

const bump = (m: Map<string, Map<string, number>>, key: string, cat: string) => {
  const inner = m.get(key) ?? new Map<string, number>();
  inner.set(cat, (inner.get(cat) ?? 0) + 1);
  m.set(key, inner);
};

/** Indice dello storico per un tipo di movimento (da costruire una volta e riusare mentre l'utente scrive). */
export function buildHistoryIndex(history: MatchHistory[], type: 'income' | 'expense', max = 3000): HistoryIndex {
  const byMerchant = new Map<string, Map<string, number>>();
  const byToken = new Map<string, Map<string, number>>();
  let n = 0;
  for (const h of history) {
    if (h.type !== type || !h.category) continue;
    if (++n > max) break;
    const key = merchantKey(h.title);
    if (key) bump(byMerchant, key, h.category);
    for (const w of new Set([...tokens(h.title), ...tokens(h.notes)])) bump(byToken, w, h.category);
  }
  return { byMerchant, byToken };
}

/**
 * Categorie suggerite per titolo e note, dalla più probabile. Restituisce al massimo `limit` voci con punteggio
 * utile; le categorie "Altro" non vengono mai proposte (sono il ripiego quando non c'è nulla).
 */
export function suggestCategories(
  input: { title: string; notes?: string },
  type: 'income' | 'expense',
  categories: MatchCategory[],
  index: HistoryIndex | null,
  limit = 3,
): CategorySuggestion[] {
  const titleN = normalize(input.title), notesN = normalize(input.notes);
  const titleW = tokens(input.title), notesW = tokens(input.notes);
  if (!titleW.length && !notesW.length && !titleN) return [];

  const usable = categories.filter(c => (c.type === type || c.type === 'both') && !c.hidden && !c.id.startsWith('altro-'));
  const allowed = new Set(usable.map(c => c.id));
  const score = new Map<string, number>();
  const reason = new Map<string, { w: number; text: string }>();
  const add = (id: string, pts: number, why: string) => {
    if (!allowed.has(id) || pts <= 0) return;
    score.set(id, (score.get(id) ?? 0) + pts);
    const r = reason.get(id);
    if (!r || pts > r.w) reason.set(id, { w: pts, text: why });
  };

  // 1. Storico: stesso negozio (peso forte), poi parole già viste in movimenti di una certa categoria.
  if (index) {
    const key = merchantKey(input.title);
    const seen = key ? index.byMerchant.get(key) : undefined;
    if (seen) {
      const total = [...seen.values()].reduce((s, v) => s + v, 0);
      for (const [cat, cnt] of seen) add(cat, 12 * (cnt / total) + Math.min(cnt, 5) * 0.4, `come le altre volte per «${input.title.trim()}»`);
    }
    const words: [string, number][] = [...titleW.map(w => [w, 1] as [string, number]), ...notesW.map(w => [w, 0.6] as [string, number])];
    for (const [w, weight] of words) {
      const cats = index.byToken.get(w);
      if (!cats) continue;
      const total = [...cats.values()].reduce((s, v) => s + v, 0);
      // una parola usata in tante categorie diverse dice poco
      const spread = 1 / Math.max(1, cats.size);
      for (const [cat, cnt] of cats) add(cat, weight * 4 * (cnt / total) * (0.5 + spread) * Math.min(1, 0.4 + total / 5), `hai già usato «${w}» in questa categoria`);
    }
  }

  // 2. Parole chiave e nome della categoria.
  for (const c of usable) {
    for (const kw of [...(c.keywords ?? []), c.name]) {
      const isName = kw === c.name;
      const t = phraseMatch(titleN, titleW, kw);
      if (t) add(c.id, (t === 2 ? 6 : 3.5) + (isName ? 0.5 : 0), `parola «${normalize(kw)}» nel titolo`);
      const n = phraseMatch(notesN, notesW, kw);
      if (n) add(c.id, n === 2 ? 4 : 2.5, `parola «${normalize(kw)}» nelle note`);
    }
  }

  return [...score.entries()]
    .filter(([, s]) => s >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id, s]) => ({ id, score: Math.round(s * 10) / 10, reason: reason.get(id)?.text ?? '' }));
}
