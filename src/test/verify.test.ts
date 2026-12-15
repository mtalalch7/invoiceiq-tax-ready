import { describe, expect, it } from "vitest";
import { isVerified, openedFromEmailLink } from "@/lib/verify";

function token(amr: unknown) {
  const b64 = btoa(JSON.stringify({ amr })).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `x.${b64}.y`;
}

describe("account verification", () => {
  it("counts Google sign-in or a clicked email link as verified", () => {
    expect(isVerified({ app_metadata: { providers: ["email"] }, user_metadata: {} })).toBe(false);
    expect(isVerified({ app_metadata: { providers: ["email", "google"] }, user_metadata: {} })).toBe(true);
    expect(isVerified({ app_metadata: { provider: "email" }, user_metadata: { email_verified_by_link: true } })).toBe(true);
    expect(isVerified(null)).toBe(false);
  });
  it("only accepts a fresh email-link sign-in", () => {
    const now = 1_800_000_000;
    expect(openedFromEmailLink(token([{ method: "otp", timestamp: now - 60 }]), now)).toBe(true);
    expect(openedFromEmailLink(token([{ method: "otp", timestamp: now - 3600 }]), now)).toBe(false);
    expect(openedFromEmailLink(token([{ method: "password", timestamp: now }]), now)).toBe(false);
    expect(openedFromEmailLink("garbage", now)).toBe(false);
  });
});
