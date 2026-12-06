import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { ModalController } from '@ionic/angular';
import { Subscription } from 'rxjs';
import { StorageService } from '../../services/storage.service';
import { CategoryService } from '../../services/category.service';
import { Transaction } from '../../models/transaction.model';
import {
  AmountBand, BUCKET_COUNT, Bucket, FixedVariable, Granularity, SideStats, SpendingHabits,
  amountBands, buckets, byCategory, fixedVsVariable, pctChange, runningBalance, sideStats, spendingHabits, ymd,
} from '../../core/analytics';
import { Chart, ChartColors, baseScales, chartColors, euro } from '../../core/chart-theme';
import { CategoryDetailComponent } from '../../components/category-detail/category-detail.component';

interface CatLine { id: string; name: string; emoji: string; color: string; amount: number; pct: number; }
interface Prefs { g: Granularity; view: 'both' | 'expense' | 'income'; line: 'net' | 'running'; }

const PREFS_KEY = 'finanzai_trends_prefs';
const UNIT: Record<Granularity, [string, string]> = {
  day: ['giorno', 'giorni'], week: ['settimana', 'settimane'], month: ['mese', 'mesi'], year: ['anno', 'anni'],
};

/**
 * Andamento per giorno, settimana, mese e anno, con entrate e uscite separate: grafico, totali e medie, periodi
 * record, elenco dei periodi (toccando si vedono categorie e movimenti) e altre analisi sulla finestra scelta.
 */
@Component({
  selector: 'app-trends',
  templateUrl: './trends.page.html',
  standalone: false,
})
export class TrendsPage implements OnInit, OnDestroy {
  @ViewChild('chart') chartEl?: ElementRef<HTMLCanvasElement>;

  readonly grans: { id: Granularity; label: string }[] = [
    { id: 'day', label: 'Giorno' }, { id: 'week', label: 'Settimana' }, { id: 'month', label: 'Mese' }, { id: 'year', label: 'Anno' },
  ];
  prefs: Prefs = { g: 'month', view: 'both', line: 'net' };
  offset = 0;
  bs: Bucket[] = [];
  rows: Bucket[] = [];
  exp!: SideStats;
  inc!: SideStats;
  expDelta: number | null = null;
  incDelta: number | null = null;
  net = 0;
  savingsRate: number | null = null;
  rangeLabel = '';
  open: string | null = null;
  openCats: { expense: CatLine[]; income: CatLine[] } = { expense: [], income: [] };
  openTxs: Transaction[] = [];
  topExpenseCats: CatLine[] = [];
  topIncomeCats: CatLine[] = [];
  fv!: FixedVariable;
  bands: AmountBand[] = [];
  habits!: SpendingHabits;
  yearProjection: { spent: number; projected: number; income: number; projectedIncome: number } | null = null;
  hasData = false;
  firstDate = ymd(new Date());

  private all: Transaction[] = [];
  private chart?: Chart;
  private subs: Subscription[] = [];
  private timer?: ReturnType<typeof setTimeout>;

  constructor(
    private storage: StorageService,
    private categories: CategoryService,
    private modalCtrl: ModalController,
    private router: Router,
  ) {}

  ngOnInit(): void {
    try { Object.assign(this.prefs, JSON.parse(localStorage.getItem(PREFS_KEY) || '{}')); } catch { /* facoltative */ }
    if (!this.grans.some(g => g.id === this.prefs.g)) this.prefs.g = 'month';
    this.subs.push(this.storage.transactions.subscribe(t => { this.all = t; this.refresh(); }));
    this.subs.push(this.categories.categories.subscribe(() => this.all.length && this.refresh()));
  }

  ionViewDidEnter(): void { this.draw(); }
  ngOnDestroy(): void { this.subs.forEach(s => s.unsubscribe()); this.chart?.destroy(); clearTimeout(this.timer); }

  unit(plural = false): string { return UNIT[this.prefs.g][plural ? 1 : 0]; }
  get canGoBack(): boolean { return !!this.bs.length && this.bs[0].start > this.firstDate; }

  setG(g: Granularity): void { this.prefs.g = g; this.offset = 0; this.open = null; this.save(); this.refresh(); }
  setView(v: Prefs['view']): void { this.prefs.view = v; this.save(); this.draw(); }
  setLine(l: Prefs['line']): void { this.prefs.line = l; this.save(); this.draw(); }
  shift(step: number): void {
    if (step > 0 && this.offset >= 0) return;
    if (step < 0 && !this.canGoBack) return;
    this.offset += step; this.open = null; this.refresh();
  }

  toggleRow(b: Bucket): void {
    if (this.open === b.start) { this.open = null; return; }
    this.open = b.start;
    const txs = this.all.filter(t => t.date.slice(0, 10) >= b.start && t.date.slice(0, 10) <= b.end);
    this.openCats = { expense: this.catLines(txs, 'expense').slice(0, 5), income: this.catLines(txs, 'income').slice(0, 3) };
    this.openTxs = [...txs].sort((a, b2) => b2.amount - a.amount).slice(0, 12);
  }

  openTx(t: Transaction): void { this.router.navigate(['/tabs/add-transaction'], { queryParams: { id: t.id } }); }

  async openCategory(id: string): Promise<void> {
    const m = await this.modalCtrl.create({ component: CategoryDetailComponent, componentProps: { categoryId: id }, breakpoints: [0, 0.92, 1], initialBreakpoint: 0.92 });
    await m.present();
  }

  catEmoji(id: string): string { return this.categories.getCategoryById(id)?.emoji ?? '💸'; }
  dayLabel(d: string): string { return new Date(d + 'T00:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }); }
  barPct(v: number): number {
    const max = Math.max(1, ...this.rows.map(r => Math.max(r.income, r.expense)));
    return Math.round((v / max) * 100);
  }

  private catLines(txs: Transaction[], type: 'income' | 'expense'): CatLine[] {
    return byCategory(txs, type).map(s => {
      const c = this.categories.getCategoryById(s.id);
      return { id: s.id, name: c?.name ?? s.id, emoji: c?.emoji ?? '💸', color: c?.color ?? '#9aa5b1', amount: s.amount, pct: s.pct };
    });
  }

  private refresh(): void {
    this.firstDate = this.all.reduce((m, t) => t.date.slice(0, 10) < m ? t.date.slice(0, 10) : m, ymd(new Date()));
    const g = this.prefs.g;
    let count = BUCKET_COUNT[g];
    if (g === 'year') {
      // tutti gli anni con dati (almeno 3)
      count = Math.max(3, new Date().getFullYear() - +this.firstDate.slice(0, 4) + 1);
    }
    this.bs = buckets(this.all, g, count, this.offset);
    this.rows = [...this.bs].filter(b => !b.future).reverse();
    const start = this.bs[0]?.start ?? '', end = this.bs[this.bs.length - 1]?.end ?? '';
    const txs = this.all.filter(t => t.date.slice(0, 10) >= start && t.date.slice(0, 10) <= end);
    this.hasData = txs.length > 0;
    this.exp = sideStats(this.bs, 'expense', this.firstDate);
    this.inc = sideStats(this.bs, 'income', this.firstDate);
    this.net = Math.round((this.inc.total - this.exp.total) * 100) / 100;
    this.savingsRate = this.inc.total > 0 ? Math.round((this.net / this.inc.total) * 100) : null;

    // confronto con la finestra precedente (stessa lunghezza), solo se coperta dai dati
    const prev = buckets(this.all, g, count, this.offset - 1);
    const covered = prev.length && prev[0].start >= this.firstDate.slice(0, 7) + '-01';
    if (covered && g !== 'year') {
      const pe = sideStats(prev, 'expense', this.firstDate), pi = sideStats(prev, 'income', this.firstDate);
      this.expDelta = pctChange(this.exp.total, pe.total);
      this.incDelta = pctChange(this.inc.total, pi.total);
    } else { this.expDelta = this.incDelta = null; }

    const fmt = (d: string, y: boolean) => new Date(d + 'T00:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: y ? 'numeric' : undefined });
    this.rangeLabel = g === 'year' ? `${start.slice(0, 4)} – ${end.slice(0, 4)}`
      : g === 'month' ? `${new Date(start + 'T00:00:00').toLocaleDateString('it-IT', { month: 'short', year: 'numeric' })} – ${new Date(end + 'T00:00:00').toLocaleDateString('it-IT', { month: 'short', year: 'numeric' })}`
      : `${fmt(start, start.slice(0, 4) !== end.slice(0, 4))} – ${fmt(end, true)}`;

    this.topExpenseCats = this.catLines(txs, 'expense').slice(0, 6);
    this.topIncomeCats = this.catLines(txs, 'income').slice(0, 4);
    this.fv = fixedVsVariable(txs);
    this.bands = amountBands(txs);
    this.habits = spendingHabits(this.all, start, end);
    this.yearProjection = this.projectYear();
    if (this.open) { const b = this.bs.find(x => x.start === this.open); this.open = null; if (b) this.toggleRow(b); }
    this.draw();
  }

  /** Proiezione dell'anno in corso al ritmo attuale. */
  private projectYear(): TrendsPage['yearProjection'] {
    const now = new Date();
    const y = String(now.getFullYear());
    const txs = this.all.filter(t => t.date.startsWith(y));
    if (!txs.length) return null;
    const start = new Date(now.getFullYear(), 0, 1);
    const elapsed = Math.floor((now.getTime() - start.getTime()) / 86_400_000) + 1;
    const days = (now.getFullYear() % 4 === 0 && (now.getFullYear() % 100 !== 0 || now.getFullYear() % 400 === 0)) ? 366 : 365;
    const spent = txs.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const income = txs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    // se i dati iniziano a metà anno la proiezione parte dal primo movimento
    const firstDay = this.firstDate.startsWith(y) ? new Date(this.firstDate + 'T00:00:00') : start;
    const span = Math.max(1, Math.floor((now.getTime() - firstDay.getTime()) / 86_400_000) + 1);
    const remaining = days - elapsed;
    return {
      spent: Math.round(spent), income: Math.round(income),
      projected: Math.round(spent + (spent / span) * remaining),
      projectedIncome: Math.round(income + (income / span) * remaining),
    };
  }

  private draw(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.render(), 30);
  }

  private render(): void {
    this.chart?.destroy();
    this.chart = undefined;
    const el = this.chartEl?.nativeElement;
    if (!el || !this.hasData) return;
    const c: ChartColors = chartColors();
    const bs = this.bs;
    const many = bs.length > 16;
    const datasets: any[] = [];
    const lineData = this.prefs.line === 'running' ? runningBalance(bs) : bs.map(b => b.net);
    if (this.prefs.view === 'both') {
      datasets.push({ type: 'line', label: this.prefs.line === 'running' ? 'Saldo progressivo' : 'Saldo', data: lineData,
        borderColor: c.primary, backgroundColor: c.primary, pointRadius: many ? 0 : 2.5, borderWidth: 2, tension: .25, order: 0 });
    }
    if (this.prefs.view !== 'expense') datasets.push({ type: 'bar', label: 'Entrate', data: bs.map(b => b.income), backgroundColor: c.income, borderRadius: 4, maxBarThickness: 22, order: 1 });
    if (this.prefs.view !== 'income') datasets.push({ type: 'bar', label: 'Uscite', data: bs.map(b => b.expense), backgroundColor: c.expense, borderRadius: 4, maxBarThickness: 22, order: 1 });
    if (this.prefs.view !== 'both') {
      const side = this.prefs.view;
      const avg = side === 'expense' ? this.exp.avg : this.inc.avg;
      datasets.push({ type: 'line', label: 'Media', data: bs.map(() => avg), borderColor: c.muted, borderDash: [5, 4], pointRadius: 0, borderWidth: 1.5, order: 0 });
    }
    const scales = baseScales(c);
    scales.y.beginAtZero = !(this.prefs.view === 'both' && lineData.some(v => v < 0));
    this.chart = new Chart(el, {
      type: 'bar',
      data: { labels: bs.map(b => b.short), datasets },
      options: {
        responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'bottom', labels: { color: c.label, boxWidth: 12, padding: 14, font: { family: c.font, size: 11 } } },
          tooltip: { callbacks: { title: (items: any[]) => bs[items[0]?.dataIndex]?.label ?? '', label: (ctx: any) => ` ${ctx.dataset.label}: ${euro(ctx.raw)}` } },
        },
        scales,
        onClick: (_e: any, els: any[]) => { const b = bs[els[0]?.index]; if (b && !b.future) this.toggleRow(b); },
      },
    } as any);
  }

  private save(): void { try { localStorage.setItem(PREFS_KEY, JSON.stringify(this.prefs)); } catch { /* */ } }
}
