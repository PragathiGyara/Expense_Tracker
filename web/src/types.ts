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
  /** The invoice it was saved from; items of one order share it. */
  invoiceId: number | null;
  /** Set when it was added as one of several items together (a group). */
  groupId: number | null;
  createdAt: string;
};

/** A transaction without bookkeeping fields, used by the form and recurring templates. */
export type TransactionDraft = Omit<Transaction, 'id' | 'createdAt' | 'invoiceId' | 'groupId'>;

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

/** One expense read from an invoice. Names are the user's own (or null). */
export type InvoiceLine = {
  item: string;
  amount: number;
  category: string | null;
  subcategory: string | null;
};

/** What was read from an invoice: a suggestion, not saved transactions. */
export type InvoiceReading = {
  isInvoice: boolean;
  merchant: string;
  /** YYYY-MM-DD, or null if the invoice shows none. */
  date: string | null;
  currency: string | null;
  total: number | null;
  paymentMode: string | null;
  lines: InvoiceLine[];
  notes: string;
};

export type Invoice = {
  id: number;
  /** The uploaded file's own name. */
  filename: string;
  /** The user's own name for it; empty if none. */
  name: string;
  contentType: string;
  sizeBytes: number;
  /** "uploaded" → "read" → "added", or "unreadable" if the PDF couldn't be read. */
  status: 'uploaded' | 'read' | 'added' | 'unreadable';
  createdAt: string;
  reading: InvoiceReading | null;
  addedCount: number;
  /** Transactions saved from this invoice; reviewing again edits these instead of adding new ones. */
  transactionIds: number[];
};
