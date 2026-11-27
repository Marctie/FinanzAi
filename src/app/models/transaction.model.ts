export type TransactionType = 'income' | 'expense';

export type PaymentMethod = 'contanti' | 'carta-debito' | 'carta-credito' | 'bonifico' | 'altro';

export const PAYMENT_METHODS: { id: PaymentMethod; label: string; icon: string }[] = [
  { id: 'contanti',      label: 'Contanti',        icon: 'cash-outline' },
  { id: 'carta-debito',  label: 'Carta di debito',  icon: 'card-outline' },
  { id: 'carta-credito', label: 'Carta di credito',  icon: 'card-outline' },
  { id: 'bonifico',      label: 'Bonifico',         icon: 'swap-horizontal-outline' },
  { id: 'altro',         label: 'Altro',            icon: 'ellipsis-horizontal-outline' },
];

/** Spesa fatta in un'altra valuta: `amount` è il controvalore in euro, qui l'importo originale e il cambio. */
export interface OriginalAmount {
  amount: number;
  currency: string;
  /** Unità di valuta per 1 € (convenzione BCE). */
  rate: number;
  /** Data del cambio usato. */
  rateDate: string;
  /** true = cambio inserito a mano (es. quello applicato dalla carta). */
  manual?: boolean;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  /** Sempre in euro. */
  amount: number;
  currency: string;
  /** Solo per le spese in un'altra valuta. */
  original?: OriginalAmount;
  category: string;
  date: string;
  title: string;
  notes: string;
  paymentMethod?: PaymentMethod;
  isRecurring: boolean;
  recurringId: string | null;
  profileId: string;
}
