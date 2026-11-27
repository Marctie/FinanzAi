export type CategoryType = 'income' | 'expense' | 'both';

export interface Category {
  id: string;
  name: string;
  emoji: string;
  type: CategoryType;
  color: string;
  keywords: string[];
  isCustom: boolean;
  /** Nascosta nella scelta della categoria (i movimenti già registrati restano). */
  hidden?: boolean;
  /** Solo per le predefinite: true se l'utente ha cambiato nome, icona, colore o parole chiave. */
  modified?: boolean;
}
