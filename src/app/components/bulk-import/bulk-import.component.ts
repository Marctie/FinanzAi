import { Component } from '@angular/core';
import { AlertController, ModalController } from '@ionic/angular';
import { StorageService } from '../../services/storage.service';
import { CategoryService } from '../../services/category.service';
import { BackupService } from '../../services/backup.service';
import { FxService } from '../../services/fx.service';
import { Category } from '../../models/category.model';
import { BULK_EXAMPLE, BULK_EXAMPLE_FX, ParseResult, ParsedRow, parseBulk, toTransaction } from '../../core/bulk-import';
import { buildHistoryIndex, suggestCategories } from '../../core/category-match';
import { BASE_CURRENCY, CURRENCIES, currencyInfo, rateFromEurPerUnit } from '../../core/currency';

interface DayGroup { date: string; label: string; rows: ParsedRow[]; total: number; }
interface CatTotal { id: string; name: string; emoji: string; color: string; total: number; count: number; }
type Fx = { rate: number; date: string; manual?: boolean };

/**
 * Inserimento massivo: testo incollato o file (CSV/TXT/JSON) → anteprima per giorno con categorie modificabili,
 * conversione delle valute estere al cambio BCE del giorno, doppioni esclusi → i movimenti vengono AGGIUNTI.
 */
@Component({
  selector: 'app-bulk-import',
  templateUrl: './bulk-import.component.html',
  standalone: false,
})
export class BulkImportComponent {
  readonly currencies = CURRENCIES;
  step: 'input' | 'preview' = 'input';
  text = '';
  defaultCurrency = BASE_CURRENCY;
  result: ParseResult = { rows: [], errors: [] };
  groups: DayGroup[] = [];
  catTotals: CatTotal[] = [];
  expenseCats: Category[] = [];
  incomeCats: Category[] = [];
  busy = false;
  fxLoading = false;
  /** Cambio per "valuta|data". */
  private fx = new Map<string, Fx>();

  constructor(
    private modalCtrl: ModalController,
    private alertCtrl: AlertController,
    private storage: StorageService,
    private categories: CategoryService,
    private backup: BackupService,
    private fxSvc: FxService,
  ) {}

  close(): void { this.modalCtrl.dismiss(); }

  example(fx = false): void { this.text = fx ? BULK_EXAMPLE_FX : BULK_EXAMPLE; }

  async paste(): Promise<void> {
    try { this.text = await navigator.clipboard.readText(); } catch { /* permesso negato: si incolla a mano */ }
  }

  async onFile(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.text = await file.text();
    this.analyze();
  }

  // ─── Analisi ────────────────────────────────────────────────────────────────
  analyze(): void {
    const txs = this.storage.transactionsSnapshot;
    const idx = { expense: buildHistoryIndex(txs, 'expense'), income: buildHistoryIndex(txs, 'income') };
    this.result = parseBulk(this.text, {
      categories: this.categories.all,
      suggest: (title, notes, type) => suggestCategories({ title, notes }, type, this.categories.all, idx[type], 1)[0]?.id ?? null,
      existing: txs,
      defaultCurrency: this.defaultCurrency,
    });
    this.expenseCats = this.categories.getCategoriesByType('expense');
    this.incomeCats = this.categories.getCategoriesByType('income');
    this.step = 'preview';
    this.regroup();
    this.loadRates();
  }

  back(): void { this.step = 'input'; }

  private async loadRates(): Promise<void> {
    const need = new Map<string, ParsedRow>();
    for (const r of this.result.rows) {
      if (r.currency === BASE_CURRENCY) continue;
      const key = r.currency + '|' + r.date;
      if (r.eurPerUnit) { this.fx.set(key + '|' + r.line, { rate: rateFromEurPerUnit(r.eurPerUnit), date: r.date, manual: true }); continue; }
      if (!this.fx.has(key)) need.set(key, r);
    }
    if (!need.size) { this.regroup(); return; }
    this.fxLoading = true;
    await Promise.all([...need.entries()].map(async ([key, r]) => {
      const fx = await this.fxSvc.rateFor(r.currency, r.date).catch(() => null);
      if (fx) this.fx.set(key, { rate: fx.rate, date: fx.date });
    }));
    this.fxLoading = false;
    this.regroup();
  }

  private fxFor(r: ParsedRow): Fx | undefined {
    return this.fx.get(r.currency + '|' + r.date + '|' + r.line) ?? this.fx.get(r.currency + '|' + r.date);
  }

  /** Importo in euro della riga (null se manca ancora il cambio). */
  eur(r: ParsedRow): number | null {
    if (r.currency === BASE_CURRENCY) return r.amount;
    const fx = this.fxFor(r);
    return fx ? Math.round((r.amount / fx.rate) * 100) / 100 : null;
  }

  symbol(code: string): string { return currencyInfo(code).symbol; }
  catOf(id: string): Category | undefined { return this.categories.getCategoryById(id); }
  catsFor(r: ParsedRow): Category[] { return r.type === 'income' ? this.incomeCats : this.expenseCats; }

  get selected(): ParsedRow[] { return this.result.rows.filter(r => r.include); }
  get missingRates(): string[] {
    return [...new Set(this.selected.filter(r => this.eur(r) === null).map(r => r.currency))];
  }
  get missingCategories(): string[] {
    return [...new Set(this.selected.filter(r => r.categoryMissing).map(r => r.categoryText))];
  }
  get duplicates(): number { return this.result.rows.filter(r => r.duplicate).length; }
  get totalExpense(): number { return this.sum(this.selected.filter(r => r.type === 'expense')); }
  get totalIncome(): number { return this.sum(this.selected.filter(r => r.type === 'income')); }
  get foreignCount(): number { return this.selected.filter(r => r.currency !== BASE_CURRENCY).length; }

  private sum(rows: ParsedRow[]): number {
    return Math.round(rows.reduce((s, r) => s + (this.eur(r) ?? 0), 0) * 100) / 100;
  }

  /** Raggruppa per giorno (più recente in alto) e calcola i totali per categoria delle uscite selezionate. */
  regroup(): void {
    const byDay = new Map<string, ParsedRow[]>();
    for (const r of this.result.rows) byDay.set(r.date, [...(byDay.get(r.date) ?? []), r]);
    this.groups = [...byDay.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([date, rows]) => ({
      date, rows,
      label: new Date(date + 'T00:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
      total: this.sum(rows.filter(r => r.include && r.type === 'expense')),
    }));
    const cats = new Map<string, CatTotal>();
    for (const r of this.selected) {
      if (r.type !== 'expense') continue;
      const c = this.catOf(r.category);
      const e = cats.get(r.category) ?? { id: r.category, name: c?.name ?? r.category, emoji: c?.emoji ?? '🏷️', color: c?.color ?? '#9aa5b1', total: 0, count: 0 };
      e.total = Math.round((e.total + (this.eur(r) ?? 0)) * 100) / 100;
      e.count++;
      cats.set(r.category, e);
    }
    this.catTotals = [...cats.values()].sort((a, b) => b.total - a.total);
  }

  setCategory(r: ParsedRow, id: string): void { r.category = id; r.categoryMissing = false; this.regroup(); }
  toggle(r: ParsedRow): void { r.include = !r.include; this.regroup(); }
  toggleDay(g: DayGroup): void { const on = !g.rows.every(r => r.include); g.rows.forEach(r => r.include = on); this.regroup(); }

  /** Crea le categorie scritte nel testo che non esistono ancora (tipo uscita/entrata dalla riga) e le assegna. */
  createMissing(): void {
    for (const name of this.missingCategories) {
      const rows = this.result.rows.filter(r => r.categoryMissing && r.categoryText === name);
      const cat = this.categories.addCategory({ name: name.slice(0, 30), emoji: '🏷️', type: rows[0]?.type ?? 'expense', color: '#607d8b' });
      rows.forEach(r => { r.category = cat.id; r.categoryMissing = false; });
    }
    this.expenseCats = this.categories.getCategoriesByType('expense');
    this.incomeCats = this.categories.getCategoriesByType('income');
    this.regroup();
  }

  /** Cambio inserito a mano per le righe di una valuta senza cambio (es. offline). */
  async manualRate(code: string): Promise<void> {
    const a = await this.alertCtrl.create({
      header: `Cambio ${code} → EUR`,
      message: `Quanti euro vale 1 ${this.symbol(code)}? Vale per le righe in ${code} senza cambio.`,
      inputs: [{ name: 'eur', type: 'number', placeholder: 'es. 1,19', attributes: { inputmode: 'decimal', step: '0.0001', min: '0' } }],
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'OK', role: 'confirm' }],
    });
    await a.present();
    const { role, data } = await a.onDidDismiss();
    const eur = parseFloat(String(data?.values?.eur ?? '').replace(',', '.'));
    if (role !== 'confirm' || !(eur > 0)) return;
    for (const r of this.result.rows) {
      if (r.currency === code && this.eur(r) === null) this.fx.set(r.currency + '|' + r.date, { rate: rateFromEurPerUnit(eur), date: r.date, manual: true });
    }
    this.regroup();
  }

  get canImport(): boolean { return !this.busy && !this.fxLoading && this.selected.length > 0 && !this.missingRates.length; }

  async import(): Promise<void> {
    if (!this.canImport) return;
    this.busy = true;
    try {
      await this.backup.autoBackup();       // rete di sicurezza prima di un inserimento grande
      const txs = this.selected.map(r => toTransaction(r, r.currency === BASE_CURRENCY ? undefined : this.fxFor(r)));
      const res = this.storage.upsertTransactions(txs);
      await this.modalCtrl.dismiss({ added: res.added, updated: res.updated, total: this.totalExpense, txs });
    } catch (e) {
      const a = await this.alertCtrl.create({ header: 'Inserimento non riuscito', message: (e as Error).message, buttons: ['OK'] });
      await a.present();
    } finally { this.busy = false; }
  }
}
