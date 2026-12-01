export type Category = {
  name: string;
  subcategories: string[];
};

export type PaymentMode = {
  name: string;
  /** When true, the payment app picker is shown for this mode. */
  usesApp: boolean;
};

export type Settings = {
  categories: Category[];
  paymentModes: PaymentMode[];
  paymentApps: string[];
  accounts: string[];
};

export type Expense = {
  amount: number;
  /** Local date in YYYY-MM-DD format. */
  date: string;
  itemPurpose: string;
  category: string | null;
  subcategory: string | null;
  payee: string;
  mode: string | null;
  app: string | null;
  account: string | null;
};
