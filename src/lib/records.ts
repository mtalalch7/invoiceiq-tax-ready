export type RecordBill = {
  id: string; business_id: string; vendor: string | null; invoice_no: string | null;
  bill_date: string | null; due_date: string | null; total: number | null; tax: number | null;
  category: string | null; status: string; file_path: string | null;
};
export type RecordTxn = {
  id: string; business_id: string; bank_name: string | null; account_last4: string | null;
  txn_date: string; description: string | null; counterparty: string | null; direction: string;
  amount: number; category: string | null; tax_category: string | null; tax_deducted: number;
  source: string; note: string | null; status: string; bill_id?: string | null;
};

export const EXPORT_ROLES = ["owner", "accountant"] as const;
export function canExport(role: string | null | undefined): boolean {
  return role === "owner" || role === "accountant";
}
export function exportLocked(plan: string | null | undefined): boolean {
  return !plan || plan === "free";
}
/** Bills count as confirmed once approved: unpaid or paid. */
export const CONFIRMED_BILL_STATUSES = ["unpaid", "paid"];

export function bankLabel(t: Pick<RecordTxn, "bank_name" | "account_last4">): string {
  const name = t.bank_name ?? "";
  const last4 = t.account_last4 ? `••${t.account_last4}` : "";
  return [name, last4].filter(Boolean).join(" ") || "Unknown";
}

export const NET_SALARY_NOTE = "Net salary – attach salary certificate";
export const SAVINGS_PROFIT_NOTE = "Tax deducted by bank – attach tax deduction certificate";

/** What a tax filer needs alongside this line (a bank statement alone isn't enough for these). */
export function filerNoteForCategory(taxCategory: string | null | undefined, direction = "in"): string {
  if (direction !== "in" || !taxCategory) return "";
  if (/salary/i.test(taxCategory)) return NET_SALARY_NOTE;
  if (/profit on savings|savings profit|profit/i.test(taxCategory)) return SAVINGS_PROFIT_NOTE;
  return "";
}

export function transactionSheetRows(txns: RecordTxn[]) {
  return txns.filter((t) => t.status === "confirmed").map((t) => ({
    "Date": t.txn_date,
    "Bank / account": bankLabel(t),
    "Description": t.description ?? "",
    "Counterparty": t.counterparty ?? "",
    "In (PKR)": t.direction === "in" ? Number(t.amount) : null,
    "Out (PKR)": t.direction === "out" ? Number(t.amount) : null,
    "Category": t.category ?? "",
    "Tax category": t.tax_category ?? "",
    "Tax deducted (PKR)": Number(t.tax_deducted ?? 0),
    "Source": t.source,
    "Note": t.note ?? "",
    "Filer note": filerNoteForCategory(t.tax_category, t.direction),
  }));
}

export function billSheetRows(bills: RecordBill[]) {
  return bills.filter((b) => CONFIRMED_BILL_STATUSES.includes(b.status)).map((b) => ({
    "Date": b.bill_date ?? "", "Vendor": b.vendor ?? "", "Invoice no": b.invoice_no ?? "",
    "Due date": b.due_date ?? "", "Total (PKR)": b.total ?? null, "Tax (PKR)": b.tax ?? null,
    "Category": b.category ?? "", "Status": b.status === "paid" ? "Paid" : "Unpaid",
  }));
}

export function taxSummaryRows(txns: RecordTxn[]) {
  const totals = new Map<string, { in: number; out: number; tax: number }>();
  for (const t of txns) {
    if (t.status !== "confirmed") continue;
    const key = t.tax_category || "Uncategorised";
    const row = totals.get(key) ?? { in: 0, out: 0, tax: 0 };
    if (t.direction === "in") row.in += Number(t.amount); else row.out += Number(t.amount);
    row.tax += Number(t.tax_deducted ?? 0);
    totals.set(key, row);
  }
  return [...totals.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => ({
    "Tax category": k, "In (PKR)": v.in, "Out (PKR)": v.out, "Tax deducted (PKR)": v.tax,
    "Filer note": v.in > 0 ? filerNoteForCategory(k) : "",
  }));
}

const TXN_HEADER = ["Date", "Bank / account", "Description", "Counterparty", "In (PKR)", "Out (PKR)", "Category", "Tax category", "Tax deducted (PKR)", "Source", "Note", "Filer note"];
const BILL_HEADER = ["Date", "Vendor", "Invoice no", "Due date", "Total (PKR)", "Tax (PKR)", "Category", "Status"];
const SUMMARY_HEADER = ["Tax category", "In (PKR)", "Out (PKR)", "Tax deducted (PKR)", "Filer note"];

/** Build and download the Records workbook (Transactions, Bills, Summary). SheetJS loads on click. */
export async function downloadRecordsWorkbook(bills: RecordBill[], txns: RecordTxn[], filename: string) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(transactionSheetRows(txns), { header: TXN_HEADER }), "Transactions");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(billSheetRows(bills), { header: BILL_HEADER }), "Bills");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(taxSummaryRows(txns), { header: SUMMARY_HEADER }), "Summary");
  XLSX.writeFile(wb, filename);
}
