import { describe, expect, it } from "vitest";
import { currentTaxYear, statementGrid, statementMonths, taxYearLabel, taxYearMonths } from "@/lib/statements";
import { htmlToText, noteFromPayload, taxPackError, textToHtml } from "@/lib/tax-pack";

describe("tax years", () => {
  it("runs July to June", () => {
    expect(currentTaxYear(new Date(2026, 11, 15))).toBe(2027);
    expect(currentTaxYear(new Date(2027, 5, 30))).toBe(2027);
    expect(taxYearLabel(2026)).toBe("Tax year 2026 (1 Jul 2025 - 30 Jun 2026)");
    const months = taxYearMonths(2027);
    expect(months[0]).toEqual({ key: "2026-07", label: "Jul" });
    expect(months[11]).toEqual({ key: "2027-06", label: "Jun" });
  });

  it("works out which months a statement covers", () => {
    expect(statementMonths({ period_start: "2026-11-20", period_end: "2027-01-05", received_at: "2027-01-06" })).toEqual(["2026-11", "2026-12", "2027-01"]);
    expect(statementMonths({ period_start: null, period_end: null, received_at: "2026-08-03T10:00:00Z" })).toEqual(["2026-08"]);
  });

  it("builds the received / locked / missing grid per account", () => {
    const today = new Date(2026, 9, 15); // Oct 2026
    const grid = statementGrid(
      [
        { id: "1", bank_name: "DEMO BANK", account_last4: "4821", period_start: "2026-07-01", period_end: "2026-07-31", received_at: "2026-08-01", status: "read", file_path: null },
        { id: "2", bank_name: "DEMO BANK", account_last4: "4821", period_start: "2026-08-01", period_end: "2026-08-31", received_at: "2026-09-01", status: "locked", file_path: null },
      ],
      [{ id: "a", bank_name: "Meezan", account_last4: "1111", nickname: null }],
      2027,
      today,
    );
    expect(grid.map((r) => r.label)).toEqual(["DEMO BANK ••4821", "Meezan ••1111"]);
    expect(grid[0]!.months.slice(0, 5).map((m) => m.state)).toEqual(["received", "locked", "missing", "missing", "future"]);
    expect(grid[1]!.months[0]!.state).toBe("missing");
  });
});

describe("filer note", () => {
  it("finds the note in the reply", () => {
    expect(noteFromPayload({ note: "<p>Hi</p>" })).toBe("<p>Hi</p>");
    expect(noteFromPayload([{ html: "<p>x</p>" }])).toBe("<p>x</p>");
  });

  it("turns the HTML note into editable text without running anything", () => {
    const text = htmlToText("<h2>Summary</h2><p>Total in: Rs 10</p><ul><li>DEMO BANK missing Jul</li></ul><script>alert(1)</script>");
    expect(text).toContain("Summary");
    expect(text).toContain("• DEMO BANK missing Jul");
    expect(text).not.toContain("alert");
    const list = htmlToText("<p>Money in</p><ul><li><p>Salary: 10</p></li><li><p>Profit: 2</p></li></ul>");
    expect(list).toBe("Money in\n• Salary: 10\n• Profit: 2");
  });

  it("escapes the edited text when sending", () => {
    expect(textToHtml("Hi <b>\nline 2\n\nNext")).toBe("<p>Hi &lt;b&gt;<br>line 2</p>\n<p>Next</p>");
  });

  it("explains errors", () => {
    expect(taxPackError(422, { error: "Enter a valid filer email." })).toBe("Enter a valid filer email.");
    expect(taxPackError(402, {})).toBe("The tax pack needs the Student or Business Pro plan.");
  });
});
