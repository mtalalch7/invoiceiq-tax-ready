import { describe, expect, it } from "vitest";
import { docItems, readiness } from "@/lib/readiness";
import type { GridRow } from "@/lib/statements";

const row = (states: string[]): GridRow => ({
  key: "a", label: "HBL ••1234", bank_name: "HBL", account_last4: "1234",
  months: states.map((state, i) => ({ key: `m${i}`, label: `M${i}`, state: state as never, statement: null })),
});

describe("tax-year readiness", () => {
  it("is 100% when every month so far is in, documents are done and Review is empty", () => {
    const items = docItems([{ kind: "salary_certificate" }], ["tax_deduction_certificate", "property_documents"]);
    const r = readiness([row(["received", "received", "future"])], items, 0);
    expect(r.score).toBe(100);
    expect(r.missing).toEqual([]);
  });

  it("does not count items marked Not needed", () => {
    const items = docItems([], ["salary_certificate", "property_documents"]);
    expect(items.map((i) => i.status)).toEqual(["not_needed", "not_yet", "not_needed"]);
    const r = readiness([row(["received", "missing"])], items, 2);
    // statements 1/2 → 25, documents 0/1 → 0, review 0.8 → 16
    expect(r.score).toBe(41);
    expect(r.missing.map((m) => m.kind)).toEqual(["statement", "document", "review"]);
  });

  it("asks for statements when there are none", () => {
    const r = readiness([], docItems([], []), 0);
    expect(r.score).toBe(20);
    expect(r.missing[0]).toEqual({ kind: "statement", text: "No bank statements yet" });
  });
});
