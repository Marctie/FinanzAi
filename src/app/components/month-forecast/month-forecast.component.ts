import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription, combineLatest } from 'rxjs';
import { StorageService } from '../../services/storage.service';
import { RecurringService } from '../../services/recurring.service';
import { CategoryService } from '../../services/category.service';
import { MonthForecast, UpcomingItem, forecastMonth } from '../../core/forecast';
import { dayKey } from '../../core/recurring';

/**
 * Stima di fine mese: entrate e uscite già fatte e previste, intervallo plausibile, ritmo rispetto al solito,
 * quanto si può ancora spendere al giorno e scadenze fisse in arrivo (core/forecast.ts).
 */
@Component({
  selector: 'app-month-forecast',
  templateUrl: './month-forecast.component.html',
  standalone: false,
})
export class MonthForecastComponent implements OnInit, OnDestroy {
  f: MonthForecast | null = null;
  showHow = false;
  private sub?: Subscription;

  constructor(private storage: StorageService, private recurring: RecurringService, private categories: CategoryService) {}

  ngOnInit(): void {
    this.sub = combineLatest([this.storage.transactions, this.recurring.rules]).subscribe(([txs]) => {
      const now = new Date();
      const end = dayKey(new Date(now.getFullYear(), now.getMonth() + 1, 0));
      const rules: UpcomingItem[] = this.recurring.upcoming(dayKey(now), end).map(o => ({
        date: o.date, title: o.rule.title, amount: o.rule.amount, type: o.rule.type, category: o.rule.category, source: 'rule',
      }));
      this.f = txs.length || rules.length ? forecastMonth(txs, rules, now) : null;
    });
  }

  ngOnDestroy(): void { this.sub?.unsubscribe(); }

  get expensePct(): number { return this.f && this.f.expectedExpense ? Math.min(100, Math.round((this.f.expenseSoFar / this.f.expectedExpense) * 100)) : 0; }
  get incomePct(): number { return this.f && this.f.expectedIncome ? Math.min(100, Math.round((this.f.incomeSoFar / this.f.expectedIncome) * 100)) : 0; }
  get monthPct(): number { return this.f ? Math.round((this.f.day / this.f.daysInMonth) * 100) : 0; }
  get confidenceLabel(): string {
    const c = this.f?.confidence ?? 0;
    return c >= 0.75 ? 'stima affidabile' : c >= 0.5 ? 'stima indicativa' : 'stima iniziale';
  }

  emoji(id: string): string { return this.categories.getCategoryById(id)?.emoji ?? '🔁'; }
  day(d: string): string { return new Date(d + 'T00:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }); }
  trackUp(_: number, u: UpcomingItem): string { return u.date + u.title; }
}
