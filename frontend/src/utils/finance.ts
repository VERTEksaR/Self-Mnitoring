import {Transaction} from "../types/finances/transaction";

export const fmt = (n: string) =>
    Number(n).toLocaleString('ru-RU', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

// Дата в локальном часовом поясе (toISOString даёт UTC и сдвигает день)
export function toLocalISO(d: Date) {
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
}

export function todayStr() {
    return toLocalISO(new Date());
}

export function daysAgoStr(n: number) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return toLocalISO(d);
}

export function dateLabel(iso: string) {
    const t = todayStr();
    const y = daysAgoStr(1);

    if (iso === t) {
        return "Сегодня";
    } else if (iso === y) {
        return "Вчера";
    }

    const [yr, m, d] = iso.split("-");
    return `${d}.${m}.${yr}`;
}

export function groupByDate(transactions: [Transaction]) {
    const map = new Map();

    for (const tx of transactions) {
        const key = tx.transaction_date ?? "unknown";

        if (!map.has(key)) map.set(key, []);
        map.get(key).push(tx);
    }

    return [...map.entries()].sort(([a], [b]) => b.localeCompare(a));
}

export const SECTION_LIMIT = 5;
export const TX_LIMITS = [
    { value: 25, label: '25' },
    { value: 50, label: '50' },
    { value: 'all', label: 'Все' }
];
export const PERIODS = [
    { id: 'today', label: 'Сегодня' },
    { id: 'week',  label: 'Неделя'  },
    { id: 'month', label: 'Месяц'   },
    { id: 'all',   label: 'Всё'     },
];

export function lastYearPeriod() {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/Moscow",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(new Date());

    const getPart = (type: string) =>
        Number(parts.find(part => part.type === type)!.value);

    const year = getPart("year");
    const month = getPart("month");
    const day = getPart("day");

    const today = new Date(Date.UTC(year, month - 1, day));

    const lastDayOfPreviousYearMonth = new Date(
        Date.UTC(year - 1, month, 0)
    ).getUTCDate();

    const start = new Date(Date.UTC(
        year - 1,
        month - 1,
        Math.min(day, lastDayOfPreviousYearMonth)
    ));

    start.setUTCDate(start.getUTCDate() + 1);

    return {
        from: start.toISOString().slice(0, 10),
        to: today.toISOString().slice(0, 10),
    };
}