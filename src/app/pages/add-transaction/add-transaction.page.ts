import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { StorageService } from '../../services/storage.service';
import { AiService } from '../../services/ai.service';
import { CategoryService } from '../../services/category.service';
import { Category } from '../../models/category.model';
import { Transaction, PAYMENT_METHODS } from '../../models/transaction.model';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { ActionSheetController, AlertController } from '@ionic/angular';
import { FxRate, FxService } from '../../services/fx.service';
import { BASE_CURRENCY, CURRENCIES, currencyInfo, eurPerUnit, formatMoney, rateFromEurPerUnit, toEur } from '../../core/currency';
import { CategorySuggestion, HistoryIndex, buildHistoryIndex, suggestCategories } from '../../core/category-match';
import { RecurringService } from '../../services/recurring.service';
import { describeRule } from '../../core/recurring';

const LAST_CURRENCY_KEY = 'finanzai_last_currency';

@Component({
  selector: 'app-add-transaction',
  templateUrl: './add-transaction.page.html',
  styleUrls: ['./add-transaction.page.scss'],
  standalone: false,
})
export class AddTransactionPage implements OnInit {
  form!: FormGroup;
  categories: Category[] = [];
  paymentMethods = PAYMENT_METHODS;
  suggestedCategory = '';
  today = new Date().toISOString();
  /** Categorie proposte da titolo e note (dalla più probabile). */
  suggestions: (CategorySuggestion & { name: string; emoji: string; color: string })[] = [];
  /** true quando l'utente ha scelto la categoria a mano: da lì in poi i suggerimenti non la cambiano più. */
  categoryTouched = false;
  /** Crea anche una regola ricorrente mensile da questo movimento. */
  makeRecurring = false;
  private history: Partial<Record<'income' | 'expense', HistoryIndex>> = {};
  private suggestTimer?: ReturnType<typeof setTimeout>;

  /** Valuta in cui è scritto l'importo (in viaggio: quella del posto). */
  currency = BASE_CURRENCY;
  fx: FxRate | null = null;
  manualRate = false;
  rateLoading = false;

  editId: string | null = null;
  get isEditMode(): boolean { return !!this.editId; }

  constructor(
    private fb:         FormBuilder,
    private storage:    StorageService,
    private ai:         AiService,
    private categorySvc: CategoryService,
    private router:     Router,
    private route:      ActivatedRoute,
    private fxSvc:      FxService,
    private sheetCtrl:  ActionSheetController,
    private alertCtrl:  AlertController,
    private recurring:  RecurringService,
  ) {}

  get isForeign(): boolean { return this.currency !== BASE_CURRENCY; }
  get currencySymbol(): string { return currencyInfo(this.currency).symbol; }

  /** Controvalore in euro dell'importo scritto (NaN se manca il cambio o l'importo). */
  get eurAmount(): number {
    const a = parseFloat(this.form?.get('amount')?.value);
    return this.isForeign ? (this.fx ? toEur(a, this.fx.rate) : NaN) : a;
  }

  get conversionLabel(): string {
    if (this.rateLoading) return 'Cerco il cambio…';
    if (!this.fx) return 'Cambio non disponibile offline: tocca per inserirlo';
    const eur = this.eurAmount;
    const unit = eurPerUnit(this.fx.rate).toLocaleString('it-IT', { maximumFractionDigits: 4 });
    const day = new Date(this.fx.date).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' });
    const when = this.manualRate ? 'inserito da te' : 'BCE ' + day + (this.fx.source === 'cache' ? ', salvato' : '');
    const conv = Number.isFinite(eur) ? '≈ ' + formatMoney(eur, BASE_CURRENCY) + ' · ' : '';
    return conv + '1 ' + this.currencySymbol + ' = ' + unit + ' € (' + when + ')';
  }

  get canSave(): boolean {
    return this.form.valid && (!this.isForeign || (!!this.fx && Number.isFinite(this.eurAmount) && this.eurAmount > 0));
  }

  ngOnInit(): void {
    this.form = this.fb.group({
      type:     ['expense', Validators.required],
      amount:   [null, [Validators.required, Validators.min(0.01)]],
      title:    ['', Validators.required],
      category: ['', Validators.required],
      date:     [this.today, Validators.required],
      paymentMethod: ['carta-debito'],
      notes:    [''],
    });

    this.form.get('type')!.valueChanges.subscribe(() => { this.updateCategories(); this.scheduleSuggest(); });
    this.form.get('title')!.valueChanges.subscribe(() => this.scheduleSuggest());
    this.form.get('notes')!.valueChanges.subscribe(() => this.scheduleSuggest());
    this.form.get('date')!.valueChanges.subscribe(() => { if (this.isForeign && !this.manualRate) this.loadRate(); });
    this.updateCategories();
    this.fxSvc.refreshLatest().catch(() => undefined);

    // Edit mode: load existing transaction
    this.editId = this.route.snapshot.queryParamMap.get('id');
    if (this.editId) {
      const tx = this.storage.transactionsSnapshot.find(t => t.id === this.editId);
      if (tx) {
        this.form.patchValue({
          type:     tx.type,
          amount:   tx.amount,
          title:    tx.title,
          category: tx.category,
          date:     tx.date + 'T00:00:00',
          paymentMethod: tx.paymentMethod ?? 'carta-debito',
          notes:    tx.notes,
        }, { emitEvent: false });
        if (tx.original) {
          this.currency = tx.original.currency;
          this.form.get('amount')!.setValue(tx.original.amount);
          this.fx = { rate: tx.original.rate, date: tx.original.rateDate, source: 'cache' };
          this.manualRate = !!tx.original.manual;
        }
        this.categoryTouched = true;
        this.updateCategories();
        this.computeSuggestions();
      }
    } else {
      // In viaggio si propone l'ultima valuta usata.
      let last: string | null = null;
      try { last = localStorage.getItem(LAST_CURRENCY_KEY); } catch { /* */ }
      if (last && CURRENCIES.some(c => c.code === last)) this.setCurrency(last);
    }
  }

  // ─── Valuta e cambio ───────────────────────────────────────────────────────
  async chooseCurrency(): Promise<void> {
    const s = await this.sheetCtrl.create({
      header: 'Valuta della spesa',
      subHeader: 'L\u2019importo viene convertito in euro con il cambio BCE del giorno',
      buttons: [
        ...CURRENCIES.map(c => ({ text: c.flag + '  ' + c.code + ' · ' + c.name, data: c.code, role: c.code === this.currency ? 'selected' : undefined })),
        { text: 'Annulla', role: 'cancel' },
      ],
    });
    await s.present();
    const { data, role } = await s.onDidDismiss();
    if (role !== 'cancel' && typeof data === 'string') {
      this.setCurrency(data);
      try { localStorage.setItem(LAST_CURRENCY_KEY, data); } catch { /* */ }
    }
  }

  private setCurrency(code: string): void {
    this.currency = code;
    this.manualRate = false;
    this.fx = null;
    if (this.isForeign) this.loadRate();
  }

  private async loadRate(): Promise<void> {
    const code = this.currency;
    this.rateLoading = true;
    try {
      const r = await this.fxSvc.rateFor(code, this.dateStr());
      if (code === this.currency && !this.manualRate) this.fx = r;
    } finally {
      this.rateLoading = false;
    }
  }

  /** Cambio inserito a mano (es. quello applicato dalla banca o dall'ufficio cambi). */
  async editRate(): Promise<void> {
    const current = this.fx ? eurPerUnit(this.fx.rate).toFixed(4) : '';
    const a = await this.alertCtrl.create({
      header: 'Cambio ' + this.currency + ' → EUR',
      message: 'Quanti euro vale 1 ' + this.currencySymbol + '? Puoi usare il cambio applicato dalla tua carta.',
      inputs: [{ name: 'eur', type: 'number', value: current, placeholder: 'es. 1,1975', attributes: { inputmode: 'decimal', step: '0.0001', min: '0' } }],
      buttons: [
        ...(this.manualRate ? [{ text: 'Usa cambio BCE', role: 'bce' }] : []),
        { text: 'Annulla', role: 'cancel' },
        { text: 'OK', role: 'confirm' },
      ],
    });
    await a.present();
    const { role, data } = await a.onDidDismiss();
    if (role === 'bce') { this.manualRate = false; this.loadRate(); return; }
    if (role !== 'confirm') return;
    const eur = parseFloat(String(data?.values?.eur ?? '').replace(',', '.'));
    const rate = rateFromEurPerUnit(eur);
    if (!(rate > 0) || !Number.isFinite(rate)) return;
    this.fx = { rate, date: this.dateStr(), source: 'cache' };
    this.manualRate = true;
  }

  private dateStr(): string {
    const d = this.form.get('date')!.value;
    return typeof d === 'string' ? d.split('T')[0] : new Date().toISOString().slice(0, 10);
  }

  private updateCategories(): void {
    const type = this.form.get('type')!.value as 'income' | 'expense';
    const current = this.form.get('category')!.value;
    this.categories = this.categorySvc.getCategoriesByType(type, current);
    const valid = this.categories.some(c => c.id === current);
    if (!valid) {
      const fallback = type === 'expense' ? 'altro-uscita' : 'altro-entrata';
      this.form.get('category')!.setValue(this.categories.some(c => c.id === fallback) ? fallback : this.categories[0]?.id ?? fallback);
    }
  }

  // ─── Categoria suggerita ───────────────────────────────────────────────────
  private scheduleSuggest(): void {
    clearTimeout(this.suggestTimer);
    this.suggestTimer = setTimeout(() => this.computeSuggestions(), 120);
  }

  /**
   * Suggerimenti da titolo e note (core/category-match.ts): storico dei movimenti, parole chiave, nome della categoria.
   * Finché l'utente non sceglie a mano, la categoria segue il suggerimento più probabile.
   */
  computeSuggestions(): void {
    const type = this.form.get('type')!.value as 'income' | 'expense';
    const title: string = this.form.get('title')!.value ?? '';
    const notes: string = this.form.get('notes')!.value ?? '';
    if (title.trim().length < 2 && notes.trim().length < 3) { this.suggestions = []; this.suggestedCategory = ''; return; }
    const others = this.storage.transactionsSnapshot.filter(t => t.id !== this.editId);
    const index = this.history[type] ??= buildHistoryIndex(others, type);
    this.suggestions = suggestCategories({ title, notes }, type, this.categorySvc.all, index, 3).map(s => {
      const c = this.categorySvc.getCategoryById(s.id);
      return { ...s, name: c?.name ?? s.id, emoji: c?.emoji ?? '🏷️', color: c?.color ?? '#9aa5b1' };
    });
    const top = this.suggestions[0];
    const ctrl = this.form.get('category')!;
    if (!this.categoryTouched && top && top.score >= 3 && this.categories.some(c => c.id === top.id)) {
      if (ctrl.value !== top.id) ctrl.setValue(top.id);
      this.suggestedCategory = top.name;
    } else if (!this.categoryTouched && !top) {
      this.suggestedCategory = '';
    }
  }

  /** Scelta di un suggerimento (vale come scelta manuale). */
  pickSuggestion(id: string): void {
    this.categoryTouched = true;
    this.form.get('category')!.setValue(id);
  }

  onCategoryPicked(): void { this.categoryTouched = true; }

  get currentCategoryId(): string { return this.form.get('category')!.value; }

  /** In modifica: il suggerimento principale è diverso dalla categoria scelta? */
  get mismatch(): boolean {
    const top = this.suggestions[0];
    return !!top && top.score >= 6 && top.id !== this.currentCategoryId;
  }

  get recurringLabel(): string {
    const d = this.dateStr();
    return describeRule({ frequency: 'monthly', interval: 1, startDate: d });
  }

  setType(type: 'income' | 'expense'): void {
    this.form.get('type')!.setValue(type);
  }

  save(): void {
    if (!this.canSave) {
      if (Capacitor.isNativePlatform()) Haptics.notification({ type: NotificationType.Error });
      return;
    }
    if (Capacitor.isNativePlatform()) Haptics.impact({ style: ImpactStyle.Medium });
    const val = this.form.value;
    const dateStr = typeof val.date === 'string' ? val.date.split('T')[0] : val.date;
    const typed = parseFloat(val.amount);
    const amount = this.isForeign ? this.eurAmount : typed;
    const original = this.isForeign && this.fx
      ? { amount: typed, currency: this.currency, rate: this.fx.rate, rateDate: this.fx.date, ...(this.manualRate ? { manual: true } : {}) }
      : undefined;

    if (this.isEditMode) {
      const stored = this.storage.transactionsSnapshot.find(t => t.id === this.editId);
      if (!stored) return;
      this.storage.updateTransaction({
        ...stored,
        type:     val.type,
        amount,
        currency: BASE_CURRENCY,
        original,
        category: val.category,
        date:     dateStr,
        title:    val.title.trim(),
        paymentMethod: val.paymentMethod,
        notes:    val.notes?.trim() ?? '',
      });
    } else {
      const ruleId = this.makeRecurring ? crypto.randomUUID() : null;
      const tx: Transaction = {
        id:          crypto.randomUUID(),
        type:        val.type,
        amount,
        currency:    BASE_CURRENCY,
        ...(original ? { original } : {}),
        category:    val.category,
        date:        dateStr,
        title:       val.title.trim(),
        paymentMethod: val.paymentMethod,
        notes:       val.notes?.trim() ?? '',
        isRecurring: !!ruleId,
        recurringId: ruleId,
        profileId:   'default',
      };
      this.storage.addTransaction(tx);
      if (ruleId) {
        // regola mensile che parte da questo movimento (già registrato: la prima scadenza è considerata gestita)
        this.recurring.save({
          id: ruleId, type: tx.type, amount: tx.amount, title: tx.title, category: tx.category, notes: tx.notes,
          ...(tx.paymentMethod ? { paymentMethod: tx.paymentMethod } : {}),
          frequency: 'monthly', interval: 1, startDate: dateStr, autoAdd: true, active: true, lastDate: dateStr,
          createdAt: new Date().toISOString(),
        });
      }
    }
    this.router.navigate(['/tabs/transactions']);
  }

  cancel(): void {
    history.back();
  }
}
