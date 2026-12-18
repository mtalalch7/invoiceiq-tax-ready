/** Invoice maker: pure helpers for totals, numbering, the WhatsApp message and the list kept on this device. */
export type InvoiceLine = { description: string; qty: number; price: number };
export type Invoice = {
  id: string; number: string; customer: string; phone: string; date: string; due: string | null;
  lines: InvoiceLine[]; taxPct: number; discount: number; note: string; status: "sent" | "paid"; paidOn?: string;
};

export function invoiceTotals(lines: InvoiceLine[], taxPct: number, discount: number) {
  const subtotal = lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.price) || 0), 0);
  const afterDiscount = Math.max(0, subtotal - (Number(discount) || 0));
  const tax = Math.round(afterDiscount * ((Number(taxPct) || 0) / 100));
  return { subtotal, discount: subtotal - afterDiscount, tax, total: afterDiscount + tax };
}

/** INV-20261218-3 style: date, then the next number for that day. */
export function nextInvoiceNumber(existing: string[], date: string): string {
  const prefix = `INV-${date.replace(/-/g, "")}-`;
  const used = existing.filter((n) => n.startsWith(prefix)).map((n) => parseInt(n.slice(prefix.length), 10)).filter((n) => n > 0);
  return `${prefix}${(used.length ? Math.max(...used) : 0) + 1}`;
}

/** Pakistani numbers to the international form wa.me wants: 0300 1234567 → 923001234567. */
export function waPhone(raw: string): string | null {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0") && d.length === 11) d = `92${d.slice(1)}`;
  if (d.length === 10 && d.startsWith("3")) d = `92${d}`;
  return d.length >= 10 && d.length <= 15 ? d : null;
}

const pk = (n: number) => `Rs ${Math.round(n).toLocaleString("en-PK")}`;

export function invoiceMessage(inv: Invoice, business: string, niceDate: (s: string) => string): string {
  const t = invoiceTotals(inv.lines, inv.taxPct, inv.discount);
  const items = inv.lines.filter((l) => l.description.trim()).map((l) => `• ${l.description.trim()} × ${l.qty}: ${pk(l.qty * l.price)}`).join("\n");
  return [
    `Assalam o Alaikum ${inv.customer || ""},`.replace(" ,", ","),
    ``,
    `Invoice ${inv.number} from ${business}, dated ${niceDate(inv.date)}:`,
    items,
    t.discount ? `Discount: −${pk(t.discount)}` : "",
    t.tax ? `Tax (${inv.taxPct}%): ${pk(t.tax)}` : "",
    `*Total: ${pk(t.total)}*`,
    inv.due ? `Please pay by ${niceDate(inv.due)}.` : "",
    inv.note.trim() ? inv.note.trim() : "",
    ``,
    `Thank you!`,
  ].filter((x, i, a) => x !== "" || (a[i - 1] !== "" && i > 0)).join("\n").trim();
}

export function waLink(phone: string | null, text: string): string {
  return `https://wa.me/${phone ?? ""}?text=${encodeURIComponent(text)}`;
}

const key = (businessId: string) => `invoiceiq-invoices-${businessId}`;
export function loadInvoices(businessId: string): Invoice[] {
  try { return JSON.parse(localStorage.getItem(key(businessId)) ?? "[]") as Invoice[]; } catch { return []; }
}
export function saveInvoices(businessId: string, list: Invoice[]): void {
  try { localStorage.setItem(key(businessId), JSON.stringify(list.slice(0, 200))); } catch { /* storage full or private mode */ }
}
