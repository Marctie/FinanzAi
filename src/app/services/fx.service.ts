import { Injectable } from '@angular/core';
import { secureStore } from '../core/secure-store';
import { BASE_CURRENCY } from '../core/currency';

/**
 * Cambi ufficiali BCE (servizio pubblico gratuito api.frankfurter.dev, senza chiave e senza account).
 * Alla richiesta viene inviata SOLO la sigla della valuta e la data: nessun importo né altro dato dell'utente.
 * I cambi scaricati restano salvati sul dispositivo (cifrati), così in viaggio funzionano anche senza rete.
 */

const API = 'https://api.frankfurter.dev/v1';
const CACHE_KEY = 'finanzai_fx_rates';
const LATEST_MAX_AGE_MS = 6 * 60 * 60 * 1000;

interface RatesCache {
  /** Ultima tabella completa (base EUR). */
  latest?: { date: string; fetchedAt: number; rates: Record<string, number> };
  /** Cambi per data della spesa: { '2026-11-20': { GBP: 0.83735 } }. */
  byDate: Record<string, Record<string, number>>;
}

export interface FxRate {
  /** Unità di valuta per 1 € (convenzione BCE). */
  rate: number;
  /** Data del cambio (la BCE non pubblica nei fine settimana: è l'ultimo giorno lavorativo disponibile). */
  date: string;
  /** 'bce' = appena scaricato, 'cache' = salvato sul telefono (offline). */
  source: 'bce' | 'cache';
}

@Injectable({ providedIn: 'root' })
export class FxService {
  /** Aggiorna la tabella dei cambi se è vecchia (chiamato quando si apre il modulo di una spesa). */
  async refreshLatest(): Promise<void> {
    const c = this.load();
    if (c.latest && Date.now() - c.latest.fetchedAt < LATEST_MAX_AGE_MS) return;
    const j = await this.fetchJson(`${API}/latest?base=${BASE_CURRENCY}`);
    if (!j?.rates) return;
    c.latest = { date: j.date, fetchedAt: Date.now(), rates: j.rates };
    this.save(c);
  }

  /**
   * Cambio per una valuta in una data (AAAA-MM-GG). Online: quello BCE di quel giorno; offline: il più vicino salvato.
   * null = nessun cambio disponibile (offline e mai scaricato): l'utente può inserirlo a mano.
   */
  async rateFor(currency: string, date: string): Promise<FxRate | null> {
    if (currency === BASE_CURRENCY) return { rate: 1, date, source: 'bce' };
    const c = this.load();
    const today = new Date().toISOString().slice(0, 10);

    const cached = c.byDate[date]?.[currency];
    if (cached) return { rate: cached, date, source: 'cache' };

    const path = date >= today ? 'latest' : date;
    const j = await this.fetchJson(`${API}/${path}?base=${BASE_CURRENCY}&symbols=${encodeURIComponent(currency)}`);
    const r = Number(j?.rates?.[currency]);
    if (r > 0) {
      // Si salva sotto la data della spesa (anche se la BCE ha risposto con l'ultimo giorno lavorativo).
      (c.byDate[date] ??= {})[currency] = r;
      this.prune(c);
      this.save(c);
      return { rate: r, date: j.date ?? date, source: 'bce' };
    }

    // Offline: tabella più recente, oppure il cambio salvato con la data più vicina.
    if (c.latest?.rates[currency]) return { rate: c.latest.rates[currency], date: c.latest.date, source: 'cache' };
    const near = Object.keys(c.byDate).filter(d => c.byDate[d][currency])
      .sort((a, b) => Math.abs(Date.parse(a) - Date.parse(date)) - Math.abs(Date.parse(b) - Date.parse(date)))[0];
    return near ? { rate: c.byDate[near][currency], date: near, source: 'cache' } : null;
  }

  private async fetchJson(url: string): Promise<any | null> {
    if (!navigator.onLine) return null;
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 6000);
    try {
      const res = await fetch(url, { signal: ctl.signal, referrerPolicy: 'no-referrer', credentials: 'omit', cache: 'no-store' });
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    } finally {
      clearTimeout(t);
    }
  }

  private load(): RatesCache {
    try {
      const c = JSON.parse(secureStore.getItem(CACHE_KEY) ?? '') as Partial<RatesCache>;
      return { latest: c.latest, byDate: c.byDate ?? {} };
    } catch {
      return { byDate: {} };
    }
  }

  private save(c: RatesCache): void {
    try { secureStore.setItem(CACHE_KEY, JSON.stringify(c)); } catch { /* spazio pieno: si riscarica */ }
  }

  /** Tiene al massimo 400 date (oltre un anno di spese all'estero). */
  private prune(c: RatesCache): void {
    const dates = Object.keys(c.byDate).sort();
    for (const d of dates.slice(0, Math.max(0, dates.length - 400))) delete c.byDate[d];
  }
}
