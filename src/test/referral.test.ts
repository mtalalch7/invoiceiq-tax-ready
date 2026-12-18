import { describe, expect, it } from "vitest";
import { normalizeReferralCode, referralCodeFor, referralErrorText, referralLink, referralNotSetUp } from "@/lib/referral";

describe("referral codes", () => {
  it("makes a code from the user id like the database does", () => {
    expect(referralCodeFor("3f9a1c2b-0000-4000-8000-000000000000")).toBe("IQ3F9A1C");
  });
  it("accepts codes typed loosely and rejects others", () => {
    expect(normalizeReferralCode(" iq3f9a1c ")).toBe("IQ3F9A1C");
    expect(normalizeReferralCode("IQ-3F9-A1C")).toBe("IQ3F9A1C");
    expect(normalizeReferralCode("IQ3F9A1")).toBeNull();
    expect(normalizeReferralCode("AB3F9A1C")).toBeNull();
    expect(normalizeReferralCode("")).toBeNull();
  });
  it("builds a sign-up link", () => {
    expect(referralLink("https://x.app", "IQ3F9A1C")).toBe("https://x.app/auth?mode=signup&ref=IQ3F9A1C");
  });
  it("explains errors in plain words", () => {
    expect(referralNotSetUp({ code: "PGRST202" })).toBe(true);
    expect(referralErrorText({ code: "PGRST202" })).toMatch(/referral_codes.sql/);
    expect(referralErrorText({ message: "that is your own code" })).toMatch(/your own code/);
    expect(referralErrorText({ message: "invalid code" })).toMatch(/doesn't look right/);
  });
});
