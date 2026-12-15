export const MAX_BILL_FILE_BYTES = 10 * 1024 * 1024;
export const EXTRACTION_TIMEOUT_MS = 60_000;
export const BILL_FILE_ACCEPT = "image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf";
export const FILE_READ_ERROR = "We couldn't read this file. It is saved, nothing is lost.";

const extensions = ["jpg", "jpeg", "png", "pdf"] as const;
type BillExtension = (typeof extensions)[number];

const mimeForExtension: Record<BillExtension, string[]> = {
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  png: ["image/png"],
  pdf: ["application/pdf"],
};

export function billExtension(name: string): BillExtension | null {
  const extension = name.split(".").pop()?.toLowerCase();
  return extensions.includes(extension as BillExtension) ? (extension as BillExtension) : null;
}

export function validateBillFile(file: { name: string; size: number; type: string }): string | null {
  const extension = billExtension(file.name);
  if (!extension) return "Choose a JPG, PNG or PDF file.";
  if (file.size > MAX_BILL_FILE_BYTES) return "Each file must be 10 MB or smaller.";
  if (file.type && !mimeForExtension[extension].includes(file.type.toLowerCase())) {
    return "The file type does not match its file name.";
  }
  return null;
}

export type ExtractionOutcome = "saved" | "needs_review" | "failed";

export function extractionOutcome(payload: unknown): ExtractionOutcome {
  if (payload === null || payload === undefined) return "saved";
  const serialized = typeof payload === "string" ? payload : JSON.stringify(payload);
  const normalized = serialized.toLowerCase();
  if (/"success"\s*:\s*false/.test(normalized) || /"status"\s*:\s*"(failed|error)"/.test(normalized)) {
    return "failed";
  }
  if (normalized.includes("needs_review") || normalized.includes("needs review") || normalized.includes("needs a look")) {
    return "needs_review";
  }
  if (typeof payload === "string" && /^(failed|error)$/i.test(payload.trim())) return "failed";
  return "saved";
}

export function webhookMessage(payload: unknown, fallback: string): string {
  if (typeof payload === "string" && payload.trim()) return payload.trim();
  if (Array.isArray(payload)) return payload.length ? webhookMessage(payload[0], fallback) : fallback;
  if (payload && typeof payload === "object") {
    const body = payload as Record<string, unknown>;
    for (const key of ["message", "error", "detail"]) {
      const value = body[key];
      if (typeof value === "string" && value.trim()) return value.trim();
    }
  }
  return fallback;
}

export function approvalStatus(kind: "bill"): "unpaid";
export function approvalStatus(kind: "transaction"): "confirmed";
export function approvalStatus(kind: "bill" | "transaction"): "unpaid" | "confirmed" {
  return kind === "bill" ? "unpaid" : "confirmed";
}

export function reviewStatus(kind: "bill" | "transaction", action: "reject"): "rejected";
export function reviewStatus(kind: "bill", action: "approve"): "unpaid";
export function reviewStatus(kind: "transaction", action: "approve"): "confirmed";
export function reviewStatus(
  kind: "bill" | "transaction",
  action: "approve" | "reject",
): "unpaid" | "confirmed" | "rejected" {
  if (action === "reject") return "rejected";
  return kind === "bill" ? "unpaid" : "confirmed";
}

export type ReadError = { status: "failed" | "limit"; message: string; retry: boolean };

/**
 * What to show when the reading service replies with an error status.
 * 401/403/422 carry a message written for the user (e.g. "This PDF is a scanned picture...")
 * and retrying won't help, so we show that text with no Retry. 402 means the plan's reads
 * are used up. Anything else (503, 500, ...) gets the generic message and a Retry button.
 */
export function readErrorFor(httpStatus: number, payload: unknown): ReadError {
  if (httpStatus === 402) {
    return { status: "limit", message: webhookMessage(payload, "You have used all the reads in your plan."), retry: false };
  }
  if (httpStatus === 401 || httpStatus === 403 || httpStatus === 422) {
    return { status: "failed", message: webhookMessage(payload, FILE_READ_ERROR), retry: false };
  }
  return { status: "failed", message: FILE_READ_ERROR, retry: true };
}

/** Sample bills (from "Try a sample bill") are stored as <business>/sample-<uuid>.<ext>. */
export const SAMPLE_BILL_PREFIX = "sample-";
export const SAMPLE_BILL_BLOCKED = "This is a made-up sample bill, so it can't be approved. Reject it to clear it.";

export function isSampleBill(filePath: string | null | undefined): boolean {
  return !!filePath && /(^|\/)sample-[^/]+$/.test(filePath);
}

export type ReadBill = { vendor: string | null; total: number | null; due_date: string | null; bill_date: string | null };

const niceDay = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** "Vendor · Rs 6,650 · due 19 Dec 2026" — what we read from an uploaded bill. */
export function billSummary(b: ReadBill): string {
  const parts = [b.vendor?.trim() || "Unknown shop"];
  if (b.total != null) parts.push(`Rs ${Number(b.total).toLocaleString("en-PK")}`);
  if (b.due_date) parts.push(`due ${niceDay(b.due_date)}`);
  else if (b.bill_date) parts.push(niceDay(b.bill_date));
  return parts.join(" · ");
}
