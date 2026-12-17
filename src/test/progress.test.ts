import { describe, expect, it } from "vitest";
import { budgetWins, goalMilestone, loggingStreak, noSpendDays, weekStart } from "@/lib/progress";
import { isoDate, type HomeBill, type HomeTxn } from "@/lib/insights";

const today = new Date(2026, 11, 17); // Thu 17 Dec 2026
const txn = (p: Partial<HomeTxn>): HomeTxn => ({ id: Math.random().toString(), txn_date: "2026-12-01", direction: "out", amount: 0, category: null, counterparty: null, description: null, status: "confirmed", bill_id: null, ...p });
const bill = (p: Partial<HomeBill>): HomeBill => ({ id: Math.random().toString(), vendor: "V", bill_date: "2026-12-01", due_date: null, total: 0, category: null, status: "paid", ...p });

describe("student progress", () => {
  it("weeks start on Monday", () => { expect(isoDate(weekStart(today))).toBe("2026-12-14"); });

  it("counts weeks in a row with a record", () => {
    const t = ["2026-12-15", "2026-12-09", "2026-12-01"].map((d) => txn({ txn_date: d }));
    expect(loggingStreak(t, [], today)).toEqual({ weeks: 3, broken: false });
  });

  it("keeps the streak if this week has nothing yet, and says when it broke", () => {
    expect(loggingStreak([txn({ txn_date: "2026-12-10" })], [], today).weeks).toBe(1);
    expect(loggingStreak([txn({ txn_date: "2026-11-20" })], [], today)).toEqual({ weeks: 0, broken: true });
  });

  it("gives a budget win for each past month under budget", () => {
    const t = [txn({ txn_date: "2026-11-05", amount: 900 }), txn({ txn_date: "2026-10-05", amount: 2000 })];
    expect(budgetWins(t, [], 1000, today)).toEqual(["2026-11"]);
    expect(budgetWins(t, [], null, today)).toEqual([]);
  });

  it("finds goal milestones", () => {
    expect(goalMilestone({ id: "g", name: "Laptop", target: 100000, saved: 52000, target_date: null })).toEqual({ reached: 50, next: 75, pct: 52 });
    expect(goalMilestone({ id: "g", name: "Fees", target: 100, saved: 100, target_date: null }).next).toBeNull();
  });

  it("counts no-spend days this month", () => {
    const t = [txn({ txn_date: "2026-12-02", amount: 5 }), txn({ txn_date: "2026-12-02", amount: 9 }), txn({ txn_date: "2026-12-10", direction: "in", amount: 9 })];
    expect(noSpendDays(t, [bill({ bill_date: "2026-12-05", total: 3 })], today)).toBe(15);
  });
});
