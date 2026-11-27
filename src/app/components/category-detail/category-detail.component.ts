import { AfterViewInit, Component, ElementRef, Input, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { Chart, baseScales, chartColors, euro } from '../../core/chart-theme';
import { categoryMonthly, lastMonths, monthShort, topMerchants, Merchant } from '../../core/analytics';
import { Category } from '../../models/category.model';
import { Transaction } from '../../models/transaction.model';
import { CategoryService } from '../../services/category.service';
import { StorageService } from '../../services/storage.service';
import { CategoryEditorService } from '../../services/category-editor.service';

/** Scheda di una categoria: ultimi 12 mesi, media, dove spendi di più, ultimi movimenti. */
@Component({
  selector: 'app-category-detail',
  templateUrl: './category-detail.component.html',
  standalone: false,
})
export class CategoryDetailComponent implements OnInit, AfterViewInit, OnDestroy {
  @Input() categoryId!: string;
  @ViewChild('chart') chartRef?: ElementRef<HTMLCanvasElement>;

  category?: Category;
  months = lastMonths(12);
  series: number[] = [];
  total = 0;
  average = 0;
  thisMonth = 0;
  count = 0;
  best?: { month: string; amount: number };
  merchants: Merchant[] = [];
  recent: Transaction[] = [];

  private chart?: Chart;
  private subs: Subscription[] = [];

  constructor(
    private categories: CategoryService,
    private storage: StorageService,
    private editor: CategoryEditorService,
    private modalCtrl: ModalController,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.subs.push(this.categories.categories.subscribe(() => this.category = this.categories.getCategoryById(this.categoryId)));
    this.subs.push(this.storage.transactions.subscribe(txs => { this.compute(txs); this.draw(); }));
  }

  ngAfterViewInit(): void { setTimeout(() => this.draw(), 60); }

  private compute(txs: Transaction[]): void {
    const mine = txs.filter(t => t.category === this.categoryId).sort((a, b) => b.date.localeCompare(a.date));
    this.series = categoryMonthly(mine, this.categoryId, this.months);
    this.total = Math.round(this.series.reduce((s, v) => s + v, 0) * 100) / 100;
    // media sui mesi da quando la categoria è usata (non penalizza le categorie nuove)
    const firstUsed = this.series.findIndex(v => v > 0);
    const span = firstUsed < 0 ? 0 : this.series.length - firstUsed;
    this.average = span ? Math.round((this.total / span) * 100) / 100 : 0;
    this.thisMonth = this.series[this.series.length - 1] ?? 0;
    this.count = mine.filter(t => t.date.slice(0, 7) >= this.months[0]).length;
    const bi = this.series.reduce((bi, v, i, a) => v > a[bi] ? i : bi, 0);
    this.best = this.series[bi] > 0 ? { month: this.monthLabel(this.months[bi]), amount: this.series[bi] } : undefined;
    this.merchants = topMerchants(mine.filter(t => t.date.slice(0, 7) >= this.months[0]).map(t => ({ ...t, type: 'expense' as const })), 5);
    this.recent = mine.slice(0, 8);
  }

  private draw(): void {
    const el = this.chartRef?.nativeElement;
    if (!el) return;
    const c = chartColors();
    const color = this.category?.color ?? c.primary;
    this.chart?.destroy();
    this.chart = new Chart(el, {
      type: 'bar',
      data: {
        labels: this.months.map(monthShort),
        datasets: [
          { type: 'bar', label: this.category?.name ?? '', data: this.series, backgroundColor: color, borderRadius: 6, maxBarThickness: 22 },
          { type: 'line', label: 'Media', data: this.months.map(() => this.average), borderColor: c.muted, borderDash: [5, 4],
            borderWidth: 1.5, pointRadius: 0, fill: false },
        ],
      } as any,
      options: {
        responsive: true, maintainAspectRatio: false, animation: { duration: 300 },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx: any) => ` ${ctx.dataset.label}: ${euro(ctx.raw)}` } } },
        scales: baseScales(c),
      },
    });
  }

  monthLabel(m: string): string {
    return new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  }

  showAll(): void {
    this.modalCtrl.dismiss();
    this.router.navigate(['/tabs/transactions'], { queryParams: { category: this.categoryId, month: '' } });
  }

  async edit(): Promise<void> {
    if (this.category) await this.editor.edit(this.category);
    if (!this.categories.getCategoryById(this.categoryId)) this.close();   // eliminata o unita
    else setTimeout(() => this.draw(), 0);                                  // colore aggiornato
  }

  close(): void { this.modalCtrl.dismiss(); }

  ngOnDestroy(): void { this.subs.forEach(s => s.unsubscribe()); this.chart?.destroy(); }
}
