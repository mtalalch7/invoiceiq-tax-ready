import { describe, expect, it } from "vitest";
import { passwordChecks, passwordOk } from "@/lib/password";

describe("password rules", () => {
  it("needs 8 characters; letters+numbers is only a hint", () => {
    expect(passwordOk("short1")).toBe(false);
    expect(passwordOk("longenough")).toBe(true);
    expect(passwordChecks("longenough")[1]?.ok).toBe(false);
    expect(passwordChecks("longenough9").every((c) => c.ok)).toBe(true);
    expect(passwordOk("x".repeat(73))).toBe(false);
  });
});
