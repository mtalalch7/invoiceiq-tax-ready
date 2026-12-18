import { describe, expect, it } from "vitest";
import { cashDelta, decideKind, readAiHints, DEFAULT_DOC_KIND, DOC_KINDS, kindWarning, nameNeedsCheck, payerName, reviewReasons } from "@/lib/money-flow";

describe("money flow", () => {
  it("defaults uploads to already paid", () => {
    expect(DEFAULT_DOC_KIND).toBe("paid");
    expect(DOC_KINDS.map((k) => k.value)).toEqual(["paid", "to_pay", "received"]);
  });
  it("adds money received and subtracts payments", () => {
    expect(cashDelta("received", 5000)).toBe(5000);
    expect(cashDelta("paid", 1200)).toBe(-1200);
    expect(cashDelta("to_pay", 1200)).toBe(0);
  });
  it("ignores missing or bad amounts", () => {
    expect(cashDelta("paid", null)).toBe(0);
    expect(cashDelta("received", -5)).toBe(0);
  });
});

describe("kindWarning", () => {
  const today = "2026-12-15";
  it("asks when a bill to pay is already past its due date", () => {
    const w = kindWarning("to_pay", { due_date: "2026-12-10", bill_date: "2026-12-01" }, today);
    expect(w?.suggest).toBe("paid");
    expect(w?.message).toMatch(/already passed/);
  });
  it("asks when a paid receipt still has a future due date", () => {
    expect(kindWarning("paid", { due_date: "2026-12-20", bill_date: "2026-12-01" }, today)?.suggest).toBe("to_pay");
  });
  it("asks when money received looks like a bill", () => {
    expect(kindWarning("received", { due_date: "2026-12-01", bill_date: null }, today)?.suggest).toBe("paid");
  });
  it("stays quiet when the choice fits", () => {
    expect(kindWarning("paid", { due_date: null, bill_date: "2026-12-13" }, today)).toBeNull();
    expect(kindWarning("to_pay", { due_date: "2026-12-19", bill_date: "2026-12-01" }, today)).toBeNull();
    expect(kindWarning("received", { due_date: null, bill_date: "2026-12-14" }, today)).toBeNull();
  });
});

describe("payerName", () => {
  it("drops the user's own shop name", () => {
    expect(payerName("MUIZ TEST SHOP", "Muiz Test Shop")).toBeNull();
    expect(payerName("Hassan Traders", "Muiz Test Shop")).toBe("Hassan Traders");
    expect(payerName(null, "x")).toBeNull();
  });
});

describe("nameNeedsCheck", () => {
  it("sends missing or own-shop names to Review", () => {
    expect(nameNeedsCheck("", "Talal")).toBe(true);
    expect(nameNeedsCheck("TALAL", "Talal")).toBe(true);
    expect(nameNeedsCheck("Hassan Traders", "Talal")).toBe(false);
  });
});

describe("reviewReasons", () => {
  const base = { vendor: "Ali Packaging", total: 8450, bill_date: "2026-12-13", due_date: null, duplicate_of: null, confidence: 0.9 };
  it("explains duplicates and own-shop names", () => {
    const r = reviewReasons({ ...base, vendor: "Talal", duplicate_of: "x" }, { ownName: "Talal", kind: "received", todayIso: "2026-12-15" });
    expect(r[0]).toMatch(/already uploaded/);
    expect(r[1]).toMatch(/your own shop's name/);
  });
  it("always gives at least one reason", () => {
    expect(reviewReasons(base, { todayIso: "2026-12-15" })).toHaveLength(1);
  });
});


describe("auto-sorting uploads", () => {
  const today = "2026-12-18";
  it("reads the bill reader's hints and ignores junk", () => {
    expect(readAiHints({ doc_type: "bill_to_pay", amount_paid: "30,000", balance_due: 50000 })).toEqual({ doc_type: "bill_to_pay", amount_paid: 30000, balance_due: 50000 });
    expect(readAiHints({ doc_type: "invoice", amount_paid: 0 })).toEqual({ doc_type: null, amount_paid: null, balance_due: null });
    expect(readAiHints("text")).toEqual({ doc_type: null, amount_paid: null, balance_due: null });
  });
  it("splits a bill with an advance and a balance", () => {
    const d = decideKind({ doc_type: "bill_to_pay", amount_paid: 30000, balance_due: 50000 }, { total: 80000, due_date: "2026-12-28" }, today);
    expect(d).toMatchObject({ kind: "to_pay", advance: 30000, fixTotal: null });
    expect(d.reason).toBe("It shows Rs 30,000 already paid and Rs 50,000 still to pay.");
  });
  it("fixes the total when the reader gave the balance as the total", () => {
    const d = decideKind({ doc_type: "bill_to_pay", amount_paid: 30000, balance_due: 50000 }, { total: 50000, due_date: null }, today);
    expect(d).toMatchObject({ kind: "to_pay", advance: 30000, fixTotal: 80000 });
  });
  it("sorts paid receipts, money received and bills to pay", () => {
    expect(decideKind({ doc_type: "paid_receipt", amount_paid: null, balance_due: null }, { total: 9971, due_date: null }, today).kind).toBe("paid");
    expect(decideKind({ doc_type: "money_received", amount_paid: null, balance_due: null }, { total: 5000, due_date: null }, today).kind).toBe("received");
    expect(decideKind({ doc_type: "bill_to_pay", amount_paid: null, balance_due: null }, { total: 35400, due_date: "2026-12-31" }, today).kind).toBe("to_pay");
  });
  it("treats an advance equal to the total as fully paid", () => {
    expect(decideKind({ doc_type: "bill_to_pay", amount_paid: 5000, balance_due: null }, { total: 5000, due_date: null }, today)).toMatchObject({ kind: "paid", advance: null });
  });
  it("falls back to the due date when the reader said nothing", () => {
    expect(decideKind({ doc_type: null, amount_paid: null, balance_due: null }, { total: 100, due_date: "2026-12-25" }, today).kind).toBe("to_pay");
    expect(decideKind({ doc_type: null, amount_paid: null, balance_due: null }, { total: 100, due_date: null }, today).kind).toBe("paid");
  });
  it("keeps the user's own choice, but still splits an advance on a bill to pay", () => {
    expect(decideKind({ doc_type: "paid_receipt", amount_paid: null, balance_due: null }, { total: 100, due_date: null }, today, "to_pay")).toMatchObject({ kind: "to_pay", advance: null });
    expect(decideKind({ doc_type: "bill_to_pay", amount_paid: 30000, balance_due: 50000 }, { total: 80000, due_date: null }, today, "to_pay")).toMatchObject({ kind: "to_pay", advance: 30000 });
    expect(decideKind({ doc_type: "bill_to_pay", amount_paid: 30000, balance_due: 50000 }, { total: 80000, due_date: null }, today, "paid")).toMatchObject({ kind: "paid", advance: null });
  });
});
