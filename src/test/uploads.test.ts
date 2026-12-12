import { describe, expect, it } from "vitest";
import {
  EXTRACTION_TIMEOUT_MS,
  MAX_BILL_FILE_BYTES,
  approvalStatus,
  reviewStatus,
  extractionOutcome,
  validateBillFile,
  webhookMessage,
} from "@/lib/uploads";

describe("bill uploads", () => {
  it("accepts JPG, PNG and PDF files", () => {
    expect(validateBillFile({ name: "bill.jpg", size: 100, type: "image/jpeg" })).toBeNull();
    expect(validateBillFile({ name: "bill.png", size: 100, type: "image/png" })).toBeNull();
    expect(validateBillFile({ name: "bill.pdf", size: 100, type: "application/pdf" })).toBeNull();
  });

  it("rejects unsupported file types", () => {
    expect(validateBillFile({ name: "bill.gif", size: 100, type: "image/gif" })).toBe("Choose a JPG, PNG or PDF file.");
  });

  it("rejects files over 10 MB", () => {
    expect(validateBillFile({ name: "bill.pdf", size: MAX_BILL_FILE_BYTES + 1, type: "application/pdf" })).toBe("Each file must be 10 MB or smaller.");
  });

  it("waits 60 seconds before timing out extraction", () => {
    expect(EXTRACTION_TIMEOUT_MS).toBe(60_000);
  });
});

describe("extraction replies", () => {
  it("marks a needs_review reply as needing a look", () => {
    expect(extractionOutcome({ status: "needs_review" })).toBe("needs_review");
  });

  it("marks successful replies as saved", () => {
    expect(extractionOutcome({ success: true, status: "read" })).toBe("saved");
  });

  it("shows the message returned with a 402 reply", () => {
    expect(webhookMessage({ message: "Your monthly reads are used up." }, "Fallback")).toBe("Your monthly reads are used up.");
  });
});

describe("review approval", () => {
  it("sets approved bills to unpaid", () => {
    expect(approvalStatus("bill")).toBe("unpaid");
  });

  it("sets approved transactions to confirmed", () => {
    expect(approvalStatus("transaction")).toBe("confirmed");
  });

  it("marks rejected bills as rejected without deleting them", () => {
    expect(reviewStatus("bill", "reject")).toBe("rejected");
  });

  it("marks rejected transactions as rejected without deleting them", () => {
    expect(reviewStatus("transaction", "reject")).toBe("rejected");
  });
});
