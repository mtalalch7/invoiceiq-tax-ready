import { describe, expect, it } from "vitest";
import { isActive, navFor, needsSetupRedirect } from "@/lib/nav";

describe("navigation", () => {
  it("gives a business sales and expenses, with the rest under More", () => {
    const n = navFor("business", "owner");
    expect(n.main.map((i) => i.label)).toEqual(["Home", "Upload", "Review", "Sales", "Expenses", "Tax pack"]);
    expect(n.more.map((i) => i.label)).toContain("Settings");
    expect(n.bottom).toHaveLength(4);
  });
  it("gives a student spending, income and budget", () => {
    expect(navFor("personal", "owner").main.map((i) => i.label)).toEqual(["Home", "Add", "Spending", "Income", "Budget & goals", "Tax pack", "Settings"]);
  });
  it("gives a tax filer only their client file", () => {
    expect(navFor("business", "tax_filer").main.map((i) => i.label)).toEqual(["Client file", "Tax pack", "Settings"]);
  });
  it("highlights Sales or Expenses by tab", () => {
    const [, , , sales, expenses] = navFor("business", "owner").main;
    expect(isActive(sales!, "/records", "sales")).toBe(true);
    expect(isActive(expenses!, "/records", undefined)).toBe(true);
    expect(isActive(sales!, "/records", undefined)).toBe(false);
  });
  it("sends unfinished accounts to setup", () => {
    expect(needsSetupRedirect("/insights", false)).toBe(true);
    expect(needsSetupRedirect("/app", false)).toBe(false);
    expect(needsSetupRedirect("/insights", true)).toBe(false);
  });
});
