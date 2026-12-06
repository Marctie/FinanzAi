import { Component, OnInit, OnDestroy, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { ChartConfiguration } from 'chart.js';
import { AlertController, ModalController } from '@ionic/angular';
import { Router } from '@angular/router';
import { Chart, baseScales, chartColors, euro } from '../../core/chart-theme';
import { lastMonths, monthShort, monthlySeries, pctChange, periodFor, previousPeriod, inPeriod } from '../../core/analytics';
import { CategoryDetailComponent } from '../../components/category-detail/category-detail.component';
import { StorageService } from '../../services/storage.service';
import { AnalyticsService, MonthlyStats } from '../../services/analytics.service';
import { AiService, AiInsight } from '../../services/ai.service';
import { Transaction } from '../../models/transaction.model';
import { CategoryService } from '../../services/category.service';
import { BackupService, LAST_BACKUP_KEY } from '../../services/backup.service';
import { SecurityService } from '../../services/security.service';
import { AuthService } from '../../services/auth.service';
import { RecurringService } from '../../services/recurring.service';
import { RelayService } from '../../services/relay.service';
import { AuthComponent } from '../../components/auth/auth.component';
import { Occurrence, dayKey } from '../../core/recurring';
import { forecastMonth } from '../../core/forecast';
import { Capacitor } from '@capacitor/core';
import { User } from '@supabase/supabase-js';
import { Subscription } from 'rxjs';

const DEMO_BANNER_DISMISSED_KEY = 'finanzai_demo_banner_dismissed';
const HOME_LAYOUT_KEY = 'finanzai_home_layout';
const WEB_LOGIN_DISMISSED_KEY = 'finanzai_web_login_dismissed';
const BACKUP_REMINDER_KEY = 'finanzai_backup_reminder_snooze';

/** Sezioni della Home che si possono nascondere. */
export const HOME_SECTIONS = [
  { id: 'summary',    label: 'Riepilogo del mese' },
  { id: 'forecast',   label: 'Stima di fine mese' },
  { id: 'recurring',  label: 'Ricorrenti in arrivo' },
  { id: 'trend',      label: 'Andamento' },
  { id: 'categories', label: 'Spese per categoria' },
  { id: 'insights',   label: 'Suggerimenti' },
  { id: 'recent',     label: 'Movimenti recenti' },
] as const;
type HomeSection = typeof HOME_SECTIONS[number]['id'];
interface HomeLayout { hidden: HomeSection[]; trendMonths: 6 | 12; }

interface CategorySlice { id: string; name: string; emoji: string; amount: number; color: string; pct: number; }

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss'],
  standalone: false,
})
export class DashboardPage implements OnInit, OnDestroy {
  @ViewChild('barCanvas')   barCanvas!:   ElementRef<HTMLCanvasElement>;
  @ViewChild('donutCanvas') donutCanvas!: ElementRef<HTMLCanvasElement>;

  transactions: Transaction[] = [];
  monthlyTx:    Transaction[] = [];
  recentTx:     Transaction[] = [];
  insights:     AiInsight[]   = [];
  chartData:    MonthlyStats[] = [];
  categorySlices: CategorySlice[] = [];

  totalIncome  = 0;
  totalExpense = 0;
  balance      = 0;
  forecast     = 0;

  currentMonthLabel = '';
  isLoading = true;
  chartsReady = false;
  isDemoActive = false;
  expenseDelta: number | null = null;
  prevMonthShort = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1).toLocaleDateString('it-IT', { month: 'short' });
  layout: HomeLayout = { hidden: [], trendMonths: 6 };
  user: User | null = null;
  /** Sul web, senza account: invito ad accedere (l'account non si vede altrimenti finché non si apre "Altro"). */
  showWebLogin = false;
  pending: Occurrence[] = [];
  nextRecurring: Occurrence[] = [];
  backupDays: number | null = null;
  showBackupReminder = false;
  relayOutbox = 0;
  relayRole: 'main' | 'send' | null = null;
  private subs: Subscription[] = [];

  private barChart?:   Chart;
  private donutChart?: Chart;

  constructor(
    private storage:   StorageService,
    private analytics: AnalyticsService,
    private ai:        AiService,
    private categorySvc: CategoryService,
    private backup:    BackupService,
    public  security:  SecurityService,
    private alertCtrl: AlertController,
    private modalCtrl: ModalController,
    private router:    Router,
    public  auth:      AuthService,
    private recurring: RecurringService,
    private relay:     RelayService,
  ) {
    try { Object.assign(this.layout, JSON.parse(localStorage.getItem(HOME_LAYOUT_KEY) || '{}')); } catch { /* preferenza facoltativa */ }
  }

  show(section: HomeSection): boolean { return !this.layout.hidden.includes(section); }

  /** Scelta delle sezioni da mostrare in Home (preferenza salvata su questo dispositivo). */
  async customizeHome(): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Personalizza la Home',
      message: 'Scegli cosa vedere nella Home.',
      inputs: [
        ...HOME_SECTIONS.map(s => ({ type: 'checkbox' as const, label: s.label, value: s.id, checked: this.show(s.id) })),
        { type: 'checkbox' as const, label: 'Andamento su 12 mesi (invece di 6)', value: 'trend12', checked: this.layout.trendMonths === 12 },
      ],
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Salva', role: 'confirm' }],
    });
    await alert.present();
    const { role, data } = await alert.onDidDismiss();
    if (role !== 'confirm') return;
    const chosen: string[] = data?.values ?? [];
    this.layout = {
      hidden: HOME_SECTIONS.map(s => s.id).filter(id => !chosen.includes(id)),
      trendMonths: chosen.includes('trend12') ? 12 : 6,
    };
    try { localStorage.setItem(HOME_LAYOUT_KEY, JSON.stringify(this.layout)); } catch { /* ignorato */ }
    this.destroyCharts();
    this.refresh();
    setTimeout(() => this.renderCharts(), 50);
  }

  async openCategory(id: string): Promise<void> {
    const modal = await this.modalCtrl.create({
      component: CategoryDetailComponent, componentProps: { categoryId: id },
      breakpoints: [0, 0.92, 1], initialBreakpoint: 0.92,
    });
    await modal.present();
  }

  ngOnInit(): void {
    const now = new Date();
    this.currentMonthLabel = now.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
    this.subs.push(this.storage.transactions.subscribe(txs => {
      this.transactions = txs;
      this.refresh();
      this.isLoading = false;
    }));
    const dismissed = localStorage.getItem(DEMO_BANNER_DISMISSED_KEY) === '1';
    this.subs.push(this.storage.demoActive.subscribe(active => this.isDemoActive = active && !dismissed));
    this.subs.push(this.auth.user$.subscribe(u => {
      this.user = u;
      let hidden = false;
      try { hidden = localStorage.getItem(WEB_LOGIN_DISMISSED_KEY) === '1'; } catch { /* */ }
      this.showWebLogin = !u && this.auth.enabled && !Capacitor.isNativePlatform() && !hidden;
      this.relayRole = this.relay.role;
    }));
    this.subs.push(this.recurring.pending$.subscribe(p => this.pending = p));
    this.subs.push(this.recurring.rules.subscribe(() => { this.refreshRecurring(); this.refresh(); }));
    this.subs.push(this.relay.outboxCount$.subscribe(n => this.relayOutbox = n));
    this.subs.push(this.relay.waitingCount$.subscribe(n => this.relayOutbox = Math.max(n, this.relay.outboxCount$.value)));
  }

  /** Accesso all'account: sempre raggiungibile dall'icona in alto (anche dal browser del computer). */
  async openAccount(): Promise<void> {
    if (this.user || !this.auth.enabled) { this.router.navigate(['/tabs/settings'], { fragment: 'account' }); return; }
    const m = await this.modalCtrl.create({ component: AuthComponent, componentProps: { mode: 'login' } });
    await m.present();
  }

  dismissWebLogin(): void {
    this.showWebLogin = false;
    try { localStorage.setItem(WEB_LOGIN_DISMISSED_KEY, '1'); } catch { /* */ }
  }

  snoozeBackup(): void {
    this.showBackupReminder = false;
    try { localStorage.setItem(BACKUP_REMINDER_KEY, String(Date.now())); } catch { /* */ }
  }

  goBackup(): void { this.router.navigate(['/tabs/settings'], { fragment: 'backup' }); }

  openRecurring(): void { this.router.navigate(['/tabs/recurring']); }

  /** Registra subito una scadenza da confermare con l'importo previsto. */
  quickConfirm(o: Occurrence): void { this.recurring.confirm(o); }

  recEmoji(id: string): string { return this.categorySvc.getCategoryById(id)?.emoji ?? '🔁'; }
  recDay(d: string): string {
    if (d === dayKey(new Date())) return 'oggi';
    if (d === dayKey(new Date(Date.now() + 86_400_000))) return 'domani';
    return new Date(d + 'T00:00:00').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' });
  }

  private refreshRecurring(): void {
    const today = dayKey(new Date());
    this.nextRecurring = this.recurring.upcoming(today, dayKey(new Date(Date.now() + 10 * 86_400_000))).slice(0, 4);
  }

  /** Promemoria di backup: i dati vivono solo su questo dispositivo, una copia fuori serve. */
  private refreshBackupReminder(): void {
    let last: string | null = null, snooze = 0;
    try { last = localStorage.getItem(LAST_BACKUP_KEY); snooze = Number(localStorage.getItem(BACKUP_REMINDER_KEY) || 0); } catch { /* */ }
    this.backupDays = last ? Math.floor((Date.now() - new Date(last).getTime()) / 86_400_000) : null;
    const old = this.backupDays === null || this.backupDays >= 14;
    const snoozed = Date.now() - snooze < 7 * 86_400_000;
    this.showBackupReminder = old && !snoozed && !this.isDemoActive && this.transactions.length >= 10;
  }

  dismissDemoBanner(): void {
    localStorage.setItem(DEMO_BANNER_DISMISSED_KEY, '1');
    this.isDemoActive = false;
  }

  async clearDemoData(): Promise<void> {
    await this.backup.autoBackup();
    this.storage.clearDemoData();
  }

  // Called each time the page becomes active (Ionic lifecycle)
  ionViewDidEnter(): void {
    if (!this.chartsReady && this.chartData.length) {
      this.renderCharts();
    }
  }

  private refresh(): void {
    const month = this.analytics.getCurrentMonthKey();
    this.monthlyTx   = this.analytics.filterByMonth(this.transactions, month);
    this.recentTx    = [...this.transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);

    this.totalIncome  = this.analytics.totalIncome(this.monthlyTx);
    this.totalExpense = this.analytics.totalExpense(this.monthlyTx);
    this.balance      = this.totalIncome - this.totalExpense;
    const now = new Date();
    const monthEnd = dayKey(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    const ruleItems = this.recurring.upcoming(dayKey(now), monthEnd).map(o => ({
      date: o.date, title: o.rule.title, amount: o.rule.amount, type: o.rule.type, category: o.rule.category, source: 'rule' as const,
    }));
    this.forecast     = this.transactions.length ? forecastMonth(this.transactions, ruleItems, now).expectedNet : 0;
    this.refreshBackupReminder();
    this.insights     = this.ai.generateInsights(this.transactions).slice(0, 2);
    this.chartData    = monthlySeries(this.transactions, lastMonths(this.layout.trendMonths))
      .map(m => ({ income: m.income, expense: m.expense, balance: m.net, month: monthShort(m.month) }));
    const period = periodFor('month');
    const prev = previousPeriod(period);
    const prevExpense = prev ? inPeriod(this.transactions, prev).filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0) : 0;
    this.expenseDelta = pctChange(this.totalExpense, prevExpense);
    this.buildCategorySlices();

    // Redraw charts if already rendered
    if (this.chartsReady) {
      this.destroyCharts();
      setTimeout(() => this.renderCharts(), 50);
    }
  }

  private buildCategorySlices(): void {
    const byCategory = this.analytics.expenseByCategory(this.monthlyTx);
    const total = Object.values(byCategory).reduce((s, v) => s + v, 0);
    if (total === 0) { this.categorySlices = []; return; }

    this.categorySlices = Object.entries(byCategory)
      .map(([id, amount]) => {
        const cat = this.categorySvc.getCategoryById(id);
        return {
          id,
          name:   cat?.name  ?? id,
          emoji:  cat?.emoji ?? '💸',
          color:  cat?.color ?? '#999',
          amount,
          pct:    Math.round((amount / total) * 100),
        };
      })
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 6);
  }

  private renderCharts(): void {
    this.renderBarChart();
    this.renderDonutChart();
    this.chartsReady = true;
  }

  private renderBarChart(): void {
    if (!this.barCanvas?.nativeElement || !this.chartData.length) return;
    const c = chartColors();
    const cfg: ChartConfiguration<'bar'> = {
      type: 'bar',
      data: {
        labels:   this.chartData.map(d => d.month),
        datasets: [
          { label: 'Entrate', data: this.chartData.map(d => d.income), backgroundColor: c.income, borderRadius: 6, borderSkipped: false, maxBarThickness: 20 },
          { label: 'Uscite', data: this.chartData.map(d => d.expense), backgroundColor: c.expense, borderRadius: 6, borderSkipped: false, maxBarThickness: 20 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'bottom', labels: { color: c.label, boxWidth: 12, padding: 16, font: { family: c.font, size: 11 } } },
          tooltip: { callbacks: { label: ctx => ` ${ctx.dataset.label}: ${euro(ctx.raw as number)}` } },
        },
        scales: baseScales(c),
      },
    };
    this.barChart = new Chart(this.barCanvas.nativeElement, cfg);
  }

  private renderDonutChart(): void {
    if (!this.donutCanvas?.nativeElement || !this.categorySlices.length) return;
    const c = chartColors();
    const cfg: ChartConfiguration<'doughnut'> = {
      type: 'doughnut',
      data: {
        labels:   this.categorySlices.map(s => `${s.emoji} ${s.name}`),
        datasets: [{
          data:            this.categorySlices.map(s => s.amount),
          backgroundColor: this.categorySlices.map(s => s.color),
          borderWidth: 2,
          borderColor: c.surface,
          hoverOffset: 6,
        }],
      },
      options: {
        responsive: true,
        cutout: '68%',
        onClick: (_e, els) => { const s = this.categorySlices[els[0]?.index]; if (s) this.openCategory(s.id); },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: c.label, boxWidth: 12, padding: 12, font: { family: c.font, size: 11 } },
            onClick: (_e, item) => { const s = this.categorySlices[item.index ?? -1]; if (s) this.openCategory(s.id); },
          },
          tooltip: {
            callbacks: { label: ctx => ` ${euro(ctx.raw as number)} (${this.categorySlices[ctx.dataIndex].pct}%)` },
          },
        },
      },
    };
    this.donutChart = new Chart(this.donutCanvas.nativeElement, cfg);
  }

  private destroyCharts(): void {
    this.barChart?.destroy();
    this.donutChart?.destroy();
    this.barChart   = undefined;
    this.donutChart = undefined;
    this.chartsReady = false;
  }

  ngOnDestroy(): void { this.destroyCharts(); this.subs.forEach(s => s.unsubscribe()); }

  formatCurrency(amount: number): string { return this.analytics.formatCurrency(amount); }

  onTransactionDeleted(id: string): void { this.storage.deleteTransaction(id); }
  onTransactionEdited(id: string): void  {
    const tx = this.storage.transactionsSnapshot.find(t => t.id === id);
    if (tx) this.router.navigate(['/tabs/add-transaction'], { queryParams: { id } });
  }

  get balanceSign(): string { return this.balance >= 0 ? '+' : ''; }
  get aiMonthlySummary(): string { return this.ai.getMonthlySummary(this.transactions); }
}
