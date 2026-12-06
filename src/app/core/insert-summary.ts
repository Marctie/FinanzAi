// Testo del riepilogo di un inserimento (inserimento massivo, movimenti arrivati da un altro dispositivo, ricorrenze
// registrate in automatico): usato per la notifica di sistema e per l'avviso dentro l'app. Funzione pura.
import type { Transaction } from '../models/transaction.model';

export interface InsertSummary { title: string; body: string; }

const eur = (v: number) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(v);
const money = (v: number, c: string) => { try { return new Intl.NumberFormat('it-IT', { style: 'currency', currency: c }).format(v); } catch { return `${v.toFixed(2)} ${c}`; } };
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Esempio:
 *   titolo: "Inseriti 52 movimenti · uscite 812,40 €"
 *   testo:  "52 spese (680,15 £). Per giorno: lun 1 dic 81,90 € · mar 2 dic 63,32 € …
 *            Per categoria: Ristorante 340,10 € · Trasporti 120,00 € …"
 */
export function insertSummary(txs: Transaction[], what: string, categoryName: (id: string) => string, maxLines = 8): InsertSummary {
  const exp = txs.filter(t => t.type === 'expense');
  const inc = txs.filter(t => t.type === 'income');
  const totExp = r2(exp.reduce((s, t) => s + t.amount, 0));
  const totInc = r2(inc.reduce((s, t) => s + t.amount, 0));
  const n = txs.length;
  const title = `${what} ${n} moviment${n === 1 ? 'o' : 'i'}` + (totExp ? ` · uscite ${eur(totExp)}` : '') + (totInc ? ` · entrate ${eur(totInc)}` : '');

  const parts: string[] = [];
  const foreign = new Map<string, number>();
  for (const t of exp) if (t.original) foreign.set(t.original.currency, r2((foreign.get(t.original.currency) ?? 0) + t.original.amount));
  if (foreign.size) parts.push('In valuta: ' + [...foreign.entries()].map(([c, v]) => money(v, c)).join(', ') + '.');

  if (n <= 3) {
    parts.push(txs.map(t => `${t.title} ${t.type === 'income' ? '+' : ''}${eur(t.amount)} (${categoryName(t.category)})`).join(' · '));
  } else {
    const byDay = new Map<string, number>();
    for (const t of exp) byDay.set(t.date.slice(0, 10), r2((byDay.get(t.date.slice(0, 10)) ?? 0) + t.amount));
    const days = [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    if (days.length > 1) {
      const label = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
      parts.push('Per giorno: ' + days.slice(0, maxLines).map(([d, v]) => `${label(d)} ${eur(v)}`).join(' · ') + (days.length > maxLines ? ' …' : '') + '.');
    }
    const byCat = new Map<string, number>();
    for (const t of exp) byCat.set(t.category, r2((byCat.get(t.category) ?? 0) + t.amount));
    const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
    if (cats.length) parts.push('Per categoria: ' + cats.slice(0, maxLines).map(([c, v]) => `${categoryName(c)} ${eur(v)}`).join(' · ') + (cats.length > maxLines ? ' …' : '') + '.');
  }
  return { title, body: parts.join('\n') };
}
