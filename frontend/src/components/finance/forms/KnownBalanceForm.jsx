import { useState } from 'react';
import { setAccountKnownBalance } from '../../../api/finance/accounts.ts';
import { extractErrorMessage } from '../../../utils/errors.ts';
import { FormError } from '../../FormError.jsx';

export function KnownBalanceForm({ account, onSaved }) {
    const [amount, setAmount] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);

    const today = new Intl.DateTimeFormat('ru-RU', {
        timeZone: 'Europe/Moscow',
    }).format(new Date());

    const handleSubmit = async e => {
        e.preventDefault();
        if (saving) return;

        if (!amount.trim()) {
            setError('Введите фактический остаток');
            return;
        }

        setSaving(true);
        setError(null);

        try {
            const updated = await setAccountKnownBalance(account.id, {
                known_balance: amount,
            });

            onSaved(updated);
            setAmount('');
        } catch (err) {
            setError(
                extractErrorMessage(err, 'Не удалось подтвердить остаток')
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={handleSubmit}>
            <fieldset
                disabled={saving}
                style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
            >
                <div className="form-group">
                    <label className="form-label" htmlFor="known-balance">
                        Известный остаток на сегодня, {today}
                    </label>

                    <input
                        id="known-balance"
                        className="input"
                        type="number"
                        step="0.01"
                        value={amount}
                        onChange={e => setAmount(e.target.value)}
                        placeholder="Фактическая сумма на счёте"
                        required
                    />
                </div>

                {account.known_balance != null && (
                    <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        Подтверждено: {account.known_balance} ₽
                        {' '}на {account.known_balance_date
                            ?.split('-').reverse().join('.')}
                    </p>
                )}

                <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Сумма включает операции по сегодняшний день.
                    Новое подтверждение заменит предыдущее.
                    Операции, добавленные позже сегодняшним числом,
                    считаются уже включёнными в эту сумму.
                </p>

                <FormError>{error}</FormError>

                <button type="submit" className="btn btn-primary">
                    {saving ? 'Сохранение…' : 'Подтвердить остаток'}
                </button>
            </fieldset>
        </form>
    );
}