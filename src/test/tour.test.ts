import { describe, expect, it } from "vitest";
import { markTourOffer, markTourSeen, shouldOfferTour, tourSteps } from "@/lib/tour";

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

describe("welcome tour", () => {
  it("is offered once after onboarding, then never again", () => {
    const s = memory();
    expect(shouldOfferTour(s)).toBe(false);
    markTourOffer(s);
    expect(shouldOfferTour(s)).toBe(true);
    markTourSeen(s);
    expect(shouldOfferTour(s)).toBe(false);
  });

  it("ends on the right plan for each account type", () => {
    expect(tourSteps("business", true).at(-1)?.body).toContain("Pro");
    expect(tourSteps("personal", true).at(-1)?.body).toContain("Student");
    expect(tourSteps("business", false).at(-1)?.body).toContain("Only the account owner");
    expect(tourSteps("business", true).at(-1)?.to).toBe("/settings/plan");
  });
});
