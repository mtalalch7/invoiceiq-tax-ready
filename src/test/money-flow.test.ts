import { describe, expect, it } from "vitest";
import { cashDelta, DEFAULT_DOC_KIND, DOC_KINDS, kindWarning, nameNeedsCheck, payerName, reviewReasons } from "@/lib/money-flow";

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
