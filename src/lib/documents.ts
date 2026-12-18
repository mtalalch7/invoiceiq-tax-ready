/** "Your uploads": every file the user uploaded, with what InvoiceIQ made of it. Kept pure so it can be tested. */

export type DocBill = {
  id: string; vendor: string | null; total: number | null; bill_date: string | null; status: string;
  file_path: string | null; created_at: string;
};
export type DocTxn = { bill_id: string | null; direction: string; amount: number; status: string };

export type DocType = "paid" | "to_pay" | "part_paid" | "money_in" | "review" | "rejected";

export const DOC_TYPE_LABEL: Record<DocType, string> = {
  paid: "Paid", to_pay: "To pay", part_paid: "Part paid", money_in: "Money in", review: "Needs review", rejected: "Rejected",
};

/** What a file became: a paid bill, one still to pay (or part paid), money received, waiting in Review, or rejected. */
export function docType(bill: DocBill, txns: DocTxn[]): DocType {
  const linked = txns.filter((t) => t.bill_id === bill.id && t.status === "confirmed");
  if (bill.status === "needs_review") return "review";
  if (bill.status === "paid") return "paid";
  if (bill.status === "unpaid") return linked.some((t) => t.direction === "out" && Number(t.amount) > 0) ? "part_paid" : "to_pay";
  // "Money I received" uploads are kept as a rejected bill with an incoming payment linked to it.
  if (linked.some((t) => t.direction === "in")) return "money_in";
  return "rejected";
}

export const isPdf = (path: string | null | undefined) => Boolean(path && path.toLowerCase().endsWith(".pdf"));

/** Group files by the month they were uploaded, newest first, e.g. "December 2026". */
export function byUploadMonth<T extends { created_at: string }>(docs: T[]): { month: string; docs: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const d of [...docs].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    const label = new Date(d.created_at).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    groups.set(label, [...(groups.get(label) ?? []), d]);
  }
  return [...groups.entries()].map(([month, docs]) => ({ month, docs }));
}
