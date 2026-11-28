import { useEffect, useState } from 'react';
import { createTransaction, updateTransaction } from "../../../api/finance/transactions.ts";
import { getCategories } from "../../../api/finance/categories.ts";
import { getAccounts } from "../../../api/finance/accounts.ts";
import { TransactionForm } from '../forms/TransactionForm.jsx';
import {extractErrorMessage} from "../../../utils/errors.ts";
import {createTransfer} from '../../../api/finance/transfers.ts';

const fmt = (amount) =>
    Number(amount).toLocaleString('ru-RU', { minimumFractionDigits: 0, maximumFractionDigits: 2 });


export function AddTransactionModel({ onClose, onSaved, onTransferSaved }) {
    const [categories, setCategories] = useState([]);
    const [categoryId, setCategoryId] = useState('');
    const [accounts, setAccounts] = useState([]);
    const [accountId, setAccountId] = useState('');
    const [error, setError] = useState(null);
    const [form, setForm] = useState({
        amount: '', destination: '', replenishment: false,
        transaction_date: '', cashback: '',
    });
    const [isTransfer, setIsTransfer] = useState(false);
    const [targetAccountId, setTargetAccountId] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        getAccounts().then(res => setAccounts(res.items ?? []));
        getCategories().then(res => setCategories(res.items ?? []));
    }, []);

    useEffect(() => {
        const onEsc = (e) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onEsc);
        return () => window.removeEventListener('keydown', onEsc);
    }, [onClose]);

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (saving) return;

        setError(null);

        if (isTransfer) {
            if (!accountId || !targetAccountId) {
                setError('Выберите оба счёта');
                return;
            }

            if (String(accountId) === String(targetAccountId)) {
                setError('Счета списания и зачисления должны различаться');
                return;
            }
        }

        setSaving(true);

        try {
            if (isTransfer) {
                await createTransfer({
                    source_account_id: Number(accountId),
                    target_account_id: Number(targetAccountId),
                    amount: String(form.amount),
                    transfer_date: form.transaction_date,
                    destination: form.destination.trim() || null,
                });
            } else {
                const transaction = await createTransaction({
                    ...form,
                    amount: Number(form.amount),
                    cashback: Number(form.cashback),
                    account_id: Number(accountId),
                    category_id: Number(categoryId),
                });

                onSaved(transaction);
            }
        } catch (err) {
            setError(extractErrorMessage(err, 'Не удалось сохранить операцию'));
            setSaving(false);
            return;
        }

        onClose();

        if (isTransfer) {
            await onTransferSaved();
        }
    };

    return (
        <TransactionForm
            form={form} setForm={setForm}
            accounts={accounts} categories={categories}
            accountId={accountId} categoryId={categoryId}
            setAccountId={setAccountId} setCategoryId={setCategoryId}
            onSubmit={handleSubmit} onClose={onClose} error={error}
            allowTransfer isTransfer={isTransfer} setIsTransfer={setIsTransfer}
            targetAccountId={targetAccountId} setTargetAccountId={setTargetAccountId}
            saving={saving}
        />
    );
}


export function EditTransactionModel({ transaction, onClose, onSaved }) {
    const [categories, setCategories] = useState([]);
    const [categoryId, setCategoryId] = useState(transaction.category_id);
    const [accounts, setAccounts] = useState([]);
    const [accountId, setAccountId] = useState(transaction.account_id);
    const [error, setError] = useState(null);
    const [form, setForm] = useState({
        amount: transaction.amount,
        destination: transaction.destination,
        replenishment: transaction.replenishment,
        transaction_date: transaction.transaction_date,
        cashback: transaction.cashback,
    });

    useEffect(() => {
        getAccounts().then(res => setAccounts(res.items ?? []));
        getCategories().then(res => setCategories(res.items ?? []));
    }, []);

    const handleSubmit = async (e) => {
        e.preventDefault();

        setError(null);
        try {
            const res = await updateTransaction(transaction.id, {
                ...form,
                amount: Number(form.amount),
                cashback: Number(form.cashback),
                account_id: Number(accountId),
                category_id: Number(categoryId),
            });
            onSaved(res);
            onClose();
        } catch (err) {
            setError(extractErrorMessage(err, 'Не удалось сохранить транзакцию'));
        }
    };

    return (
        <TransactionForm
            form={form} setForm={setForm}
            accounts={accounts} categories={categories}
            accountId={accountId} categoryId={categoryId}
            setAccountId={setAccountId} setCategoryId={setCategoryId}
            onSubmit={handleSubmit} onClose={onClose} error={error}
        />
    );
}


export function TransactionModel({ transaction, onClose, onDelete, onEdit, categoriesMap = {}, accountsMap = {} }) {
    const isIncome = transaction.replenishment;

    useEffect(() => {
        const onEsc = (e) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onEsc);
        return () => window.removeEventListener('keydown', onEsc);
    }, [onClose]);

    return (
        <div className="overlay" onClick={onClose}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <span className="modal-title">Детали транзакции</span>
                    <button className="btn btn-ghost btn-icon" onClick={onClose}>✕</button>
                </div>

                <div className="modal-body">
                    <p>
                        <strong>Сумма:</strong>
                        <span className={`amount ${isIncome ? 'amount-income' : 'amount-expense'}`}>
                            {isIncome ? '+' : '−'}{fmt(transaction.amount)} ₽
                        </span>
                    </p>
                    {transaction.cashback > 0 && (
                        <p>
                            <strong>Кэшбэк:</strong>
                            <span className="amount amount-cashback">+{fmt(transaction.cashback)} ₽</span>
                        </p>
                    )}
                    <p><strong>Счёт:</strong> {accountsMap[transaction.account_id] ?? '—'}</p>
                    <p><strong>Категория:</strong> {categoriesMap[transaction.category_id] ?? '—'}</p>
                    {transaction.destination && (
                        <p><strong>Описание:</strong> {transaction.destination}</p>
                    )}
                    <p><strong>Дата:</strong> {transaction.transaction_date}</p>
                    <p>
                        <strong>Тип:</strong>{' '}
                        <span className={`badge ${isIncome ? 'badge-income' : 'badge-expense'}`}>
                            {isIncome ? 'Доход' : 'Расход'}
                        </span>
                    </p>
                </div>

                <div className="modal-actions">
                    <button className="btn btn-danger" onClick={() => onDelete(transaction.id)}>
                        Удалить
                    </button>
                    <button className="btn btn-secondary" onClick={() => onEdit(transaction)}>
                        Изменить
                    </button>
                    <button className="btn btn-primary" onClick={onClose}>
                        Закрыть
                    </button>
                </div>
            </div>
        </div>
    );
}
