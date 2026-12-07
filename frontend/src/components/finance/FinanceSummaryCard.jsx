import { useMemo } from 'react';
import { fmt } from '../../utils/finance.ts';


export function FinanceSummaryCard({ transactions, accountBalances = [], balancesLoading, balancesError }) {
    const totalBalance = useMemo(
        () => accountBalances.reduce(
            (sum, account) => sum + Math.round(Number(account.balance) * 100),
            0
        ) / 100,
        [accountBalances]
    );

    return (
        <div className="card" style={{
            marginBottom: 20,
            padding: '18px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap'
        }}>
            <div>
                <div style={{
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '.07em',
                    color: 'var(--text-muted)',
                    marginBottom: 4
                }}>
                    Общий баланс
                </div>
                <div style={{
                    fontSize: 28,
                    fontWeight: 800,
                    color: totalBalance >= 0 ? 'var(--brand)' : '#ef4444',
                    fontFamily: 'JetBrains Mono, monospace',
                    letterSpacing: '-.02em'
                }}>
                    {balancesLoading
                        ? 'Загрузка…'
                        : balancesError
                            ? 'Нет данных'
                            : `${totalBalance >= 0 ? '+' : '−'}${fmt(Math.abs(totalBalance))} ₽`}
                </div>
                <div style={{fontSize: 12, color: 'var(--text-muted)', marginTop: 3}}>
                    {balancesError ?? 'По всем счетам · с учётом подтверждённых остатков'}
                </div>
            </div>
            <div style={{display: 'flex', gap: 24}}>
                {[
                    {
                        label: 'Доходы',
                        value: transactions
                            .filter(t => t.transfer_id == null && t.replenishment)
                            .reduce((sum, t) => sum + Number(t.amount), 0),
                        color: 'var(--brand)'
                    },
                    {
                        label: 'Расходы',
                        value: transactions
                            .filter(t => t.transfer_id == null && !t.replenishment)
                            .reduce((sum, t) => sum + Number(t.amount), 0),
                        color: '#ef4444'
                    },
                ].map(item => (
                    <div key={item.label} style={{textAlign: 'right'}}>
                        <div style={{
                            fontSize: 11,
                            color: 'var(--text-muted)',
                            fontWeight: 600,
                            marginBottom: 2
                        }}>{item.label}</div>
                        <div style={{
                            fontSize: 15,
                            fontWeight: 700,
                            color: item.color,
                            fontFamily: 'JetBrains Mono,monospace'
                        }}>
                            {fmt(item.value)} ₽
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
