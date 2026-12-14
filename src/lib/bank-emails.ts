export const GMAIL_CONFIRM_PREFIX = "https://mail-settings.google.com/";

export function inboxAddress(token: string): string {
  return `invoiceiq.inbox+${token}@gmail.com`;
}

/** Gmail now sends a confirmation link instead of a number; only trust Google's own link. */
export function forwardingConfirmation(code: string | null | undefined): { kind: "none" } | { kind: "link"; url: string } | { kind: "code"; code: string } {
  const value = code?.trim();
  if (!value) return { kind: "none" };
  if (value.startsWith(GMAIL_CONFIRM_PREFIX)) return { kind: "link", url: value };
  if (/^https?:\/\//i.test(value)) return { kind: "none" };
  return { kind: "code", code: value };
}

export const MAX_STATEMENT_BYTES = 10 * 1024 * 1024;

export function validateStatementFile(file: { name: string; size: number; type: string }): string | null {
  if (!file.name.toLowerCase().endsWith(".pdf") || (file.type && file.type !== "application/pdf")) return "Choose a PDF file.";
  if (file.size > MAX_STATEMENT_BYTES) return "The file must be 10 MB or smaller.";
  return null;
}
