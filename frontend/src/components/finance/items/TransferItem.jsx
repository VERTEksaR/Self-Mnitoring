const fmt = amount =>
    Number(amount).toLocaleString('ru-RU', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    });

export function TransferItem({ transfer, accountsMap = {}, onClick, }) {
    const sourceName = transfer.source_account_id == null
        ? 'Счёт списания'
        : accountsMap[transfer.source_account_id] ?? 'Счёт списания';

    const targetName = transfer.target_account_id == null
        ? 'Счёт зачисления'
        : accountsMap[transfer.target_account_id] ?? 'Счёт зачисления';

    return (
        <div className="card tx-item" role="button" tabIndex={0}
            onClick={onClick}
            onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onClick();
                }
            }}
            aria-label={`Открыть перевод: ${sourceName} → ${targetName}`}
            style={{ cursor: 'pointer' }}
        >
            <div className="tx-item__left">
                <span className="amount" style={{ color: 'var(--text-strong)' }}>
                    {fmt(transfer.amount)} ₽
                </span>
                <span className="tx-item__desc">{sourceName} → {targetName}</span>
                {transfer.destination && <span className="tx-item__desc">{transfer.destination}</span>}
            </div>
            <div className="tx-item__right">
                <span className="badge badge-neutral">Перевод</span>
                <span className="tx-item__date">
                    {transfer.transaction_date
                        ? new Date(`${transfer.transaction_date}T00:00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
                        : ''}
                </span>
            </div>
        </div>
    );
}
