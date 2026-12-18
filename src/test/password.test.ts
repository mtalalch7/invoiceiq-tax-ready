import { describe, expect, it } from "vitest";
import { looksLikeCapsLock, passwordChecks, passwordOk } from "@/lib/password";

describe("password rules", () => {
  it("needs 8 characters; letters+numbers is only a hint", () => {
    expect(passwordOk("short1")).toBe(false);
    expect(passwordOk("longenough")).toBe(true);
    expect(passwordChecks("longenough")[1]?.ok).toBe(false);
    expect(passwordChecks("longenough9").every((c) => c.ok)).toBe(true);
    expect(passwordOk("x".repeat(73))).toBe(false);
  });
});

describe("sample bills", () => {
  it("are recognised by their file name", async () => {
    const { isSampleBill } = await import("@/lib/uploads");
    expect(isSampleBill("biz/sample-123.png")).toBe(true);
    expect(isSampleBill("biz/123.png")).toBe(false);
    expect(isSampleBill("biz/my-sample-123.png")).toBe(false);
    expect(isSampleBill(null)).toBe(false);
  });
});

describe("caps lock guess for phones", () => {
  it("warns when the last letters typed are capitals", () => {
    expect(looksLikeCapsLock("PASSW")).toBe(true);
    expect(looksLikeCapsLock("myPASS")).toBe(true);
    expect(looksLikeCapsLock("Password1")).toBe(false);
    expect(looksLikeCapsLock("P")).toBe(false);
    expect(looksLikeCapsLock("abC")).toBe(false);
    expect(looksLikeCapsLock("123")).toBe(false);
  });
});
