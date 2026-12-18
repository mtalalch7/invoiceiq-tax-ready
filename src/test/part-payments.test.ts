import { describe, expect, it } from "vitest";
import { amountLeft, cashRunway, dueSoon, owedBills, paidByBill, spendByCategory, spendInMonth, type HomeBill, type HomeTxn } from "@/lib/insights";
import { partPaymentError } from "@/lib/money-flow";
import { cashForecast } from "@/lib/forecast";

const today = new Date(2026, 11, 15);
const fabric: HomeBill = { id: "b1", vendor: "Fabric House", bill_date: "2026-12-01", due_date: "2026-12-20", total: 120000, category: "Stock", status: "unpaid" };
const advance: HomeTxn = { id: "t1", txn_date: "2026-11-25", direction: "out", amount: 50000, category: "Stock", counterparty: "Fabric House", description: "Advance", status: "confirmed", bill_id: "b1" };

describe("part-paid and advance bills", () => {
  it("adds up the payments made on each bill", () => {
    const p = paidByBill([advance, { ...advance, id: "t2", amount: 10000 }, { ...advance, id: "t3", status: "rejected" }]);
    expect(p.get("b1")).toBe(60000);
    expect(amountLeft(fabric, p)).toBe(60000);
  });

  it("only the rest is still owed: Due soon, 14-day cash and the forecast use Rs 70,000, not 120,000", () => {
    const owed = owedBills([fabric], [advance]);
    expect(owed[0]!.total).toBe(70000);
    expect(owed[0]!.paid).toBe(50000);
    expect(owed[0]!.full_total).toBe(120000);
    expect(dueSoon(owed, today, 7)[0]!.total).toBe(70000);
    expect(cashRunway(100000, owed, today, 14)).toEqual({ kind: "covered", due: 70000, count: 1 });
    const f = cashForecast(100000, [fabric], [advance], today, 30)!;
    expect(f.billsOut).toBe(70000);
  });

  it("an unpaid bill fully covered by payments is no longer owed", () => {
    expect(owedBills([fabric], [{ ...advance, amount: 120000 }])).toEqual([]);
  });

  it("counts the whole bill as spending once: the advance on its date, the rest on the bill date", () => {
    expect(spendInMonth([advance], [fabric], "2026-11")).toBe(50000);
    expect(spendInMonth([advance], [fabric], "2026-12")).toBe(70000);
    expect(spendByCategory([advance], [fabric], "2026-12")).toEqual([{ category: "Stock", total: 70000 }]);
  });

  it("a fully paid bill is not counted twice", () => {
    const paidBill = { ...fabric, status: "paid" };
    expect(spendInMonth([{ ...advance, txn_date: "2026-12-02", amount: 120000 }], [paidBill], "2026-12")).toBe(120000);
  });

  it("checks the amount typed for a part payment", () => {
    expect(partPaymentError(0, 120000, 0)).toBe("Type how much you paid.");
    expect(partPaymentError(80000, 120000, 50000)).toBe("That's more than the Rs 70,000 still owed on this bill.");
    expect(partPaymentError(70000, 120000, 50000)).toBeNull();
  });
});
