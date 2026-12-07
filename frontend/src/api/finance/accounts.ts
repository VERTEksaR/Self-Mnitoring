import api from "../api";
import type {
    Account,
    AccountBalance,
    AccountChange, AccountCreate,
    AccountFilter,
    AccountKnownBalanceSet,
    AccountSavings, AccountSavingsTrend,
    AccountSavingsTrendFilter
} from "../../types/finances/account";
import type {Page} from "../../types/common/page";

export async function getAccounts(params: AccountFilter = {}): Promise<Page<Account>> {
    const response = await api.get("accounts/", { params });
    return response.data;
}

export async function getAllAccounts(): Promise<Account[]> {
    const accounts: Account[] = [];
    let page = 1;

    while (true) {
        const result = await getAccounts({ page, size: 100 });
        accounts.push(...result.items);

        if (page >= result.pages) return accounts;

        page += 1;
    }
}

export async function getAccountsSavings(): Promise<AccountSavings[]> {
    const response = await api.get("accounts/savings/");
    return response.data;
}

export async function getAccountsSavingsTrend(params: AccountSavingsTrendFilter): Promise<AccountSavingsTrend[]> {
    const response = await api.get("accounts/savings/trend/", { params });
    return response.data;
}

export async function deleteAccount(account_id: number): Promise<void> {
    await api.delete(`accounts/${account_id}/`);
}

export async function createAccount(payload: AccountCreate): Promise<Account> {
    const response = await api.post("accounts/", payload);
    return response.data;
}

export async function updateAccount(account_id: number, payload: AccountChange): Promise<Account> {
    const result = await api.patch(`accounts/${account_id}/`, payload);
    return result.data;
}

export async function getAccountBalances(checkDate: string): Promise<AccountBalance[]> {
    const response = await api.get("accounts/balances-at-date/", {
        params: { check_date: checkDate },
    });
    return response.data;
}

export async function setAccountKnownBalance(accountId: number, payload: AccountKnownBalanceSet): Promise<Account> {
    const response = await api.patch(`accounts/${accountId}/known-balance/`, payload);
    return response.data;
}