import { describe, expect, it } from "vitest";
import { docChecklist, linksHtml, statementsForYear, validateFilerDoc } from "@/lib/filer-docs";

const txn = (o: Record<string, unknown>) => ({ tax_category: null, direction: "in", tax_deducted: 0, status: "confirmed", ...o }) as never;

describe("documents for your filer", () => {
  it("asks for a salary certificate when salary came in, and certificates when tax was deducted", () => {
    const list = docChecklist([], [txn({ tax_category: "Income: salary or allowance" }), txn({ tax_category: "Profit on savings", tax_deducted: 186 })]);
    expect(list.map((d) => d.status)).toEqual(["needed", "needed", "optional"]);
    const done = docChecklist([{ kind: "salary_certificate" }], [txn({ tax_category: "Income: salary or allowance" })]);
    expect(done[0]?.status).toBe("uploaded");
    expect(done[1]?.status).toBe("optional");
  });
  it("checks files", () => {
    expect(validateFilerDoc({ name: "cert.pdf", size: 1000, type: "application/pdf" })).toBeNull();
    expect(validateFilerDoc({ name: "cert.docx", size: 1000, type: "" })).toContain("PDF");
    expect(validateFilerDoc({ name: "big.pdf", size: 11 * 1024 * 1024, type: "" })).toContain("10 MB");
  });
  it("keeps statements that overlap the tax year", () => {
    const s = (ps: string, pe: string) => ({ id: ps, bank_name: "X", account_last4: null, period_start: ps, period_end: pe, received_at: pe + "T00:00:00Z", status: "read", file_path: "b/x.pdf" });
    expect(statementsForYear([s("2026-06-01", "2026-06-30"), s("2026-07-01", "2026-07-31")], "2026-07-01", "2027-06-30")).toHaveLength(1);
  });
  it("escapes links", () => {
    expect(linksHtml([{ label: "A<b>", url: "https://x/?a=1&b=2" }])).toContain('href="https://x/?a=1&amp;b=2"');
    expect(linksHtml([])).toBe("");
  });
});

describe("upload results and categories", () => {
  it("summarises what was read", async () => {
    const { billSummary } = await import("@/lib/uploads");
    expect(billSummary({ vendor: "Lahore Power", total: 17500, due_date: "2026-12-19", bill_date: null })).toBe("Lahore Power · Rs 17,500 · due 19 Dec 2026");
    expect(billSummary({ vendor: null, total: null, due_date: null, bill_date: "2026-12-14" })).toBe("Unknown shop · 14 Dec 2026");
  });
  it("suggests clothing categories first for online stores", async () => {
    const { categorySuggestions } = await import("@/lib/onboarding");
    expect(categorySuggestions("Online store / clothing").slice(0, 5)).toEqual(["Fabric", "Stitching", "Packaging", "Delivery", "Marketing"]);
    expect(categorySuggestions("Shop")[0]).toBe("Rent");
  });
});
