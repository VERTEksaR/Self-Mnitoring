import { useEffect, useRef, useState } from 'react';
import { getTransfer, updateTransfer, deleteTransfer } from '../../../api/finance/transfers.ts';
import { getAccounts } from '../../../api/finance/accounts.ts';
import { extractErrorMessage } from '../../../utils/errors.ts';
import { FormError } from '../../FormError.jsx';

const fmt = amount =>
    Number(amount).toLocaleString('ru-RU', {
        maximumFractionDigits: 2,
    });

export function TransferModel({
    transferId,
    accountsMap = {},
    onClose,
    onChanged,
}) {
    const [transfer, setTransfer] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [attempt, setAttempt] = useState(0);
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState(null);
    const [accounts, setAccounts] = useState([]);
    const requestPending = useRef(false);

    const close = () => {
        if (!requestPending.current) onClose();
    };

    const startEditing = () => {
        setForm({
            source_account_id: String(transfer.source_account_id),
            target_account_id: String(transfer.target_account_id),
            amount: String(transfer.amount),
            transfer_date: transfer.transfer_date,
            destination: transfer.destination ?? '',
        });
        setError(null);
        setEditing(true);
    };

    const handleSave = async e => {
        e.preventDefault();
        if (requestPending.current) return;
        if (!form.source_account_id || !form.target_account_id ||
            form.source_account_id === form.target_account_id) {
            setError('Выберите два разных счёта');
            return;
        }
        requestPending.current = true;
        setSaving(true);
        setError(null);
        try {
            await updateTransfer(transferId, {
                ...form,
                source_account_id: Number(form.source_account_id),
                target_account_id: Number(form.target_account_id),
                destination: form.destination.trim() || null,
            });
        } catch (err) {
            setError(extractErrorMessage(err, 'Не удалось изменить перевод'));
            requestPending.current = false;
            setSaving(false);
            return;
        }
        requestPending.current = false;
        onClose();
        await onChanged();
    };

    const handleDelete = async () => {
        if (requestPending.current || !window.confirm('Удалить перевод и оба его движения?')) return;
        requestPending.current = true;
        setSaving(true);
        setError(null);
        try {
            await deleteTransfer(transferId);
        } catch (err) {
            setError(extractErrorMessage(err, 'Не удалось удалить перевод'));
            requestPending.current = false;
            setSaving(false);
            return;
        }
        requestPending.current = false;
        onClose();
        await onChanged();
    };

    useEffect(() => {
        let cancelled = false;

        setLoading(true);
        setError(null);
        setTransfer(null);

        const loadAccounts = async () => {
            const items = [];
            let page = 1;
            while (true) {
                const result = await getAccounts({ page, size: 100 });
                items.push(...result.items);
                if (page >= result.pages) return items;
                page += 1;
            }
        };

        Promise.all([getTransfer(transferId), loadAccounts()])
            .then(([result, accountItems]) => {
                if (!cancelled) {
                    setTransfer(result);
                    setAccounts(accountItems);
                }
            })
            .catch(err => {
                if (!cancelled) {
                    setError(
                        extractErrorMessage(err, 'Не удалось загрузить перевод')
                    );
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [transferId, attempt]);

    useEffect(() => {
        const handleKeyDown = e => {
            if (e.key === 'Escape' && !requestPending.current) onClose();
        };

        window.addEventListener('keydown', handleKeyDown);

        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [onClose]);

    return (
        <div className="overlay" onClick={close}>
            <div
                className="modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="transfer-modal-title"
                onClick={e => e.stopPropagation()}
            >
                <div className="modal-header">
                    <span
                        id="transfer-modal-title"
                        className="modal-title"
                    >
                        Перевод между счетами
                    </span>

                    <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={close}
                        disabled={saving}
                        aria-label="Закрыть"
                    >
                        ✕
                    </button>
                </div>

                <div className="modal-body">
                    {loading && <p role="status">Загрузка…</p>}

                    <FormError>{error}</FormError>

                    {!loading && error && !transfer && (
                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => setAttempt(value => value + 1)}
                        >
                            Повторить загрузку
                        </button>
                    )}

                    {!loading && transfer && !editing && (
                        <>
                            <p>
                                <strong>Со счёта:</strong>{' '}
                                {accounts.find(a => a.id === transfer.source_account_id)?.name
                                    ?? accountsMap[transfer.source_account_id]
                                    ?? `Счёт №${transfer.source_account_id}`}
                            </p>

                            <p>
                                <strong>На счёт:</strong>{' '}
                                {accounts.find(a => a.id === transfer.target_account_id)?.name
                                    ?? accountsMap[transfer.target_account_id]
                                    ?? `Счёт №${transfer.target_account_id}`}
                            </p>

                            <p>
                                <strong>Сумма:</strong>{' '}
                                {fmt(transfer.amount)} ₽
                            </p>

                            <p>
                                <strong>Дата:</strong>{' '}
                                {new Date(
                                    `${transfer.transfer_date}T00:00:00`
                                ).toLocaleDateString('ru-RU')}
                            </p>

                            {transfer.destination && (
                                <p>
                                    <strong>Описание:</strong>{' '}
                                    {transfer.destination}
                                </p>
                            )}
                        </>
                    )}
                    {editing && form && (
                        <form id="edit-transfer-form" className="form" onSubmit={handleSave}>
                            <fieldset disabled={saving} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
                                <div className="form-group">
                                    <label className="form-label" htmlFor="edit-transfer-source">Счёт списания</label>
                                    <select id="edit-transfer-source" className="select" required
                                        value={form.source_account_id}
                                        onChange={e => {
                                            const id = e.target.value;
                                            setForm(previous => ({ ...previous, source_account_id: id,
                                                target_account_id: previous.target_account_id === id ? '' : previous.target_account_id }));
                                        }}>
                                        <option value="">Выберите счёт</option>
                                        {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                                    </select>
                                </div>
                                <div className="form-group">
                                    <label className="form-label" htmlFor="edit-transfer-target">Счёт зачисления</label>
                                    <select id="edit-transfer-target" className="select" required
                                        value={form.target_account_id}
                                        onChange={e => setForm(previous => ({ ...previous, target_account_id: e.target.value }))}>
                                        <option value="">Выберите счёт</option>
                                        {accounts.filter(a => String(a.id) !== form.source_account_id)
                                            .map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                                    </select>
                                </div>
                                <div className="form-group">
                                    <label className="form-label" htmlFor="edit-transfer-amount">Сумма (₽)</label>
                                    <input id="edit-transfer-amount" className="input" type="number" min="0.01" step="0.01" required
                                        value={form.amount} onChange={e => setForm(previous => ({ ...previous, amount: e.target.value }))} />
                                </div>
                                <div className="form-group">
                                    <label className="form-label" htmlFor="edit-transfer-date">Дата</label>
                                    <input id="edit-transfer-date" className="input" type="date" required
                                        value={form.transfer_date} onChange={e => setForm(previous => ({ ...previous, transfer_date: e.target.value }))} />
                                </div>
                                <div className="form-group">
                                    <label className="form-label" htmlFor="edit-transfer-description">Описание</label>
                                    <input id="edit-transfer-description" className="input" type="text"
                                        value={form.destination} onChange={e => setForm(previous => ({ ...previous, destination: e.target.value }))} />
                                </div>
                            </fieldset>
                        </form>
                    )}
                </div>

                <div className="modal-actions">
                    {!loading && transfer && (editing ? (
                        <>
                            <button type="submit" form="edit-transfer-form" className="btn btn-primary" disabled={saving}>
                                {saving ? 'Сохранение…' : 'Сохранить'}
                            </button>
                            <button type="button" className="btn btn-secondary" disabled={saving}
                                onClick={() => { setEditing(false); setError(null); }}>Отмена</button>
                        </>
                    ) : (
                        <>
                            <button type="button" className="btn btn-secondary" onClick={startEditing} disabled={saving}>Изменить</button>
                            <button type="button" className="btn btn-danger" onClick={handleDelete} disabled={saving}>
                                {saving ? 'Удаление…' : 'Удалить'}
                            </button>
                        </>
                    ))}
                    <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={close}
                        disabled={saving}
                    >
                        Закрыть
                    </button>
                </div>
            </div>
        </div>
    );
}
