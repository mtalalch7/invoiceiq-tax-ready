import type { RecordTxn } from "@/lib/records";
import type { StatementRow } from "@/lib/statements";

export type FilerDocKind = "salary_certificate" | "tax_deduction_certificate" | "property_documents";
export type FilerDoc = { id: string; business_id: string; tax_year: number; kind: string; file_path: string; file_name: string; created_at: string };

export const FILER_DOC_BUCKET = "filer-docs";
export const FILER_DOC_ACCEPT = "application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png";
export const FILER_DOC_MAX_BYTES = 10 * 1024 * 1024;
export const LINK_DAYS = 7;

export const FILER_DOC_KINDS: { kind: FilerDocKind; label: string; hint: string }[] = [
  { kind: "salary_certificate", label: "Salary tax certificate (if salaried)", hint: "From your employer. Your bank shows net salary only; the filer needs gross salary and the tax your employer deducted." },
  { kind: "tax_deduction_certificate", label: "Tax deduction certificates (from banks or companies)", hint: "From your bank (tax on profit on savings) and anyone else who deducted tax from your payments." },
  { kind: "property_documents", label: "Property documents + 236/236K tax receipts (if you bought property)", hint: "Only if you bought or sold property this year: the papers and proof of the advance tax paid." },
];

export type DocStatus = "uploaded" | "needed" | "optional";

/** Which documents this year's records call for. Salary → salary certificate; savings profit or any tax deducted → certificates. */
export function docChecklist(docs: Pick<FilerDoc, "kind">[], txns: Pick<RecordTxn, "tax_category" | "direction" | "tax_deducted" | "status">[]) {
  const confirmed = txns.filter((t) => t.status === "confirmed");
  const hasSalary = confirmed.some((t) => t.direction === "in" && /salary/i.test(t.tax_category ?? ""));
  const hasWithholding = confirmed.some((t) => /profit/i.test(t.tax_category ?? "") || Number(t.tax_deducted ?? 0) > 0);
  const needed: Record<FilerDocKind, boolean> = { salary_certificate: hasSalary, tax_deduction_certificate: hasWithholding, property_documents: false };
  return FILER_DOC_KINDS.map((k) => {
    const files = docs.filter((d) => d.kind === k.kind);
    const status: DocStatus = files.length ? "uploaded" : needed[k.kind] ? "needed" : "optional";
    return { ...k, count: files.length, status };
  });
}

export function validateFilerDoc(file: Pick<File, "name" | "size" | "type">): string | null {
  if (file.size > FILER_DOC_MAX_BYTES) return "That file is over 10 MB.";
  if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return "Please choose a PDF, JPG or PNG file.";
  return null;
}

export function fileExtension(name: string): string {
  const m = /\.(pdf|jpe?g|png)$/i.exec(name);
  return (m?.[1] ?? "pdf").toLowerCase();
}

/** Statement PDFs that belong to the tax year (any overlap with it). */
export function statementsForYear(statements: StatementRow[], start: string, end: string) {
  return statements.filter((s) => s.file_path && s.status !== "failed"
    && (s.period_end ?? s.received_at.slice(0, 10)) >= start && (s.period_start ?? s.received_at.slice(0, 10)) <= end);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** HTML block appended to the filer email: one secure link per document. */
export function linksHtml(links: { label: string; url: string }[], days = LINK_DAYS): string {
  if (!links.length) return "";
  const items = links.map((l) => `<li><a href="${esc(l.url)}">${esc(l.label)}</a></li>`).join("");
  return `<p><strong>Documents</strong> (secure links, open for ${days} days):</p><ul>${items}</ul>`;
}
