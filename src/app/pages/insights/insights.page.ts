import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { ModalController } from '@ionic/angular';
import { Subscription } from 'rxjs';
import { StorageService } from '../../services/storage.service';
import { AiService, AiInsight } from '../../services/ai.service';
import { CategoryService } from '../../services/category.service';
import { Transaction, PAYMENT_METHODS } from '../../models/transaction.model';
import { Goal } from '../../models/goal.model';
import {
  Period, PeriodKind, Summary, Merchant, CurrencyTotal,
  byCategory, byCurrency, byPaymentMethod, cumulativeExpense, dailyExpense, inPeriod, largestExpenses, monthShort,
  monthlySeries, pctChange, periodFor, previousPeriod, summarize, topMerchants, weekdayAverages, ymd,
} from '../../core/analytics';
import { Chart, ChartColors, baseScales, chartColors, euro } from '../../core/chart-theme';
import { currencyInfo } from '../../core/currency';
import { CategoryDetailComponent } from '../../components/category-detail/category-detail.component';

interface CatRow { id: string; name: string; emoji: string; color: string; amount: number; pct: number; count: number; delta: number | null; }
interface DayCell { day: number | null; date?: string; amount: number; level: number; future?: boolean; }
interface Prefs { kind: PeriodKind; catType: 'expense' | 'income'; catChart: 'donut' | 'bars'; }

const PREFS_KEY = 'finanzai_analysis_prefs';
const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
const WEEKDAYS_LONG = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];

@Component({
  selector: 'app-insights',
  templateUrl: './insights.page.html',
  styleUrls: ['./insights.page.scss'],
  standalone: false,
})
export class InsightsPage implements OnInit, OnDestroy {
  @ViewChild('trendCanvas') trendCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('catCanvas') catCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('weekCanvas') weekCanvas?: ElementRef<HTMLCanvasElement>;

  readonly kinds: { id: PeriodKind; label: string }[] = [
    { id: 'month', label: 'Mese' }, { id: '3m', label: '3 mesi' }, { id: '6m', label: '6 mesi' },
    { id: 'year', label: 'Anno' }, { id: 'all', label: 'Tutto' },
  ];
  readonly weekdays = WEEKDAYS;

  prefs: Prefs = { kind: 'month', catType: 'expense', catChart: 'donut' };
  offset = 0;
  period!: Period;
  prev: Period | null = null;
  summary!: Summary;
  prevSummary: Summary | null = null;
  expenseDelta: number | null = null;
  incomeDelta: number | null = null;
  dailyDelta: number | null = null;

  cats: CatRow[] = [];
  catTotal = 0;
  merchants: Merchant[] = [];
  largest: Transaction[] = [];
  payments: { label: string; icon: string; amount: number; pct: number }[] = [];
  currencies: (CurrencyTotal & { symbol: string; name: string; flag: string })[] = [];
  weekAvg: number[] = [];
  topWeekday = '';
  calendar: DayCell[] = [];
  insights: AiInsight[] = [];
  goals: Goal[] = [];
  recurringCount = 0;
  hasData = false;
  firstDate = ymd(new Date());

  private all: Transaction[] = [];
  private charts: Chart[] = [];
  private subs: Subscription[] = [];
  private drawTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private storage: StorageService,
    private ai: AiService,
    private categories: CategoryService,
    private modalCtrl: ModalController,
    private router: Router,
  ) {}

  ngOnInit(): void {
    try { Object.assign(this.prefs, JSON.parse(localStorage.getItem(PREFS_KEY) || '{}')); } catch { /* preferenze facoltative */ }
    if (!this.kinds.some(k => k.id === this.prefs.kind)) this.prefs.kind = 'month';
    this.subs.push(this.storage.transactions.subscribe(txs => { this.all = txs; this.refresh(); }));
    this.subs.push(this.categories.categories.subscribe(() => this.all.length && this.refresh()));
    this.subs.push(this.storage.goals.subscribe(gs => this.goals = gs));
  }

  ionViewDidEnter(): void { this.scheduleDraw(); }   // ridisegna (es. tema cambiato nel frattempo)

  // ─── Comandi ────────────────────────────────────────────────────────────────
  setKind(kind: PeriodKind): void { this.prefs.kind = kind; this.offset = 0; this.savePrefs(); this.refresh(); }
  shift(step: number): void {
    if (step > 0 && this.offset >= 0) return;
    if (step < 0 && !this.canGoBack) return;
    this.offset += step;
    this.refresh();
  }
  setCatType(t: 'expense' | 'income'): void { this.prefs.catType = t; this.savePrefs(); this.refresh(); }
  setCatChart(c: 'donut' | 'bars'): void { this.prefs.catChart = c; this.savePrefs(); this.scheduleDraw(); }

  async openCategory(id: string): Promise<void> {
    const modal = await this.modalCtrl.create({
      component: CategoryDetailComponent, componentProps: { categoryId: id },
      breakpoints: [0, 0.92, 1], initialBreakpoint: 0.92,
    });
    await modal.present();
  }

  openTransaction(t: Transaction): void { this.router.navigate(['/tabs/add-transaction'], { queryParams: { id: t.id } }); }
  goToGoals(): void { this.router.navigate(['/tabs/goals']); }

  get activeGoals(): number { return this.goals.filter(g => g.currentAmount < g.targetAmount).length; }
  get canGoBack(): boolean { return this.prefs.kind !== 'all' && this.period.start > this.firstDate; }
  get prevLabel(): string {
    if (!this.prev) return '';
    if (this.period.current) return this.prefs.kind === 'month' ? 'stessi giorni del mese prima' : 'stessi giorni del periodo prima';
    return this.prefs.kind === 'month' ? 'mese prima' : this.prefs.kind === 'year' ? 'anno prima' : 'periodo prima';
  }

  catName(id: string): string { return this.categories.getCategoryById(id)?.name ?? id; }
  catEmoji(id: string): string { return this.categories.getCategoryById(id)?.emoji ?? '💸'; }
  pct(v: number): string { return v.toLocaleString('it-IT', { maximumFractionDigits: 1 }) + '%'; }
  dayTitle(c: DayCell): string { return c.date ? `${c.day}: ${euro(c.amount)}` : ''; }

  // ─── Calcoli ────────────────────────────────────────────────────────────────
  private refresh(): void {
    this.firstDate = this.all.reduce((min, t) => t.date.slice(0, 10) < min ? t.date.slice(0, 10) : min, ymd(new Date()));
    this.period = periodFor(this.prefs.kind, this.offset, new Date(), this.firstDate);
    this.prev = previousPeriod(this.period);
    const txs = inPeriod(this.all, this.period);
    const prevTxs = this.prev ? inPeriod(this.all, this.prev) : [];
    this.hasData = txs.length > 0;

    this.summary = summarize(txs, this.period);
    // confronto solo se il periodo precedente è tutto coperto dai dati (altrimenti le percentuali ingannano)
    const covered = !!this.prev && this.prev.start >= this.firstDate.slice(0, 7) + '-01';
    this.prevSummary = this.prev && covered && prevTxs.length ? summarize(prevTxs, this.prev) : null;
    this.expenseDelta = this.prevSummary ? pctChange(this.summary.expense, this.prevSummary.expense) : null;
    this.incomeDelta = this.prevSummary ? pctChange(this.summary.income, this.prevSummary.income) : null;
    this.dailyDelta = this.prevSummary ? pctChange(this.summary.avgDailyExpense, this.prevSummary.avgDailyExpense) : null;

    const prevCats = new Map(byCategory(prevTxs, this.prefs.catType).map(s => [s.id, s.amount]));
    this.cats = byCategory(txs, this.prefs.catType).map(s => {
      const c = this.categories.getCategoryById(s.id);
      const before = prevCats.get(s.id);
      return { ...s, name: c?.name ?? s.id, emoji: c?.emoji ?? '💸', color: c?.color ?? '#9aa5b1',
        delta: this.prevSummary && before !== undefined ? pctChange(s.amount, before) : null };
    });
    this.catTotal = Math.round(this.cats.reduce((s, r) => s + r.amount, 0) * 100) / 100;

    this.merchants = topMerchants(txs, 8);
    this.largest = largestExpenses(txs, 5);
    this.payments = byPaymentMethod(txs).map(s => {
      const pm = PAYMENT_METHODS.find(p => p.id === s.id);
      return { label: pm?.label ?? 'Non indicato', icon: pm?.icon ?? 'help-circle-outline', amount: s.amount, pct: s.pct };
    });
    // se nessun movimento ha il metodo di pagamento la sezione non dice nulla
    if (this.payments.length === 1 && this.payments[0].label === 'Non indicato') this.payments = [];
    this.currencies = byCurrency(txs).map(c => {
      const info = currencyInfo(c.currency);
      return { ...c, symbol: info.symbol, name: info.name, flag: info.flag };
    });

    this.weekAvg = weekdayAverages(txs, this.period);
    const maxI = this.weekAvg.reduce((bi, v, i, a) => v > a[bi] ? i : bi, 0);
    this.topWeekday = this.weekAvg[maxI] > 0 ? WEEKDAYS_LONG[maxI] : '';

    this.calendar = this.prefs.kind === 'month' ? this.buildCalendar(txs) : [];
    this.insights = this.ai.generateInsights(this.all);
    this.recurringCount = this.ai.detectRecurring(this.all).length;
    this.scheduleDraw();
  }

  private buildCalendar(txs: Transaction[]): DayCell[] {
    const daily = dailyExpense(txs);
    const first = new Date(+this.period.start.slice(0, 4), +this.period.start.slice(5, 7) - 1, 1);
    const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const max = Math.max(0, ...daily.values());
    const today = ymd(new Date());
    const cells: DayCell[] = Array.from({ length: (first.getDay() + 6) % 7 }, () => ({ day: null, amount: 0, level: 0 }));
    for (let d = 1; d <= days; d++) {
      const date = ymd(new Date(first.getFullYear(), first.getMonth(), d));
      const amount = daily.get(date) ?? 0;
      const level = amount <= 0 || !max ? 0 : Math.min(4, Math.ceil((amount / max) * 4));
      cells.push({ day: d, date, amount, level, future: date > today });
    }
    return cells;
  }

  // ─── Grafici ────────────────────────────────────────────────────────────────
  private scheduleDraw(): void {
    clearTimeout(this.drawTimer);
    this.drawTimer = setTimeout(() => this.drawAll(), 30);
  }

  private drawAll(): void {
    this.charts.forEach(c => c.destroy());
    this.charts = [];
    if (!this.hasData) return;
    const c = chartColors();
    this.drawTrend(c);
    this.drawCategories(c);
    this.drawWeekdays(c);
  }

  private legend(c: ChartColors): any {
    return { position: 'bottom', labels: { color: c.label, boxWidth: 12, padding: 14, font: { family: c.font, size: 11 } } };
  }

  private drawTrend(c: ChartColors): void {
    const el = this.trendCanvas?.nativeElement;
    if (!el) return;
    const label = (ctx: any) => ` ${ctx.dataset.label}: ${euro(ctx.raw)}`;
    if (this.prefs.kind === 'month') {
      // spesa cumulata giorno per giorno, confrontata con il mese precedente
      const days = +this.period.end.slice(8, 10);
      const shown = this.period.current ? this.period.elapsedDays : days;
      const cur = cumulativeExpense(inPeriod(this.all, this.period), this.period.start, days).slice(0, shown);
      const before = periodFor('month', this.offset - 1, new Date());
      const prevDays = +before.end.slice(8, 10);
      const prev = cumulativeExpense(inPeriod(this.all, before), before.start, prevDays);
      this.charts.push(new Chart(el, {
        type: 'line',
        data: {
          labels: Array.from({ length: Math.max(days, prevDays) }, (_, i) => String(i + 1)),
          datasets: [
            { label: 'Questo mese', data: cur, borderColor: c.expense, backgroundColor: c.expense + '22', fill: true,
              tension: .25, pointRadius: 0, borderWidth: 2.5 },
            { label: 'Mese prima', data: prev, borderColor: c.muted, borderDash: [5, 4], fill: false,
              tension: .25, pointRadius: 0, borderWidth: 1.5 },
          ],
        },
        options: {
          responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
          plugins: { legend: this.legend(c), tooltip: { callbacks: { label, title: (items: any[]) => `Giorno ${items[0]?.label}` } } },
          scales: baseScales(c),
        },
      }));
      return;
    }
    const series = monthlySeries(this.all, this.period.months);
    const long = series.length > 12;
    const scales = baseScales(c);
    scales.y.beginAtZero = !series.some(s => s.net < 0);
    this.charts.push(new Chart(el, {
      type: 'bar',
      data: {
        labels: series.map(s => monthShort(s.month) + (long ? ` ${s.month.slice(2, 4)}` : '')),
        datasets: [
          { type: 'line', label: 'Saldo', data: series.map(s => s.net), borderColor: c.primary, backgroundColor: c.primary,
            pointRadius: series.length > 18 ? 0 : 3, borderWidth: 2, tension: .25, order: 0 },
          { type: 'bar', label: 'Entrate', data: series.map(s => s.income), backgroundColor: c.income, borderRadius: 5, maxBarThickness: 18, order: 1 },
          { type: 'bar', label: 'Uscite', data: series.map(s => s.expense), backgroundColor: c.expense, borderRadius: 5, maxBarThickness: 18, order: 1 },
        ],
      } as any,
      options: {
        responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
        plugins: { legend: this.legend(c), tooltip: { callbacks: { label } } },
        scales,
      },
    }));
  }

  private drawCategories(c: ChartColors): void {
    const el = this.catCanvas?.nativeElement;
    if (!el || this.prefs.catChart !== 'donut' || !this.cats.length) return;
    const top = this.cats.slice(0, 8);
    const rest = Math.round(this.cats.slice(8).reduce((s, r) => s + r.amount, 0) * 100) / 100;
    this.charts.push(new Chart(el, {
      type: 'doughnut',
      data: {
        labels: [...top.map(r => `${r.emoji} ${r.name}`), ...(rest ? ['Altre'] : [])],
        datasets: [{
          data: [...top.map(r => r.amount), ...(rest ? [rest] : [])],
          backgroundColor: [...top.map(r => r.color), ...(rest ? [c.muted] : [])],
          borderColor: c.surface, borderWidth: 2, hoverOffset: 6,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: '68%',
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx: any) => ` ${euro(ctx.raw)}` } } },
        onClick: (_e: any, els: any[]) => { const r = top[els[0]?.index]; if (r) this.openCategory(r.id); },
      },
    }));
  }

  private drawWeekdays(c: ChartColors): void {
    const el = this.weekCanvas?.nativeElement;
    if (!el || !this.weekAvg.some(v => v > 0)) return;
    const max = Math.max(...this.weekAvg);
    this.charts.push(new Chart(el, {
      type: 'bar',
      data: {
        labels: WEEKDAYS,
        datasets: [{ label: 'Media', data: this.weekAvg, borderRadius: 6, maxBarThickness: 26,
          backgroundColor: this.weekAvg.map(v => v === max ? c.expense : c.primary + '88') }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx: any) => ` media ${euro(ctx.raw)} al giorno` } } },
        scales: baseScales(c),
      },
    }));
  }

  private savePrefs(): void { try { localStorage.setItem(PREFS_KEY, JSON.stringify(this.prefs)); } catch { /* ignorato */ } }

  ngOnDestroy(): void { this.subs.forEach(s => s.unsubscribe()); this.charts.forEach(c => c.destroy()); clearTimeout(this.drawTimer); }
}
