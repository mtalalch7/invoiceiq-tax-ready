import type { GridRow } from "@/lib/statements";
import { FILER_DOC_KINDS, type FilerDocKind } from "@/lib/filer-docs";

/** Status of each filer document on the checklist. */
export type DocItemStatus = "uploaded" | "not_yet" | "not_needed";
export const DOC_STATUS_LABEL: Record<DocItemStatus, string> = { uploaded: "Uploaded", not_yet: "Not yet", not_needed: "Not needed" };

export function docItems(docs: { kind: string }[], skipped: string[]) {
  return FILER_DOC_KINDS.map((k) => {
    const count = docs.filter((d) => d.kind === k.kind).length;
    const status: DocItemStatus = count > 0 ? "uploaded" : skipped.includes(k.kind) ? "not_needed" : "not_yet";
    return { ...k, count, status };
  });
}

export type MissingItem =
  | { kind: "statement"; text: string }
  | { kind: "locked"; text: string }
  | { kind: "document"; text: string; doc: FilerDocKind }
  | { kind: "review"; text: string };

/** Weights: bank statements 50%, filer documents 30%, nothing left in Review 20%. */
export const WEIGHTS = { statements: 50, documents: 30, review: 20 };

/**
 * How complete the tax file is, from data we already have.
 * Statements: months so far in the tax year (July to June) with a statement, across every account.
 * Documents: checklist items uploaded, leaving out the ones marked "Not needed".
 * Review: full marks when nothing is waiting; each waiting item takes off a tenth.
 */
export function readiness(grid: GridRow[], items: { kind: FilerDocKind; label: string; status: DocItemStatus }[], reviewCount: number) {
  const cells = grid.flatMap((r) => r.months.filter((m) => m.state !== "future").map((m) => ({ ...m, account: r.label })));
  const stmt = grid.length === 0 ? 0 : cells.length === 0 ? 1 : cells.filter((c) => c.state === "received").length / cells.length;
  const needed = items.filter((i) => i.status !== "not_needed");
  const docs = needed.length === 0 ? 1 : needed.filter((i) => i.status === "uploaded").length / needed.length;
  const review = Math.max(0, 1 - reviewCount / 10);
  const score = Math.round(WEIGHTS.statements * stmt + WEIGHTS.documents * docs + WEIGHTS.review * review);

  const missing: MissingItem[] = [];
  if (grid.length === 0) missing.push({ kind: "statement", text: "No bank statements yet" });
  for (const r of grid) {
    const gone = r.months.filter((m) => m.state === "missing").map((m) => m.label);
    const locked = r.months.filter((m) => m.state === "locked").map((m) => m.label);
    if (gone.length) missing.push({ kind: "statement", text: `${r.label}: statement missing for ${gone.join(", ")}` });
    if (locked.length) missing.push({ kind: "locked", text: `${r.label}: ${locked.join(", ")} still locked with a password` });
  }
  for (const i of items) if (i.status === "not_yet") missing.push({ kind: "document", text: i.label, doc: i.kind });
  if (reviewCount > 0) missing.push({ kind: "review", text: `${reviewCount} ${reviewCount === 1 ? "item is" : "items are"} waiting in Review` });
  return { score, parts: { statements: stmt, documents: docs, review }, missing };
}
