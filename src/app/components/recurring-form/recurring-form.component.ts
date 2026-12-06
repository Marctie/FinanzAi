import { Component, Input, OnInit } from '@angular/core';
import { AlertController, ModalController } from '@ionic/angular';
import { CategoryService } from '../../services/category.service';
import { RecurringService } from '../../services/recurring.service';
import { Category } from '../../models/category.model';
import { PAYMENT_METHODS, PaymentMethod, TransactionType } from '../../models/transaction.model';
import {
  RecurringFrequency, RecurringRule, dayKey, describeRule, lastOccurrenceBefore, nextOccurrence, occurrencesBetween,
} from '../../core/recurring';
import { buildHistoryIndex, suggestCategories } from '../../core/category-match';
import { StorageService } from '../../services/storage.service';

/** Valori iniziali per una regola nuova (es. da un movimento esistente o da una ricorrenza riconosciuta). */
export interface RecurringDraft {
  type?: TransactionType; amount?: number; title?: string; category?: string; notes?: string;
  paymentMethod?: PaymentMethod; startDate?: string; frequency?: RecurringFrequency;
}

/** Creazione e modifica di un movimento ricorrente. */
@Component({
  selector: 'app-recurring-form',
  templateUrl: './recurring-form.component.html',
  standalone: false,
})
export class RecurringFormComponent implements OnInit {
  @Input() rule: RecurringRule | null = null;
  @Input() draft: RecurringDraft | null = null;

  readonly paymentMethods = PAYMENT_METHODS;
  readonly today = dayKey(new Date());

  type: TransactionType = 'expense';
  amount: number | null = null;
  title = '';
  category = 'altro-uscita';
  notes = '';
  paymentMethod: PaymentMethod | '' = '';
  frequency: RecurringFrequency = 'monthly';
  interval = 1;
  startDate = this.today;
  lastDay = false;
  endMode: 'never' | 'date' | 'count' = 'never';
  endDate = '';
  maxOccurrences = 12;
  autoAdd = true;
  active = true;
  registerPast = false;
  categories: Category[] = [];
  categoryTouched = false;
  error = '';

  constructor(
    private modalCtrl: ModalController,
    private alertCtrl: AlertController,
    private categorySvc: CategoryService,
    private recurring: RecurringService,
    private storage: StorageService,
  ) {}

  get isEdit(): boolean { return !!this.rule; }

  ngOnInit(): void {
    const r = this.rule, d = this.draft;
    if (r) {
      Object.assign(this, {
        type: r.type, amount: r.amount, title: r.title, category: r.category, notes: r.notes ?? '',
        paymentMethod: r.paymentMethod ?? '', frequency: r.frequency, interval: r.interval || 1, startDate: r.startDate,
        lastDay: (r.dayOfMonth ?? 0) >= 31, autoAdd: r.autoAdd, active: r.active,
        endMode: r.maxOccurrences ? 'count' : r.endDate ? 'date' : 'never',
        endDate: r.endDate ?? '', maxOccurrences: r.maxOccurrences ?? 12,
      });
      this.categoryTouched = true;
    } else if (d) {
      Object.assign(this, {
        type: d.type ?? 'expense', amount: d.amount ?? null, title: d.title ?? '', category: d.category ?? this.category,
        notes: d.notes ?? '', paymentMethod: d.paymentMethod ?? '', startDate: d.startDate ?? this.today,
        frequency: d.frequency ?? 'monthly',
      });
      this.categoryTouched = !!d.category;
    }
    this.refreshCategories();
  }

  setType(t: TransactionType): void { this.type = t; this.refreshCategories(); this.suggest(); }

  refreshCategories(): void {
    this.categories = this.categorySvc.getCategoriesByType(this.type, this.category);
    if (!this.categories.some(c => c.id === this.category)) {
      const fallback = this.type === 'expense' ? 'altro-uscita' : 'altro-entrata';
      this.category = this.categories.some(c => c.id === fallback) ? fallback : this.categories[0]?.id ?? fallback;
    }
  }

  /** Categoria proposta dal titolo (finché l'utente non la sceglie a mano). */
  suggest(): void {
    if (this.categoryTouched || this.title.trim().length < 3) return;
    const idx = buildHistoryIndex(this.storage.transactionsSnapshot, this.type);
    const s = suggestCategories({ title: this.title, notes: this.notes }, this.type, this.categorySvc.all, idx, 1)[0];
    if (s && s.score >= 4) this.category = s.id;
  }

  /** Regola come risulterebbe salvando adesso. */
  private build(): RecurringRule {
    const start = this.startDate.slice(0, 10);
    return {
      id: this.rule?.id ?? crypto.randomUUID(),
      type: this.type,
      amount: Number(this.amount) || 0,
      title: this.title.trim(),
      category: this.category,
      notes: this.notes.trim(),
      ...(this.paymentMethod ? { paymentMethod: this.paymentMethod } : {}),
      frequency: this.frequency,
      interval: Math.min(24, Math.max(1, Math.floor(Number(this.interval) || 1))),
      startDate: start,
      ...(this.frequency === 'monthly' && this.lastDay ? { dayOfMonth: 31 } : {}),
      endDate: this.endMode === 'date' && this.endDate ? this.endDate.slice(0, 10) : null,
      maxOccurrences: this.endMode === 'count' ? Math.max(1, Math.floor(Number(this.maxOccurrences) || 1)) : null,
      autoAdd: this.autoAdd,
      active: this.active,
      lastDate: this.rule?.lastDate ?? null,
      createdAt: this.rule?.createdAt ?? new Date().toISOString(),
    };
  }

  get description(): string { return describeRule(this.build()); }

  /** Le prossime tre scadenze (anteprima). */
  get preview(): string[] {
    const r = this.build();
    const out: string[] = [];
    let after = r.lastDate && r.lastDate >= this.today ? r.lastDate : dayKey(new Date(Date.now() - 86_400_000));
    for (let i = 0; i < 3; i++) {
      const d = nextOccurrence(r, after);
      if (!d) break;
      out.push(new Date(d + 'T00:00:00').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', year: d.slice(0, 4) !== this.today.slice(0, 4) ? 'numeric' : undefined }));
      after = d;
    }
    return out;
  }

  /** Scadenze già passate (regola nuova con data di inizio nel passato). */
  get pastCount(): number {
    if (this.isEdit) return 0;
    const r = this.build();
    const last = lastOccurrenceBefore(r, this.today);
    return last ? occurrencesBetween(r, r.startDate, last).length : 0;
  }

  async save(): Promise<void> {
    this.error = '';
    const r = this.build();
    if (!(r.amount > 0)) { this.error = 'Inserisci un importo'; return; }
    if (!r.title) { this.error = 'Inserisci un titolo (es. Affitto, Stipendio)'; return; }
    if (r.endDate && r.endDate < r.startDate) { this.error = 'La data di fine è prima della prima scadenza'; return; }
    this.recurring.save(r, this.registerPast);
    await this.modalCtrl.dismiss({ saved: true });
  }

  async remove(): Promise<void> {
    if (!this.rule) return;
    const n = this.recurring.countGenerated(this.rule.id);
    const a = await this.alertCtrl.create({
      header: 'Eliminare la ricorrenza?',
      message: n ? `I ${n} movimenti già registrati restano. Le prossime scadenze non verranno più create.` : 'Le prossime scadenze non verranno più create.',
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Elimina', role: 'destructive' }],
    });
    await a.present();
    if ((await a.onDidDismiss()).role !== 'destructive') return;
    this.recurring.delete(this.rule.id);
    await this.modalCtrl.dismiss({ deleted: true });
  }

  close(): void { this.modalCtrl.dismiss(); }
}
