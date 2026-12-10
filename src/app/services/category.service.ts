import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { Category, CategoryType } from '../models/category.model';
import { DEFAULT_CATEGORIES } from '../core/categories.constants';
import { localChanges$ } from '../core/local-changes';
import { secureStore } from '../core/secure-store';

export const CATEGORIES_KEY = 'finanzai_custom_categories';

const CUSTOM_KEY = CATEGORIES_KEY;

/**
 * Categorie = predefinite + personalizzate.
 * Nell'archivio (cifrato) c'è un solo elenco con le personalizzate (`isCustom: true`) e le modifiche alle predefinite
 * (`isCustom: false`, stesso id della predefinita: nome, icona, colore, parole chiave, nascosta). Così backup e
 * ripristino restano compatibili con le versioni precedenti.
 */
@Injectable({ providedIn: 'root' })
export class CategoryService {
  private stored: Category[] = this.loadStored();
  private categories$ = new BehaviorSubject<Category[]>(this.compose());

  get categories()         { return this.categories$.asObservable(); }
  get all(): Category[]    { return this.categories$.value; }
  get custom(): Category[] { return this.all.filter(c => c.isCustom); }
  /** Elenco da salvare nei backup (personalizzate + modifiche alle predefinite). */
  get storedEntries(): Category[] { return this.stored; }

  /** Categorie selezionabili per un tipo (senza le nascoste, salvo `includeId` = quella già scelta). */
  getCategoriesByType(type: 'income' | 'expense', includeId?: string): Category[] {
    return this.all.filter(c => (c.type === type || c.type === 'both') && (!c.hidden || c.id === includeId));
  }

  /** Tutte, comprese le nascoste (per la pagina Categorie). */
  allByType(type: 'income' | 'expense'): Category[] {
    return this.all.filter(c => c.type === type || c.type === 'both');
  }

  getCategoryById(id: string | undefined): Category | undefined {
    return this.all.find(c => c.id === id);
  }

  addCategory(input: { name: string; emoji: string; type: CategoryType; color: string; keywords?: string[]; hidden?: boolean }): Category {
    const category: Category = {
      id:       `custom-${crypto.randomUUID()}`,
      name:     input.name.trim(),
      emoji:    input.emoji,
      type:     input.type,
      color:    input.color,
      keywords: input.keywords ?? [],
      hidden:   input.hidden || undefined,
      isCustom: true,
    };
    this.commit([...this.stored, category]);
    return category;
  }

  /** Aggiorna una personalizzata, oppure salva le modifiche a una predefinita (il tipo di una predefinita non cambia). */
  updateCategory(category: Category): void {
    const def = DEFAULT_CATEGORIES.find(d => d.id === category.id);
    let entry: Category;
    if (def) {
      entry = { ...def, name: category.name.trim() || def.name, emoji: category.emoji, color: category.color,
        keywords: category.keywords ?? def.keywords, hidden: category.hidden || undefined, isCustom: false };
    } else {
      entry = { ...category, name: category.name.trim(), hidden: category.hidden || undefined, isCustom: true };
    }
    delete entry.modified;
    const exists = this.stored.some(c => c.id === entry.id);
    this.commit(exists ? this.stored.map(c => c.id === entry.id ? entry : c) : [...this.stored, entry]);
  }

  setHidden(id: string, hidden: boolean): void {
    const cat = this.getCategoryById(id);
    if (cat) this.updateCategory({ ...cat, hidden });
  }

  /** Riporta una predefinita all'originale. */
  resetDefault(id: string): void {
    if (!this.isDefault(id)) return;
    this.commit(this.stored.filter(c => c.id !== id));
  }

  isDefault(id: string): boolean { return DEFAULT_CATEGORIES.some(d => d.id === id); }

  deleteCategory(id: string): void {
    if (this.isDefault(id)) return;
    this.commit(this.stored.filter(c => c.id !== id));
  }

  /** Aggiunge o aggiorna categorie personalizzate con id già definiti (importazione). */
  upsertCustom(list: Category[]): void {
    const byId = new Map(this.stored.map(c => [c.id, c]));
    list.forEach(c => byId.set(c.id, { ...c, isCustom: true }));
    this.commit([...byId.values()]);
  }

  /** Aggiunge solo le categorie che non esistono ancora (stesso id): quelle già presenti, anche modificate, restano. */
  addMissingCustom(list: Category[]): number {
    const byId = new Map(this.stored.map(c => [c.id, c]));
    const missing = list.filter(c => !byId.has(c.id));
    if (missing.length) this.commit([...byId.values(), ...missing.map(c => ({ ...c, isCustom: true }))]);
    return missing.length;
  }

  restoreCustom(entries: Category[]): void { this.commit(entries); }

  /** Applica le categorie arrivate dal server senza segnalarle come modifica locale. */
  applyRemote(entries: Category[]): void { this.commit(entries, false); }

  private compose(): Category[] {
    const byId = new Map(this.stored.map(c => [c.id, c]));
    const defaults = DEFAULT_CATEGORIES.map(d => {
      const o = byId.get(d.id);
      if (!o) return d;
      const keywords = o.keywords ?? d.keywords;
      const modified = o.name !== d.name || o.emoji !== d.emoji || o.color !== d.color
        || JSON.stringify(keywords) !== JSON.stringify(d.keywords);
      return { ...d, name: o.name || d.name, emoji: o.emoji || d.emoji, color: o.color || d.color,
        keywords, hidden: o.hidden || undefined, isCustom: false, modified };
    });
    return [...defaults, ...this.stored.filter(c => c.isCustom && !this.isDefault(c.id))];
  }

  private loadStored(): Category[] {
    try {
      const raw = secureStore.getItem(CUSTOM_KEY);
      const list = raw ? JSON.parse(raw) as Category[] : [];
      return Array.isArray(list) ? list : [];
    } catch { return []; }
  }

  private commit(entries: Category[], notify = true): void {
    this.stored = entries;
    secureStore.setItem(CUSTOM_KEY, JSON.stringify(entries));
    if (notify) localChanges$.next(CUSTOM_KEY);
    this.categories$.next(this.compose());
  }
}
