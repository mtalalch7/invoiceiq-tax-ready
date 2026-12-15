import { describe, expect, it } from "vitest";
import { billSheetRows, canExport, exportLocked, taxSummaryRows, transactionSheetRows, type RecordTxn, type RecordBill } from "@/lib/records";

const t = (o: Partial<RecordTxn>): RecordTxn => ({ id: "1", business_id: "b", bank_name: "HBL", account_last4: "1234",
  txn_date: "2026-01-02", description: null, counterparty: null, direction: "in", amount: 100, category: null,
  tax_category: "Salary", tax_deducted: 0, source: "statement", note: null, status: "confirmed", ...o });
const b = (o: Partial<RecordBill>): RecordBill => ({ id: "1", business_id: "b", vendor: "K-Electric", invoice_no: null,
  bill_date: null, due_date: null, total: 10, tax: 0, category: null, status: "unpaid", file_path: null, ...o });

describe("filer notes", () => {
  it("flags net salary and savings profit, nothing else", async () => {
    const { filerNoteForCategory } = await import("@/lib/records");
    expect(filerNoteForCategory("Income: salary or allowance")).toContain("salary certificate");
    expect(filerNoteForCategory("Profit on savings")).toContain("tax deduction certificate");
    expect(filerNoteForCategory("Expense", "out")).toBe("");
    expect(filerNoteForCategory("Income: salary or allowance", "out")).toBe("");
  });
});

describe("records export", () => {
  it("only owner and accountant can export", () => {
    expect(canExport("owner")).toBe(true);
    expect(canExport("accountant")).toBe(true);
    expect(canExport("tax_filer")).toBe(false);
  });
  it("free plan is locked", () => {
    expect(exportLocked("free")).toBe(true);
    expect(exportLocked("pro")).toBe(false);
  });
  it("exports only confirmed transactions, splitting in and out", () => {
    const rows = transactionSheetRows([t({}), t({ direction: "out", amount: 40 }), t({ status: "needs_review" })]);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.["In (PKR)"]).toBe(100);
    expect(rows[1]?.["Out (PKR)"]).toBe(40);
    expect(rows[0]?.["Filer note"]).toBe("Net salary – attach salary certificate");
    expect(rows[1]?.["Filer note"]).toBe("");
  });
  it("exports only approved bills", () => {
    expect(billSheetRows([b({}), b({ status: "paid" }), b({ status: "needs_review" }), b({ status: "rejected" })])).toHaveLength(2);
  });
  it("totals by tax category from confirmed rows", () => {
    const s = taxSummaryRows([t({ tax_deducted: 5 }), t({ amount: 50 }), t({ status: "rejected", amount: 999 }), t({ tax_category: null, direction: "out", amount: 7 })]);
    expect(s).toEqual([
      { "Tax category": "Salary", "In (PKR)": 150, "Out (PKR)": 0, "Tax deducted (PKR)": 5, "Filer note": "Net salary – attach salary certificate" },
      { "Tax category": "Uncategorised", "In (PKR)": 0, "Out (PKR)": 7, "Tax deducted (PKR)": 0, "Filer note": "" },
    ]);
  });
});
