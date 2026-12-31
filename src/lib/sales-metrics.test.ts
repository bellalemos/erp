import { describe, expect, it } from "vitest";
import { salesMetrics } from "./sales-metrics";

describe("faturamento com dados reais", () => {
  it("mostra zero e barras vazias quando não há vendas", () => {
    const result = salesMetrics([], new Date(2026, 11, 31));
    expect([result.daily, result.weekly, result.monthly, result.yearly]).toEqual([0, 0, 0, 0]);
    expect(result.bars.map(bar => bar.value)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });
  it("soma os registros em seus períodos sem valores ilustrativos", () => {
    const result = salesMetrics([
      { sale_date: "2026-12-31", total: 100, order_count: 1 },
      { sale_date: "2026-12-28", total: 50, order_count: 1 },
      { sale_date: "2026-12-01", total: 20, order_count: 1 },
      { sale_date: "2026-01-01", total: 10, order_count: 1 },
      { sale_date: "2025-12-31", total: 900, order_count: 1 },
    ], new Date(2026, 11, 31));
    expect([result.daily, result.weekly, result.monthly, result.yearly]).toEqual([100, 150, 170, 180]);
    expect(result.bars.map(bar => bar.value)).toEqual([50, 0, 0, 100, 0, 0, 0]);
  });
});