import api from "../api";
import type { Page } from "../../types/common/page";
import type {
    Transfer,
    TransferCreate,
    TransferChange,
    TransferFilter,
} from "../../types/finances/transfer";

export async function getTransfers(
    params: TransferFilter = {}
): Promise<Page<Transfer>> {
    const response = await api.get("transfers/", { params });
    return response.data;
}

export async function getTransfer(id: number): Promise<Transfer> {
    const response = await api.get(`transfers/${id}/`);
    return response.data;
}

export async function createTransfer(
    payload: TransferCreate
): Promise<Transfer> {
    const response = await api.post("transfers/", payload);
    return response.data;
}

export async function updateTransfer(
    id: number,
    payload: TransferChange
): Promise<Transfer> {
    const response = await api.patch(`transfers/${id}/`, payload);
    return response.data;
}

export async function deleteTransfer(id: number): Promise<void> {
    await api.delete(`transfers/${id}/`);
}