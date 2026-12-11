import { describe, it, expect } from "vitest";
import { validateStudent } from "@/lib/onboarding";

const ok = { firstName: "Ali", allowanceDay: "5", budget: "20000", sources: ["Allowance"] };
describe("validateStudent", () => {
  it("accepts valid input", () => expect(validateStudent(ok)).toBeNull());
  it("rejects allowance day 0", () => expect(validateStudent({ ...ok, allowanceDay: "0" })).not.toBeNull());
  it("rejects allowance day 32", () => expect(validateStudent({ ...ok, allowanceDay: "32" })).not.toBeNull());
  it("accepts allowance day 31", () => expect(validateStudent({ ...ok, allowanceDay: "31" })).toBeNull());
});
