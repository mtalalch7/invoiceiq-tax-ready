import { describe, expect, it } from "vitest";
import { recurringBills, vendorKey, whenLabel } from "@/lib/recurring";
import type { HomeBill } from "@/lib/insights";

const bill = (vendor: string, due: string, total: number, status = "paid"): HomeBill =>
  ({ id: `${vendor}-${due}`, vendor, bill_date: due, due_date: due, total, category: "Utilities", status });

describe("recurringBills", () => {
  const today = new Date(2026, 11, 18);
  it("spots a monthly bill and predicts the next one", () => {
    const r = recurringBills([bill("LESCO Ltd.", "2026-10-19", 11000), bill("lesco", "2026-11-19", 11700), bill("LESCO", "2026-12-19", 12000, "unpaid")], today);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ vendor: "LESCO", amount: 11700, next: "2027-01-19", daysAway: 32, months: 3 });
  });
  it("needs two months, roughly a month apart, with similar amounts", () => {
    expect(recurringBills([bill("Shop", "2026-12-01", 500)], today)).toEqual([]);
    expect(recurringBills([bill("Shop", "2026-09-01", 500), bill("Shop", "2026-12-01", 500)], today)).toEqual([]);
    expect(recurringBills([bill("Shop", "2026-11-10", 500), bill("Shop", "2026-12-10", 5000)], today)).toEqual([]);
  });
  it("ignores rejected or in-review bills and ones too far off", () => {
    expect(recurringBills([bill("Net", "2026-10-25", 3000, "rejected"), bill("Net", "2026-11-25", 3000)], today)).toEqual([]);
    expect(recurringBills([bill("Old", "2026-05-01", 3000), bill("Old", "2026-06-01", 3000)], today)).toEqual([]);
  });
  it("keeps month-end days valid", () => {
    expect(recurringBills([bill("Rent", "2026-11-30", 40000), bill("Rent", "2026-12-31", 40000)], new Date(2027, 0, 2))[0]?.next).toBe("2027-01-31");
    expect(recurringBills([bill("Rent", "2026-12-31", 40000), bill("Rent", "2027-01-31", 40000)], new Date(2027, 0, 31))[0]?.next).toBe("2027-02-28");
  });
});

describe("helpers", () => {
  it("normalises vendor names", () => expect(vendorKey("PTCL Pvt. Ltd")).toBe(vendorKey("ptcl")));
  it("labels days", () => {
    expect(whenLabel(0)).toBe("today"); expect(whenLabel(1)).toBe("tomorrow"); expect(whenLabel(5)).toBe("in 5 days"); expect(whenLabel(-3)).toBe("3 days ago");
  });
});
