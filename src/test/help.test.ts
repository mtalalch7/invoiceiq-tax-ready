import { describe, expect, it } from "vitest";
import { helpSendError, validateHelpMessage } from "@/lib/help";

describe("help messages", () => {
  it("needs a real message", () => {
    expect(validateHelpMessage("hi")).toContain("a little more");
    expect(validateHelpMessage("My bill upload keeps failing")).toBeNull();
    expect(validateHelpMessage("x".repeat(2001))).toContain("under");
  });
  it("explains a missing table", () => {
    expect(helpSendError({ code: "PGRST205", message: "Could not find the table" })).toContain("aren't switched on yet");
  });
});
