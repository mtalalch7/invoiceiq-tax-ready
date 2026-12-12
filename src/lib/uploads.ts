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
