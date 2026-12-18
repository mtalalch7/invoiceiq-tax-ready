import { describe, expect, it } from "vitest";
import { businessHealth, cashForecast, notices } from "@/lib/forecast";
import type { HomeBill, HomeTxn } from "@/lib/insights";

const today = new Date(2026, 11, 18);
const bill = (id: string, vendor: string, date: string, total: number, status = "paid", due: string | null = date): HomeBill =>
  ({ id, vendor, bill_date: date, due_date: due, total, category: "Utilities", status });
const txn = (id: string, date: string, direction: "in" | "out", amount: number, extra: Partial<HomeTxn> = {}): HomeTxn =>
  ({ id, txn_date: date, direction, amount, category: direction === "in" ? "Sales" : "Supplies", counterparty: "X", description: null, status: "confirmed", bill_id: null, ...extra });

describe("cashForecast", () => {
  it("needs a cash balance", () => expect(cashForecast(null, [], [], today)).toBeNull());
  it("takes unpaid bills off on their due date and finds the short day", () => {
    const f = cashForecast(10000, [bill("a", "Rent", "2026-12-01", 8000, "unpaid", "2026-12-20"), bill("b", "Net", "2026-12-01", 5000, "unpaid", "2026-12-25")], [], today)!;
    expect(f.points).toHaveLength(31);
    expect(f.points[2]).toMatchObject({ date: "2026-12-20", balance: 2000 });
    expect(f.shortOn).toBe("2026-12-25");
    expect(f.lowest.balance).toBe(-3000);
    expect(f.billsOut).toBe(13000);
  });
  it("counts overdue bills today and adds usual sales", () => {
    const sales = Array.from({ length: 60 }, (_, i) => txn(`s${i}`, `2026-${i < 30 ? "10" : "11"}-${String((i % 28) + 1).padStart(2, "0")}`, "in", 0));
    const t = [...sales, txn("big", "2026-12-01", "in", 6000)];
    const f = cashForecast(1000, [bill("o", "Old", "2026-11-01", 500, "unpaid", "2026-12-01")], t, today)!;
    expect(f.points[0]).toMatchObject({ balance: 500 });
    expect(f.dailyIn).toBe(100);
    expect(f.end).toBe(500 + 100 * 30);
  });
  it("adds monthly bills we expect but don't have yet", () => {
    const b = [bill("1", "LESCO", "2026-11-25", 9000), bill("2", "LESCO", "2026-12-08", 9000)];
    const f = cashForecast(50000, [bill("0", "LESCO", "2026-10-25", 9000), bill("1", "LESCO", "2026-11-25", 9000)], [], today)!;
    expect(f.points.find((p) => p.date === "2026-12-25")?.events[0]?.label).toBe("LESCO (expected)");
    expect(b).toHaveLength(2);
  });
});

describe("notices", () => {
  it("flags overdue bills, a bill jump and a likely double payment", () => {
    const bills = [
      bill("1", "LESCO", "2026-09-10", 10000), bill("2", "LESCO", "2026-10-10", 10000), bill("3", "LESCO", "2026-11-10", 14500),
      bill("4", "Ali Packaging", "2026-12-01", 3000), bill("5", "Ali Packaging", "2026-12-03", 3000),
      bill("6", "Rent", "2026-12-01", 40000, "unpaid", "2026-12-05"),
    ];
    const n = notices(bills, [], today, null);
    const ids = n.map((x) => x.id);
    expect(ids).toContain("overdue");
    expect(ids.some((i) => i.startsWith("dup-"))).toBe(true);
    expect(n.find((x) => x.id.startsWith("jump-"))?.title).toBe("LESCO is 45% higher than usual");
    expect(n[0]!.tone).toBe("warn");
  });
  it("warns when cash runs short and praises a sales rise", () => {
    const f = cashForecast(1000, [bill("r", "Rent", "2026-12-01", 5000, "unpaid", "2026-12-22")], [], today);
    const t = [txn("a", "2026-11-05", "in", 10000), txn("b", "2026-12-05", "in", 20000)];
    const n = notices([bill("r", "Rent", "2026-12-01", 5000, "unpaid", "2026-12-22")], t, today, f);
    expect(n[0]!.id).toBe("short");
    expect(n.some((x) => x.id === "sales-up")).toBe(true);
  });
  it("is quiet with nothing to say", () => expect(notices([], [], today, null)).toEqual([]));
});

describe("businessHealth", () => {
  it("scores a healthy business high", () => {
    const t = [txn("s", "2026-12-10", "in", 100000), txn("e", "2026-12-12", "out", 50000)];
    const f = cashForecast(200000, [], t, today);
    const h = businessHealth([], t, today, f, 0);
    expect(h.score).toBe(100);
    expect(h.band).toBe("Excellent");
    expect(h.tip).toBeNull();
  });
  it("points to the weakest area", () => {
    const h = businessHealth([bill("o", "Rent", "2026-11-01", 5000, "unpaid", "2026-11-05"), bill("p", "Gas", "2026-11-01", 500, "unpaid", "2026-11-06")], [], today, null, 9);
    expect(h.score).toBeLessThan(60);
    expect(h.parts.find((p) => p.key === "bills")?.score).toBe(5);
    expect(h.tip).toBeTruthy();
  });
});
