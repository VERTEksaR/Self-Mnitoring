export interface Transfer {
    id: number;
    user_id: number;
    source_account_id: number;
    target_account_id: number;
    amount: string;
    transfer_date: string;
    destination: string | null;
}

export interface TransferCreate {
    source_account_id: number;
    target_account_id: number;
    amount: string;
    transfer_date: string;
    destination?: string | null;
}

export type TransferChange = Partial<TransferCreate>;

export interface TransferFilter {
    page?: number;
    size?: number;
    account_id?: number;
    date_from?: string;
    date_to?: string;
}