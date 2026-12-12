/** "sent" / "received": money given to or received from family and friends. It moves account balances but
 * counts as neither spending nor income. */
export type TransactionType = 'expense' | 'income' | 'transfer' | 'sent' | 'received';
export type CategoryKind = 'expense' | 'income';

export type Category = {
  name: string;
  kind: CategoryKind;
  subcategories: string[];
};

export type PaymentMode = {
  name: string;
  /** When true, the payment app picker is shown for this mode. */
  usesApp: boolean;
};

export type Preferences = {
  currencySymbol: string;
  /** Salary arrives on the last day of the month, so each month starts on the previous month's last day. */
  salaryAtMonthEnd: boolean;
};

export type Settings = {
  categories: Category[];
  /** Frequently used item/purpose names, offered as quick picks. */
  items: string[];
  /** People or merchants paid for expenses, offered as quick picks under Payee. */
  payees: string[];
  /** Family and friends money is sent to or received from, offered as quick picks. */
  people: string[];
  /** Who income is received from (employer, clients…), offered as quick picks. */
  incomeSources: string[];
  paymentModes: PaymentMode[];
  paymentApps: string[];
  preferences: Preferences;
};

export type Account = {
  name: string;
  openingBalance: number;
  /** True once the user has chosen an opening balance (even ₹0), so we stop asking. */
  openingBalanceSet?: boolean;
};

export type Transaction = {
  id: string;
  type: TransactionType;
  amount: number;
  /** Local date, YYYY-MM-DD. */
  date: string;
  category: string | null;
  subcategory: string | null;
  itemPurpose: string;
  payee: string;
  mode: string | null;
  app: string | null;
  /** Expense: paid from. Income: received into. Transfer: from. */
  account: string | null;
  /** Transfer only: destination account. */
  toAccount: string | null;
  createdAt: string;
};

/** A transaction without bookkeeping fields, used by the form and recurring templates. */
export type TransactionDraft = Omit<Transaction, 'id' | 'createdAt'>;

export type Budget = {
  category: string;
  monthlyLimit: number;
};

export type Goal = {
  id: string;
  name: string;
  target: number;
  saved: number;
};

export type Frequency = 'weekly' | 'monthly';

export type Recurring = {
  id: string;
  frequency: Frequency;
  /** Next date this transaction is due, YYYY-MM-DD. */
  nextDate: string;
  template: Omit<TransactionDraft, 'date'>;
};

export type AppData = {
  settings: Settings;
  accounts: Account[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: Goal[];
  recurring: Recurring[];
};
