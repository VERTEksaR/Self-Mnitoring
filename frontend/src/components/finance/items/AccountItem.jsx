export function AccountItem({
    account,
    onClick,
    isSelected,
    balance,
    balancesLoading,
    balancesError,
}) {
    const balanceText = balancesLoading
        ? 'Загрузка…'
        : balancesError || balance == null
            ? 'Остаток недоступен'
            : `${Number(balance).toLocaleString('ru-RU', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
            })} ₽`;

    return (
        <div
            onClick={onClick}
            className={`entity-chip${isSelected ? ' entity-chip--selected' : ''}`}
        >
            <span>
                {account.name}
                <span
                    style={{
                        display: 'block',
                        marginTop: 4,
                        fontSize: 12,
                        color: 'var(--text-muted)',
                    }}
                >
                    {balanceText}
                </span>
            </span>
        </div>
    );
}