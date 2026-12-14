import { describe, expect, it } from "vitest";
import { forwardingConfirmation, inboxAddress, validateStatementFile } from "@/lib/bank-emails";

describe("bank emails", () => {
  it("builds the private inbox address", () => {
    expect(inboxAddress("6ae26accb2db")).toBe("invoiceiq.inbox+6ae26accb2db@gmail.com");
  });

  it("shows Gmail's link as a button and a number as a code", () => {
    expect(forwardingConfirmation("https://mail-settings.google.com/mail/vf-abc")).toEqual({ kind: "link", url: "https://mail-settings.google.com/mail/vf-abc" });
    expect(forwardingConfirmation("123456789")).toEqual({ kind: "code", code: "123456789" });
    expect(forwardingConfirmation(null)).toEqual({ kind: "none" });
  });

  it("never turns a non-Google link into a button", () => {
    expect(forwardingConfirmation("https://evil.example.com/x")).toEqual({ kind: "none" });
  });

  it("only takes PDF statements up to 10 MB", () => {
    expect(validateStatementFile({ name: "s.pdf", size: 100, type: "application/pdf" })).toBeNull();
    expect(validateStatementFile({ name: "s.png", size: 100, type: "image/png" })).toBe("Choose a PDF file.");
    expect(validateStatementFile({ name: "s.pdf", size: 11 * 1024 * 1024, type: "application/pdf" })).toBe("The file must be 10 MB or smaller.");
  });
});
