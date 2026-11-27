// Colori e formati comuni dei grafici (Chart.js), coerenti con il tema chiaro/scuro.
import { Chart, registerables } from 'chart.js';
import { isDarkActive } from './theme.util';

Chart.register(...registerables);

export interface ChartColors {
  grid: string; label: string; income: string; expense: string; primary: string; primarySoft: string;
  muted: string; surface: string; font: string;
}

export function chartColors(): ChartColors {
  const dark = isDarkActive();
  return {
    grid:        dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)',
    label:       dark ? '#8ea3bb' : '#637085',
    income:      dark ? '#34c77b' : '#1f9d57',
    expense:     dark ? '#ff6b5e' : '#d1453b',
    primary:     dark ? '#4a9be0' : '#1b6ca8',
    primarySoft: dark ? 'rgba(74,155,224,0.18)' : 'rgba(27,108,168,0.12)',
    muted:       dark ? 'rgba(142,163,187,0.55)' : 'rgba(99,112,133,0.45)',
    surface:     dark ? '#141d2b' : '#ffffff',
    font:        'Work Sans',
  };
}

const EUR = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const EUR2 = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });

/** Etichetta compatta dell'asse: 80 €, 1,2k €, 15k €. */
export function axisEuro(v: number | string): string {
  const n = Number(v);
  if (Math.abs(n) >= 10_000) return `${Math.round(n / 1000)}k €`;
  if (Math.abs(n) >= 1000) return `${(n / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 })}k €`;
  return EUR.format(n);
}

export const euro = (v: number) => EUR2.format(v);

/** Opzioni di base per i grafici a barre/linee. */
export function baseScales(c: ChartColors, stacked = false): any {
  return {
    x: { stacked, grid: { display: false }, ticks: { color: c.label, font: { family: c.font, size: 11 }, maxRotation: 0, autoSkipPadding: 8 } },
    y: { stacked, beginAtZero: true, grid: { color: c.grid }, border: { display: false },
      ticks: { color: c.label, font: { family: c.font, size: 10 }, maxTicksLimit: 5, callback: (v: number | string) => axisEuro(v) } },
  };
}

export { Chart };
