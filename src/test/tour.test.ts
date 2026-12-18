import { describe, expect, it } from "vitest";
import { markTourOffer, markTourSeen, setTourStep, shouldOfferTour, tourStep, tourSteps } from "@/lib/tour";

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

describe("guided tour", () => {
  it("is offered after onboarding, runs step by step, and stops when ended", () => {
    const s = memory();
    expect(shouldOfferTour(s)).toBe(false);
    markTourOffer(s);
    expect(shouldOfferTour(s)).toBe(true);
    expect(tourStep(s)).toBeNull();
    setTourStep(3, s);
    expect(tourStep(s)).toBe(3);
    expect(shouldOfferTour(s)).toBe(false);
    markTourSeen(s);
    expect(tourStep(s)).toBeNull();
  });

  it("visits every page and ends on the right plan", () => {
    const biz = tourSteps("business", "owner");
    expect([...new Set(biz.map((x) => x.path))]).toEqual([
      "/app", "/upload", "/review", "/records", "/documents", "/invoice", "/insights", "/statements", "/tax-pack",
      "/settings/bank-emails", "/settings/team", "/settings/plan",
    ]);
    expect(biz.at(-1)?.title).toBe("Upgrade to Pro");
    const student = tourSteps("personal", "owner");
    expect(student.at(-1)?.title).toBe("Upgrade to Student");
    expect(student.some((x) => x.path === "/settings/team")).toBe(false);
    expect(biz.slice(1).every((x) => x.target)).toBe(true);
  });

  it("is hands-on: a practice upload in order, and every page reached by a tap", () => {
    const biz = tourSteps("business", "owner");
    const ids = biz.map((x) => x.id).filter(Boolean);
    expect(ids).toEqual(["practice-add", "practice-read", "practice-result", "practice-delete", "practice-confirm"]);
    // A "Your turn: tap ..." step that changes page leads straight to a step on another page.
    biz.forEach((x, i) => { if (x.doIt?.until === "path") expect(biz[i + 1]?.path).not.toBe(x.path); });
    expect(biz.filter((x) => x.doIt).length).toBeGreaterThanOrEqual(7);
    expect(tourSteps("business", "tax_filer").some((x) => x.id)).toBe(false);
  });

  it("skips owner-only settings for other roles", () => {
    const filer = tourSteps("business", "tax_filer").map((x) => x.path);
    expect(filer).not.toContain("/settings/plan");
    expect(filer).not.toContain("/settings/bank-emails");
  });
});
