export type User = { id: number; name: string; username: string };
export type Household = { id: number; name: string; members: User[] };

export type AccountType =
  | "corrente"
  | "poupanca"
  | "carteira"
  | "investimento"
  | "cartao_credito"
  | "outro";

export type Account = {
  id: number;
  name: string;
  type: AccountType;
  initial_balance: number;
  color: string;
  archived: boolean;
  balance: number;
};

export type CategoryKind = "receita" | "despesa";
export type Category = { id: number; name: string; kind: CategoryKind; color: string };

export type TxType = "receita" | "despesa" | "transferencia";

export type Transaction = {
  id: number;
  user_id: number | null;
  type: TxType;
  description: string;
  amount: number;
  date: string;
  paid: boolean;
  account_id: number;
  destination_account_id: number | null;
  category_id: number | null;
  notes: string | null;
  recurring_id?: number | null;
  installment_group: string | null;
  installment_number: number | null;
  installment_total: number | null;
};

export type TransactionInput = {
  type: TxType;
  description: string;
  amount: number;
  date: string;
  paid: boolean;
  account_id: number;
  destination_account_id: number | null;
  category_id: number | null;
  notes: string | null;
  installments?: number;
};

export type RecurringItem = {
  id: number;
  type: CategoryKind;
  description: string;
  amount: number;
  day: number;
  account_id: number;
  category_id: number | null;
  active: boolean;
};

export type BudgetRow = {
  category_id: number;
  name: string;
  color: string;
  budget: number;
  spent: number;
};

export type Dashboard = {
  month: string;
  income: { realized: number; planned: number };
  expense: { realized: number; planned: number };
  result_realized: number;
  result_planned: number;
  savings_rate: number | null;
  total_balance: number;
  assets: number;
  liabilities: number;
  net_worth: number;
  budget_total: number;
  expenses_by_category: { category_id: number | null; name: string; color: string; amount: number }[];
  history: { month: string; income: number; expense: number }[];
  pending: Transaction[];
};

export const ACCOUNT_TYPES: Record<AccountType, string> = {
  corrente: "Conta corrente",
  poupanca: "Poupança",
  carteira: "Carteira",
  investimento: "Investimento",
  cartao_credito: "Cartão de crédito",
  outro: "Outro",
};

export const PALETTE = [
  "#6366f1", "#8b5cf6", "#ec4899", "#ef4444", "#f97316", "#f59e0b",
  "#10b981", "#14b8a6", "#06b6d4", "#3b82f6", "#78716c", "#64748b",
];
