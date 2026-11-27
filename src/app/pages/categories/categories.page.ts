import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { CategoryService } from '../../services/category.service';
import { StorageService } from '../../services/storage.service';
import { CategoryEditorService } from '../../services/category-editor.service';
import { Category } from '../../models/category.model';

interface CategoryRow { cat: Category; count: number; total: number; }
type SortMode = 'default' | 'usage' | 'name';

const SORT_KEY = 'finanzai_categories_sort';

@Component({
  selector: 'app-categories',
  templateUrl: './categories.page.html',
  styleUrls: ['./categories.page.scss'],
  standalone: false,
})
export class CategoriesPage implements OnInit {
  type: 'expense' | 'income' = 'expense';
  sort: SortMode = 'default';
  rows: CategoryRow[] = [];
  hiddenCount = 0;

  constructor(
    private categoryService: CategoryService,
    private storage: StorageService,
    private editor: CategoryEditorService,
  ) {}

  ngOnInit(): void {
    try { this.sort = (localStorage.getItem(SORT_KEY) as SortMode) || 'default'; } catch { /* preferenza facoltativa */ }
    combineLatest([this.categoryService.categories, this.storage.transactions]).subscribe(() => this.refresh());
  }

  setType(ev: Event): void { this.type = (ev as CustomEvent).detail.value; this.refresh(); }

  setSort(sort: SortMode): void {
    this.sort = sort;
    try { localStorage.setItem(SORT_KEY, sort); } catch { /* ignorato */ }
    this.refresh();
  }

  private refresh(): void {
    const usage = new Map<string, { count: number; total: number }>();
    for (const t of this.storage.transactionsSnapshot) {
      const u = usage.get(t.category) ?? { count: 0, total: 0 };
      u.count++; u.total += t.amount;
      usage.set(t.category, u);
    }
    const rows = this.categoryService.allByType(this.type)
      .map(cat => ({ cat, count: usage.get(cat.id)?.count ?? 0, total: Math.round((usage.get(cat.id)?.total ?? 0) * 100) / 100 }));
    if (this.sort === 'usage') rows.sort((a, b) => b.total - a.total || b.count - a.count);
    if (this.sort === 'name') rows.sort((a, b) => a.cat.name.localeCompare(b.cat.name, 'it'));
    // le nascoste in fondo
    this.rows = [...rows.filter(r => !r.cat.hidden), ...rows.filter(r => r.cat.hidden)];
    this.hiddenCount = rows.length - rows.filter(r => !r.cat.hidden).length;
  }

  addCategory(): void { this.editor.create(this.type); }
  editCategory(category: Category): void { this.editor.edit(category); }
  trackRow(_: number, r: CategoryRow): string { return r.cat.id; }
}
