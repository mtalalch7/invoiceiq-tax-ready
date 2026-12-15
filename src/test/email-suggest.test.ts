import { describe, expect, it } from "vitest";
import { emailSuggestions } from "@/lib/email-suggest";

describe("emailSuggestions", () => {
  it("shows nothing until @ is typed", () => {
    expect(emailSuggestions("ali")).toEqual([]);
  });
  it("puts gmail first right after @", () => {
    const s = emailSuggestions("ali@");
    expect(s[0]).toBe("ali@gmail.com");
    expect(s).toContain("ali@yahoo.com");
    expect(s).toContain("ali@outlook.com");
  });
  it("narrows as you type and stops once complete", () => {
    expect(emailSuggestions("ali@ya")).toEqual(["ali@yahoo.com"]);
    expect(emailSuggestions("ali@gmail.com")).toEqual([]);
    expect(emailSuggestions("ali@lums.edu.pk")).toEqual([]);
  });
});
