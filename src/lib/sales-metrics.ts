import { addDays, format, startOfMonth, startOfWeek, startOfYear } from "date-fns";

export type DailySales = { sale_date: string; total: number; order_count: number };

export function salesMetrics(rows: DailySales[], today: Date, monthly = false) {
  const key = (date: Date) => format(date, "yyyy-MM-dd");
  const todayKey = key(today);
  const week = startOfWeek(today, { weekStartsOn: 1 });
  const month = startOfMonth(today);
  const year = startOfYear(today);
  const sum = (start: Date) => rows.filter(row => row.sale_date >= key(start) && row.sale_date <= todayKey)
    .reduce((total, row) => total + Number(row.total), 0);
  const start = monthly ? month : week;
  const length = monthly ? new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() : 7;
  const labels = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
  return {
    daily: sum(today), weekly: sum(week), monthly: sum(month), yearly: sum(year),
    bars: Array.from({ length }, (_, i) => {
      const date = key(addDays(start, i));
      return { label: monthly ? String(i + 1) : labels[i], value: rows.filter(row => row.sale_date === date).reduce((total, row) => total + Number(row.total), 0) };
    }),
  };
}