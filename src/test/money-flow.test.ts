import { describe, expect, it } from "vitest";
import { cashDelta, DEFAULT_DOC_KIND, DOC_KINDS } from "@/lib/money-flow";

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
