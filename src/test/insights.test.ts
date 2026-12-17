import { describe, expect, it } from "vitest";
import {
  cashRunway, dueSoon, goalMonthlyNeed, incomeBySource, nextAllowance, recurringPayments, spendByCategory, spendInMonth,
  studentRunway, topCounterparties, isoDate, monthSummary, salesVsExpensesByMonth, type HomeBill, type HomeTxn,
} from "@/lib/insights";
import { askAnswer, askError } from "@/lib/ask";

const today = new Date(2026, 11, 15);
const bill = (p: Partial<HomeBill>): HomeBill => ({ id: Math.random().toString(), vendor: "V", bill_date: "2026-12-01", due_date: null, total: 0, category: null, status: "unpaid", ...p });
const txn = (p: Partial<HomeTxn>): HomeTxn => ({ id: Math.random().toString(), txn_date: "2026-12-01", direction: "out", amount: 0, category: null, counterparty: null, description: null, status: "confirmed", bill_id: null, ...p });

describe("business home", () => {
  it("lists unpaid bills due within 7 days, overdue included", () => {
    const bills = [
      bill({ vendor: "Later", due_date: "2026-12-30", total: 1 }),
      bill({ vendor: "Soon", due_date: "2026-12-20", total: 1 }),
      bill({ vendor: "Overdue", due_date: "2026-12-10", total: 1 }),
      bill({ vendor: "Paid", due_date: "2026-12-16", status: "paid" }),
    ];
    expect(dueSoon(bills, today).map((b) => b.vendor)).toEqual(["Overdue", "Soon"]);
  });

  it("does not count a bill twice when a bank payment is linked to it", () => {
    const b = bill({ id: "b1", total: 1000 });
    const t = txn({ amount: 1000, bill_id: "b1" });
    expect(spendInMonth([t], [b], "2026-12")).toBe(1000);
  });

  it("says short by how much and when", () => {
    const bills = [bill({ due_date: "2026-12-18", total: 40000 }), bill({ due_date: "2026-12-25", total: 30000 })];
    expect(cashRunway(60000, bills, today)).toEqual({ kind: "short", shortBy: 10000, date: "2026-12-25" });
    expect(cashRunway(80000, bills, today)).toEqual({ kind: "covered", due: 70000, count: 2 });
    expect(cashRunway(null, bills, today)).toEqual({ kind: "no_balance" });
  });
});

describe("student home", () => {
  it("finds the next allowance day", () => {
    expect(isoDate(nextAllowance(today, 1)!)).toBe("2027-01-01");
    expect(isoDate(nextAllowance(today, 20)!)).toBe("2026-12-20");
    expect(isoDate(nextAllowance(new Date(2027, 1, 10), 31)!)).toBe("2027-02-28");
  });

  it("works out how long money lasts at the 30-day pace", () => {
    const txns = [txn({ txn_date: "2026-12-10", amount: 3000 })]; // Rs 100 a day
    const r = studentRunway(1000, txns, [], today, 20);
    expect(r).toMatchObject({ kind: "lasts", until: "2026-12-25", allowance: "2026-12-20", beforeAllowance: false });
  });

  it("groups this month's spend by category", () => {
    const rows = spendByCategory([txn({ category: "Food", amount: 500 }), txn({ category: "Food", amount: 100 }), txn({ amount: 50 })], [], "2026-12");
    expect(rows).toEqual([{ category: "Food", total: 600 }, { category: "Other", total: 50 }]);
  });

  it("works out the monthly saving needed for a goal", () => {
    expect(goalMonthlyNeed({ id: "g", name: "Laptop", target: 60000, saved: 0, target_date: "2027-06-15" }, today)).toBe(10000);
    expect(goalMonthlyNeed({ id: "g", name: "Done", target: 10, saved: 10, target_date: null }, today)).toBe(0);
  });

  it("finds payments that repeat in each of the last 3 months", () => {
    const txns = ["2026-10-05", "2026-11-05", "2026-12-05"].map((d) => txn({ txn_date: d, counterparty: "Netflix", amount: 1100 }));
    txns.push(txn({ txn_date: "2026-12-02", counterparty: "Cafe", amount: 300 }));
    expect(recurringPayments(txns, today)).toEqual([{ name: "Netflix", amount: 1100 }]);
  });
});

describe("insights", () => {
  it("ranks payees and income sources", () => {
    const txns = [txn({ counterparty: "A", amount: 10 }), txn({ counterparty: "B", amount: 30 }), txn({ direction: "in", category: "Salary", amount: 99 })];
    expect(topCounterparties(txns, [], 5).map((r) => r.name)).toEqual(["B", "A"]);
    expect(incomeBySource(txns)).toEqual([{ source: "Salary", total: 99 }]);
  });
});

describe("ask", () => {
  it("reads the answer from common reply shapes", () => {
    expect(askAnswer({ answer: "Rs 500" })).toBe("Rs 500");
    expect(askAnswer([{ output: "Yes" }])).toBe("Yes");
    expect(askAnswer({})).toBeNull();
  });
  it("shows the workflow's own error for 4xx", () => {
    expect(askError(403, { error: "Only owners can ask." })).toBe("Only owners can ask.");
    expect(askError(500, { error: "stack trace" })).toBe("The assistant couldn't answer right now. Please try again.");
  });
});

describe("sales vs expenses", () => {
  it("keeps sales and expenses apart and works out profit", () => {
    const txns = [
      txn({ direction: "in", amount: 50000 }),
      txn({ direction: "in", amount: 5000, status: "needs_review" }),
      txn({ direction: "out", amount: 12000 }),
      txn({ direction: "in", amount: 9000, txn_date: "2026-11-20" }),
    ];
    const bills = [bill({ total: 8000 })];
    expect(monthSummary(txns, bills, "2026-12")).toEqual({ sales: 50000, expenses: 20000, profit: 30000 });
    const rows = salesVsExpensesByMonth(txns, bills, today, 2);
    expect(rows.map((r) => [r.month, r.sales, r.expenses])).toEqual([["2026-11", 9000, 0], ["2026-12", 50000, 20000]]);
  });

  it("shows a loss as negative profit", () => {
    expect(monthSummary([txn({ direction: "out", amount: 3000 })], [], "2026-12").profit).toBe(-3000);
  });
});

describe("month comparison", () => {
  it("finds last month and the change", async () => {
    const { prevMonthKey, pctChange } = await import("@/lib/insights");
    expect(prevMonthKey("2026-01")).toBe("2025-12");
    expect(pctChange(120, 100)).toBe(20);
    expect(pctChange(50, 100)).toBe(-50);
    expect(pctChange(10, 0)).toBeNull();
  });
});

describe("monthly report", () => {
  it("lists top customers, vendors and unpaid bills due by that month", async () => {
    const { monthlyReport } = await import("@/lib/insights");
    const txns = [txn({ direction: "in", amount: 900, counterparty: "Ali" }), txn({ direction: "in", amount: 100, counterparty: "Sara" }), txn({ amount: 300, counterparty: "K-Electric" })];
    const bills = [bill({ vendor: "PTCL", total: 200, status: "unpaid", due_date: "2026-12-20" }), bill({ vendor: "Later", total: 5, status: "unpaid", due_date: "2027-01-05" })];
    const r = monthlyReport(txns, bills, "2026-12");
    expect(r.customers[0]).toEqual({ name: "Ali", total: 900 });
    expect(r.vendors.map((v) => v.name)).toEqual(["K-Electric", "PTCL", "Later"]);
    expect(r.due.map((b) => b.vendor)).toEqual(["PTCL"]);
    expect(r.profit).toBe(1000 - 505);
  });
});
