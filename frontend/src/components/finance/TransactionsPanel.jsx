import { useMemo, useState, useLayoutEffect, useRef } from 'react';
import { TransactionItem } from './items/TransactionItem.jsx';
import { EmptyHint } from '../EmptyHint.jsx';
import { dateLabel, daysAgoStr, groupByDate, PERIODS, todayStr, TX_LIMITS } from '../../utils/finance.ts';
import { TransferItem } from './items/TransferItem.jsx';


export function TransactionsPanel({ transactions, categoriesMap, accountsMap, selectedTransaction, onSelect, onAdd, onSelectTransfer }) {
    const [txLimit, setTxLimit] = useState(25);
    const [periodFilter, setPeriodFilter] = useState('all');

    const panelRef = useRef(null);
    const headerRef = useRef(null);
    const [panelHeight, setPanelHeight] = useState(null);

    const historyItems = useMemo(() => {
        const ordinary = [];
        const transfers = new Map();

        for (const transaction of transactions) {
            if (transaction.transfer_id == null) {
                ordinary.push(transaction);
                continue;
            }

            const transferId = transaction.transfer_id;

            if (!transfers.has(transferId)) {
                transfers.set(transferId, {
                    ...transaction,
                    isTransfer: true,
                    source_account_id: null,
                    target_account_id: null,
                });
            }

            const item = transfers.get(transferId);

            if (transaction.replenishment) {
                item.target_account_id = transaction.account_id;
            } else {
                item.source_account_id = transaction.account_id;
            }
        }

        return [...ordinary, ...transfers.values()];
    }, [transactions]);

    const sortedTransactions = useMemo(
        () => [...historyItems].sort((a, b) => {
        if (!a.transaction_date) return 1;
        if (!b.transaction_date) return -1;
        return b.transaction_date.localeCompare(a.transaction_date);
    }),[historyItems]
    );

    const filteredByPeriod = useMemo(() => {
        if (periodFilter === 'today') return sortedTransactions.filter(t => t.transaction_date === todayStr());
        if (periodFilter === 'week')  return sortedTransactions.filter(t => t.transaction_date >= daysAgoStr(7));
        if (periodFilter === 'month') return sortedTransactions.filter(t => t.transaction_date >= daysAgoStr(30));
        return sortedTransactions;
    }, [sortedTransactions, periodFilter]);

    const visibleTransactions = txLimit  === 'all'
        ? filteredByPeriod
        : filteredByPeriod.slice(0, txLimit);

    const groupedTransactions = useMemo(
        () => groupByDate(visibleTransactions),
        [visibleTransactions]
    );

    useLayoutEffect(() => {
        const panel = panelRef.current;
        const header = headerRef.current;

        if (!panel || !header) return;

        const updateHeight = () => {
            const viewportHeight = window.visualViewport?.height ?? window.innerHeight;

            const top = panel.getBoundingClientRect().top;
            const minimumHeight = header.offsetHeight + 180;

            setPanelHeight(
                Math.max(minimumHeight, Math.floor(viewportHeight - top - 24))
            );
        };

        const observer = new ResizeObserver(updateHeight);
        observer.observe(header);

        updateHeight();
        window.addEventListener('resize', updateHeight);
        window.visualViewport?.addEventListener('resize', updateHeight);

        return () => {
            observer.disconnect();
            window.removeEventListener('resize', updateHeight);
            window.visualViewport?.removeEventListener('resize', updateHeight);
        };
    }, []);

    return (
        <div ref={panelRef}
                className="card transactions-panel"
                style={{ height: panelHeight ?? undefined }}>
            <div ref={headerRef} style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-strong)' }}>Операции</span>
                        <span className="section-count">{filteredByPeriod.length}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 5 }}>
                        {TX_LIMITS.map(option => (
                            <button
                                key={option.value}
                                type="button"
                                onClick={() => setTxLimit(option.value)}
                                aria-pressed={txLimit === option.value}
                                style={{
                                    padding: '3px 9px',
                                    borderRadius: 6,
                                    border: '1px solid var(--border)',
                                    fontSize: 12,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    fontFamily: 'inherit',
                                    background: txLimit === option.value
                                        ? 'var(--brand)'
                                        : 'var(--surface-sunken)',
                                    color: txLimit === option.value
                                        ? '#fff'
                                        : 'var(--text-muted)',
                                }}
                            >
                                {option.label}
                            </button>
                        ))}
                    </div>
                </div>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    {PERIODS.map(p => (
                        <button key={p.id} onClick={() => setPeriodFilter(p.id)} style={{
                            padding: '4px 12px', borderRadius: 20, border: '1px solid var(--border)',
                            fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
                            background: periodFilter === p.id ? 'var(--brand-subtle)' : 'var(--surface-sunken)',
                            color: periodFilter === p.id ? 'var(--brand)' : 'var(--text-muted)',
                            borderColor: periodFilter === p.id ? 'var(--brand-subtle-bd)' : 'var(--border)',
                        }}>{p.label}</button>
                    ))}
                </div>
            </div>
            <div className="tx-list">
                {visibleTransactions.length === 0 ? (
                    <EmptyHint
                        title="Транзакций не найдено"
                        hint={periodFilter !== 'all'
                            ? 'За этот период операций не найдено. Попробуйте другой период.'
                            : 'Нажмите «+ Транзакция» выше, чтобы добавить первую операцию.'}
                        action="+ Создать транзакцию"
                        onAction={onAdd}
                    />
                ) : (
                    groupedTransactions.map(([date, txs]) => (
                        <div key={date}>
                            <div style={{
                                padding: '8px 16px 4px',
                                fontSize: 11, fontWeight: 700, textTransform: 'uppercase',
                                letterSpacing: '.06em', color: 'var(--text-faint)',
                                background: 'var(--surface-card)',
                                borderBottom: '1px solid var(--border)',
                            }}>
                                {date === 'unknown' ? 'Без даты' : dateLabel(date)}
                            </div>
                            {txs.map(item =>
                                item.isTransfer ? (
                                    <TransferItem
                                        key={`transfer-${item.transfer_id}`}
                                        transfer={item}
                                        accountsMap={accountsMap}
                                        onClick={() => onSelectTransfer(item.transfer_id)}
                                    />
                                ) : (
                                    <TransactionItem
                                        key={`transaction-${item.id}`}
                                        transaction={item}
                                        onClick={() => onSelect(item)}
                                        isSelected={selectedTransaction?.id === item.id}
                                        categories={categoriesMap}
                                    />
                                )
                            )}
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}
