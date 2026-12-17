import { describe, expect, it } from "vitest";
import { billBulkApprovable, txnBulkApprovable } from "@/lib/bulk-approve";

const good = { vendor: "K-Electric", bill_date: "2026-11-02", total: 5400, duplicate_of: null, file_path: "b/x.jpg", confidence: 0.95 };

describe("billBulkApprovable", () => {
  it("accepts a confident, complete bill", () => expect(billBulkApprovable(good, "My Shop")).toBe(true));
  it("rejects below 90%", () => expect(billBulkApprovable({ ...good, confidence: 0.89 })).toBe(false));
  it("rejects unknown confidence", () => expect(billBulkApprovable({ ...good, confidence: null })).toBe(false));
  it("rejects duplicates", () => expect(billBulkApprovable({ ...good, duplicate_of: "abc" })).toBe(false));
  it("rejects missing date or total", () => {
    expect(billBulkApprovable({ ...good, bill_date: null })).toBe(false);
    expect(billBulkApprovable({ ...good, total: null })).toBe(false);
  });
  it("rejects a missing vendor or the user's own name", () => {
    expect(billBulkApprovable({ ...good, vendor: "" })).toBe(false);
    expect(billBulkApprovable({ ...good, vendor: "My Shop" }, "My Shop")).toBe(false);
  });
});

describe("txnBulkApprovable", () => {
  it("needs 90% and an amount", () => {
    expect(txnBulkApprovable({ amount: 100, txn_date: "2026-11-01", confidence: 0.92 })).toBe(true);
    expect(txnBulkApprovable({ amount: 100, txn_date: "2026-11-01", confidence: 0.5 })).toBe(false);
    expect(txnBulkApprovable({ amount: 0, txn_date: "2026-11-01", confidence: 0.99 })).toBe(false);
  });
});
