import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController, ModalController, ToastController } from '@ionic/angular';
import { CategoryService } from './category.service';
import { StorageService } from './storage.service';
import { Category } from '../models/category.model';
import { CategoryFormComponent, CategoryUsage } from '../components/category-form/category-form.component';

/** Flussi di creazione/modifica/unione/eliminazione delle categorie (usati da Categorie e dalla scheda di dettaglio). */
@Injectable({ providedIn: 'root' })
export class CategoryEditorService {
  constructor(
    private categories: CategoryService,
    private storage: StorageService,
    private modalCtrl: ModalController,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
    private router: Router,
  ) {}

  usage(id: string): CategoryUsage {
    let count = 0, total = 0;
    for (const t of this.storage.transactionsSnapshot) if (t.category === id) { count++; total += t.amount; }
    return { count, total: Math.round(total * 100) / 100 };
  }

  async create(type: 'income' | 'expense' = 'expense'): Promise<Category | undefined> {
    const modal = await this.modalCtrl.create({
      component: CategoryFormComponent,
      componentProps: { category: undefined, initialType: type },
      breakpoints: [0, 0.9, 1], initialBreakpoint: 0.9,
    });
    await modal.present();
    const { data } = await modal.onWillDismiss();
    if (!data?.value) return undefined;
    const cat = this.categories.addCategory(data.value);
    this.toast(`Categoria "${cat.name}" creata`);
    return cat;
  }

  /** Apre il modulo di modifica e applica la scelta (salva, unisci, ripristina, elimina, mostra movimenti). */
  async edit(category: Category): Promise<void> {
    const isDefault = this.categories.isDefault(category.id);
    const modal = await this.modalCtrl.create({
      component: CategoryFormComponent,
      componentProps: { category, isDefault, usage: this.usage(category.id) },
      breakpoints: [0, 0.9, 1], initialBreakpoint: 0.9,
    });
    await modal.present();
    const { data } = await modal.onWillDismiss();
    if (!data) return;
    if (data.value) {
      this.categories.updateCategory({ ...category, ...data.value, type: isDefault ? category.type : data.value.type });
      this.toast('Categoria salvata');
    } else if (data.merge) {
      await this.merge(category);
    } else if (data.reset) {
      this.categories.resetDefault(category.id);
      this.toast(`"${this.categories.getCategoryById(category.id)?.name}" ripristinata`);
    } else if (data.delete) {
      await this.remove(category);
    } else if (data.show) {
      this.router.navigate(['/tabs/transactions'], { queryParams: { category: category.id, month: '' } });
    }
  }

  /** Sposta tutti i movimenti in un'altra categoria; poi elimina (personalizzata) o nasconde (predefinita) l'origine. */
  async merge(source: Category): Promise<void> {
    const type = source.type === 'income' ? 'income' : 'expense';
    const targets = this.categories.getCategoriesByType(type).filter(c => c.id !== source.id);
    const target = await this.pickCategory(`Unisci "${source.name}" in…`, targets,
      'I movimenti e il budget passano alla categoria scelta.');
    if (!target) return;
    const { count } = this.usage(source.id);
    const ok = await this.confirm('Unire le categorie?',
      `${count} moviment${count === 1 ? 'o passa' : 'i passano'} da "${source.name}" a "${target.name}". ` +
      (this.categories.isDefault(source.id) ? `"${source.name}" verrà nascosta.` : `"${source.name}" verrà eliminata.`), 'Unisci');
    if (!ok) return;
    this.storage.reassignCategory(source.id, target.id);
    if (this.categories.isDefault(source.id)) this.categories.setHidden(source.id, true);
    else this.categories.deleteCategory(source.id);
    this.toast(`Unita in "${target.name}"`);
  }

  async remove(category: Category): Promise<void> {
    const { count } = this.usage(category.id);
    if (count) {
      const type = category.type === 'income' ? 'income' : 'expense';
      const fallback = type === 'expense' ? 'altro-uscita' : 'altro-entrata';
      const targets = this.categories.getCategoriesByType(type).filter(c => c.id !== category.id);
      const target = await this.pickCategory(`Dove sposto i ${count} movimenti?`, targets,
        `"${category.name}" contiene dei movimenti: scegli la categoria in cui spostarli.`, fallback);
      if (!target) return;
      this.storage.reassignCategory(category.id, target.id);
    } else {
      const ok = await this.confirm('Eliminare la categoria?', `"${category.name}" verrà eliminata.`, 'Elimina');
      if (!ok) return;
    }
    this.categories.deleteCategory(category.id);
    this.toast('Categoria eliminata');
  }

  private async pickCategory(header: string, list: Category[], message: string, preselect?: string): Promise<Category | undefined> {
    const alert = await this.alertCtrl.create({
      header, message, cssClass: 'category-pick-alert',
      inputs: list.map(c => ({ type: 'radio' as const, label: `${c.emoji}  ${c.name}`, value: c.id, checked: c.id === preselect })),
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: 'Continua', role: 'confirm' }],
    });
    await alert.present();
    const { role, data } = await alert.onDidDismiss();
    return role === 'confirm' && data?.values ? list.find(c => c.id === data.values) : undefined;
  }

  private async confirm(header: string, message: string, okText: string): Promise<boolean> {
    const alert = await this.alertCtrl.create({
      header, message,
      buttons: [{ text: 'Annulla', role: 'cancel' }, { text: okText, role: 'confirm' }],
    });
    await alert.present();
    return (await alert.onDidDismiss()).role === 'confirm';
  }

  private async toast(message: string): Promise<void> {
    const t = await this.toastCtrl.create({ message, duration: 1800, position: 'top' });
    await t.present();
  }
}
