import { Component, Input, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ModalController } from '@ionic/angular';
import { Category, CategoryType } from '../../models/category.model';

/** Icone proposte, raggruppate per tema. Si può anche scrivere un'emoji qualsiasi. */
export const EMOJI_CHOICES = [
  '🛒', '🍽️', '☕', '🍕', '🍺', '🥗', '🚗', '⛽', '🚆', '🚕', '✈️', '🏨',
  '🏠', '💡', '🔥', '💧', '📶', '📱', '💻', '🎮', '📺', '🎬', '🎵', '📚',
  '🎓', '💊', '🏥', '🦷', '💇', '🏋️', '⚽', '🐾', '👶', '👕', '👟', '🛍️',
  '🎁', '💍', '🧾', '🏦', '💳', '💸', '💼', '📈', '💰', '↩️', '🔧', '🧹',
  '🚬', '🎲', '🌴', '⛱️', '🎉', '❤️', '⭐', '📦',
];

export const COLOR_CHOICES = [
  '#e67e22', '#e74c3c', '#c0392b', '#e91e63', '#9b59b6', '#673ab7',
  '#3f51b5', '#3498db', '#00bcd4', '#1abc9c', '#27ae60', '#8bc34a',
  '#cddc39', '#f1c40f', '#f39c12', '#ff5722', '#795548', '#607d8b',
];

export interface CategoryUsage { count: number; total: number; }

@Component({
  selector: 'app-category-form',
  templateUrl: './category-form.component.html',
  styleUrls: ['./category-form.component.scss'],
  standalone: false,
})
export class CategoryFormComponent implements OnInit {
  @Input() category?: Category;
  /** true = categoria predefinita (il tipo non cambia, non si elimina ma si può ripristinare). */
  @Input() isDefault = false;
  @Input() usage?: CategoryUsage;
  @Input() initialType: CategoryType = 'expense';
  form!: FormGroup;
  emojiChoices = EMOJI_CHOICES;
  colorChoices = COLOR_CHOICES;

  constructor(private fb: FormBuilder, private modalCtrl: ModalController) {}

  ngOnInit(): void {
    const c = this.category;
    this.form = this.fb.group({
      name:     [c?.name ?? '', [Validators.required, Validators.maxLength(30)]],
      type:     [c?.type ?? this.initialType, Validators.required],
      emoji:    [c?.emoji ?? this.emojiChoices[0], Validators.required],
      color:    [c?.color ?? this.colorChoices[0], Validators.required],
      keywords: [(c?.keywords ?? []).join(', ')],
      hidden:   [!!c?.hidden],
    });
  }

  get isEdit(): boolean { return !!this.category; }
  get customEmoji(): boolean { return !this.emojiChoices.includes(this.form.get('emoji')!.value); }
  get customColor(): boolean { return !this.colorChoices.includes(this.form.get('color')!.value); }

  setType(type: CategoryType): void { this.form.get('type')!.setValue(type); }
  setEmoji(emoji: string): void     { this.form.get('emoji')!.setValue(emoji); }
  setColor(color: string): void     { this.form.get('color')!.setValue(color); }

  /** Emoji scritta a mano: si tiene solo il primo simbolo (anche se composto, es. bandiere). */
  onEmojiInput(ev: Event): void {
    const v = String((ev as CustomEvent).detail?.value ?? '').trim();
    if (!v) return;
    const seg = (Intl as any).Segmenter;
    const first = seg ? [...new seg('it', { granularity: 'grapheme' }).segment(v)][0]?.segment : [...v][0];
    if (first) this.setEmoji(first);
  }

  onColorInput(ev: Event): void { this.setColor((ev.target as HTMLInputElement).value); }

  save(): void {
    if (this.form.invalid) return;
    const v = this.form.value;
    const keywords = String(v.keywords ?? '').split(',').map((k: string) => k.trim().toLowerCase()).filter(Boolean);
    this.modalCtrl.dismiss({
      value: { name: v.name.trim(), type: v.type, emoji: v.emoji, color: v.color, keywords: [...new Set(keywords)], hidden: !!v.hidden },
    });
  }

  merge(): void   { this.modalCtrl.dismiss({ merge: this.category!.id }); }
  reset(): void   { this.modalCtrl.dismiss({ reset: this.category!.id }); }
  delete(): void  { this.modalCtrl.dismiss({ delete: this.category!.id }); }
  showTransactions(): void { this.modalCtrl.dismiss({ show: this.category!.id }); }
  dismiss(): void { this.modalCtrl.dismiss(); }
}
