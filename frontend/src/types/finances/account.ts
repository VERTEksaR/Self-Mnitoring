export interface Account {
    id: number;
    name: string;
    user_id: number;
    account_type: "Обычный" | "Накопительный" | "Инвестиционный";
    goal_amount?: string | null;
    bank_id: number | null;
    known_balance: string | null;
    known_balance_date: string | null;
}

export interface AccountCreate {
    name: string;
    account_type: "Обычный" | "Накопительный" | "Инвестиционный";
    goal_amount?: number | null;
    bank_id?: number | null
}

export interface AccountChange {
    name?: string;
    account_type?: "Обычный" | "Накопительный" | "Инвестиционный";
    goal_amount?: number | null;
    bank_id?: number | null;
}

export interface AccountFilter {
    name?: string;
    page?: number;
    size?: number;
}

export interface AccountSavings {
    account_id: number;
    account_name: string;
    balance: number;
}

export interface AccountSavingsTrend {
    month: string;
    net: number;
}

export interface AccountSavingsTrendFilter {
    months: number;
}

export interface AccountBalance {
    account_id: number;
    account_name: string;
    balance: string;
}

export interface AccountKnownBalanceSet {
    known_balance: string;
}
