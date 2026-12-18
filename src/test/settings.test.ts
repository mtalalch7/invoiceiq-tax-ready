import { describe, expect, it } from "vitest";
import { invitableRoles, plansForAccount, isOwner, readsUsedThisMonth, sortPlans, validInviteEmail } from "@/lib/settings";
import { FILE_READ_ERROR, readErrorFor } from "@/lib/uploads";

describe("plan settings", () => {
  it("only treats the owner as owner", () => {
    expect(isOwner("owner")).toBe(true);
    expect(isOwner("accountant")).toBe(false);
    expect(isOwner(undefined)).toBe(false);
  });

  it("orders plans from cheapest", () => {
    const plans = [
      { id: "pro", price_pkr: 1500, monthly_reads: 300 },
      { id: "free", price_pkr: 0, monthly_reads: 15 },
      { id: "student", price_pkr: 500, monthly_reads: 150 },
    ];
    expect(sortPlans(plans).map((p) => p.id)).toEqual(["free", "student", "pro"]);
  });

  it("counts reads only for the current month", () => {
    const today = new Date(2026, 11, 15);
    expect(readsUsedThisMonth(12, "2026-12-01", today)).toBe(12);
    expect(readsUsedThisMonth(12, "2026-11", today)).toBe(0);
    expect(readsUsedThisMonth(5, null, today)).toBe(5);
  });

  it("offers only the roles the plan allows", () => {
    expect(invitableRoles({ invite_roles: [] })).toEqual([]);
    expect(invitableRoles({ invite_roles: ["accountant", "tax_filer"] }).map((r) => r.value)).toEqual(["accountant", "tax_filer"]);
  });

  it("offers Student to personal accounts and Business Pro to businesses", () => {
    const plans = [{ id: "free" }, { id: "student" }, { id: "pro" }];
    expect(plansForAccount(plans, "personal").map((p) => p.id)).toEqual(["free", "student"]);
    expect(plansForAccount(plans, "business").map((p) => p.id)).toEqual(["free", "pro"]);
  });

  it("offers the tax season pass to personal accounts only", () => {
    const plans = [{ id: "free" }, { id: "student" }, { id: "tax_season" }, { id: "pro" }];
    expect(plansForAccount(plans, "personal").map((p) => p.id)).toEqual(["free", "student", "tax_season"]);
    expect(plansForAccount(plans, "business").map((p) => p.id)).toEqual(["free", "pro"]);
  });

  it("checks invite emails", () => {
    expect(validInviteEmail("filer@example.com")).toBe(true);
    expect(validInviteEmail("not an email")).toBe(false);
  });
});

describe("reading errors on upload", () => {
  const scanned = { error: "This PDF is a scanned picture, so we can't read its text. Please upload a photo or screenshot of the bill instead." };

  it("shows the service's own text for a 422 with no retry", () => {
    expect(readErrorFor(422, scanned)).toEqual({ status: "failed", message: scanned.error, retry: false });
  });

  it("shows the sign-in text for a 401 with no retry", () => {
    expect(readErrorFor(401, { message: "Please sign in again." })).toEqual({ status: "failed", message: "Please sign in again.", retry: false });
  });

  it("treats 402 as a plan limit with no retry", () => {
    expect(readErrorFor(402, { error: "You have used all 15 reads this month." })).toEqual({ status: "limit", message: "You have used all 15 reads this month.", retry: false });
  });

  it("keeps the generic message and Retry for 503 and other errors", () => {
    expect(readErrorFor(503, { message: "The account service is unavailable." })).toEqual({ status: "failed", message: FILE_READ_ERROR, retry: true });
    expect(readErrorFor(500, "oops")).toEqual({ status: "failed", message: FILE_READ_ERROR, retry: true });
  });
});

describe("accountDeleteError", () => {
  it("explains when the delete_my_account function isn't installed yet", async () => {
    const { accountDeleteError } = await import("@/lib/settings");
    expect(accountDeleteError({ code: "PGRST202", message: "Could not find the function" })).toContain("isn't switched on yet");
    expect(accountDeleteError({ code: "42501", message: "denied" })).toContain("denied");
  });
});
