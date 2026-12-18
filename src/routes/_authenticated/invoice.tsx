import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, FilePlus2, MessageCircle, Plus, Printer, Trash2 } from "lucide-react";
import { WorkspaceHeader } from "@/components/workspace-header";
import { useWorkspace } from "@/lib/workspace";
import { supabase } from "@/lib/supabase";
import { formatPkr } from "@/lib/settings";
import { isoDate, niceDate } from "@/lib/insights";
import { adjustCash, cashDelta } from "@/lib/money-flow";
import {
  invoiceMessage, invoiceTotals, loadInvoices, nextInvoiceNumber, saveInvoices, waLink, waPhone, type Invoice, type InvoiceLine,
} from "@/lib/invoice";

export const Route = createFileRoute("/_authenticated/invoice")({
  head: () => ({
    meta: [
      { title: "New invoice — InvoiceIQ" },
      { name: "description", content: "Make an invoice, send it on WhatsApp or as a PDF, and record the sale when you're paid." },
      { property: "og:title", content: "New invoice — InvoiceIQ" },
      { property: "og:description", content: "Make an invoice and send it on WhatsApp." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: InvoicePage,
});

const input = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-hidden focus:ring-2 focus:ring-ring";
const full = (s: string) => `${niceDate(s)} ${s.slice(0, 4)}`;

function blank(existing: Invoice[]): Invoice {
  const date = isoDate(new Date());
  const due = new Date(); due.setDate(due.getDate() + 7);
  return {
    id: crypto.randomUUID(), number: nextInvoiceNumber(existing.map((i) => i.number), date), customer: "", phone: "", date, due: isoDate(due),
    lines: [{ description: "", qty: 1, price: 0 }], taxPct: 0, discount: 0, note: "", status: "sent",
  };
}

function InvoicePage() {
  const w = useWorkspace();
  const biz = w.data?.business;
  const role = w.data?.membership.role;
  const qc = useQueryClient();
  const [list, setList] = useState<Invoice[]>([]);
  const [inv, setInv] = useState<Invoice | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!biz) return;
    const l = loadInvoices(biz.id);
    setList(l);
    setInv(blank(l));
  }, [biz?.id]);

  const totals = useMemo(() => (inv ? invoiceTotals(inv.lines, inv.taxPct, inv.discount) : null), [inv]);

  const markPaid = useMutation({
    mutationFn: async (i: Invoice) => {
      const t = invoiceTotals(i.lines, i.taxPct, i.discount);
      if (!(t.total > 0)) throw new Error("This invoice has no amount.");
      const { error: e } = await supabase.from("transactions").insert({
        business_id: biz!.id, amount: t.total, direction: "in", source: "manual", status: "confirmed",
        txn_date: isoDate(new Date()), counterparty: i.customer.trim() || null,
        description: `Invoice ${i.number}${i.customer.trim() ? ` to ${i.customer.trim()}` : ""}`, category: "Sales", note: `Paid invoice ${i.number}`,
      });
      if (e) throw e;
      await adjustCash(biz!.id, cashDelta("received", t.total));
      return i;
    },
    onSuccess: async (i) => {
      const next = list.map((x) => (x.id === i.id ? { ...x, status: "paid" as const, paidOn: isoDate(new Date()) } : x));
      setList(next); saveInvoices(biz!.id, next);
      toast.success(`Marked paid. ${i.number} is now in Sales.`);
      await Promise.all([qc.invalidateQueries({ queryKey: ["home"] }), qc.invalidateQueries({ queryKey: ["records"] }), qc.invalidateQueries({ queryKey: ["workspace"] })]);
    },
    onError: (e: Error) => toast.error(e.message || "We couldn't record the sale. Please try again."),
  });

  if (w.isPending || !inv || !biz) {
    return <div className="min-h-screen bg-background"><WorkspaceHeader /><main className="mx-auto max-w-5xl px-4 pt-6"><div className="h-96 animate-pulse rounded-2xl bg-muted" aria-label="Loading" /></main></div>;
  }
  const canEdit = role === "owner" || role === "accountant";
  const set = (patch: Partial<Invoice>) => setInv({ ...inv, ...patch });
  const setLine = (i: number, patch: Partial<InvoiceLine>) => set({ lines: inv.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) });

  function validate(): boolean {
    if (!inv!.customer.trim()) { setError("Add the customer's name."); return false; }
    if (!inv!.lines.some((l) => l.description.trim() && l.qty > 0 && l.price > 0)) { setError("Add at least one item with a quantity and price."); return false; }
    setError(null); return true;
  }
  function keep(): Invoice {
    const clean = { ...inv!, lines: inv!.lines.filter((l) => l.description.trim() || l.price) };
    const next = [clean, ...list.filter((x) => x.id !== clean.id)];
    setList(next); saveInvoices(biz!.id, next);
    return clean;
  }
  function sendWhatsApp() {
    if (!validate()) return;
    const saved = keep();
    window.open(waLink(waPhone(saved.phone), invoiceMessage(saved, biz!.name, full)), "_blank", "noopener");
    toast.success("Invoice saved. WhatsApp is opening with the message ready.");
  }
  function print() {
    if (!validate()) return;
    keep();
    window.print();
  }

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <WorkspaceHeader />
      <main className="mx-auto max-w-5xl space-y-5 px-4 pb-24 pt-6 sm:px-5 print:max-w-none print:p-0">
        <div className="print:hidden">
          <p className="text-sm font-medium text-primary">Sales</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">New invoice</h1>
          <p className="mt-1 text-sm text-muted-foreground">Make an invoice in a minute, send it on WhatsApp or as a PDF, and tap "Mark paid" when the money comes in. It's then added to your Sales and cash.</p>
        </div>

        {!canEdit ? (
          <p className="rounded-xl border border-border p-5 text-sm text-muted-foreground">Only the owner or accountant can make invoices.</p>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
            <form className="space-y-3 rounded-2xl border border-border bg-card p-5 print:hidden" onSubmit={(e) => { e.preventDefault(); sendWhatsApp(); }}>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium">Customer<input className={`mt-1 ${input}`} value={inv.customer} maxLength={80} onChange={(e) => set({ customer: e.target.value })} placeholder="e.g. Hassan Traders" /></label>
                <label className="text-sm font-medium">WhatsApp number <span className="font-normal text-muted-foreground">(optional)</span>
                  <input className={`mt-1 ${input}`} value={inv.phone} inputMode="tel" maxLength={20} onChange={(e) => set({ phone: e.target.value })} placeholder="0300 1234567" /></label>
                <label className="text-sm font-medium">Date<input type="date" className={`mt-1 ${input}`} value={inv.date} onChange={(e) => set({ date: e.target.value })} /></label>
                <label className="text-sm font-medium">Pay by<input type="date" className={`mt-1 ${input}`} value={inv.due ?? ""} onChange={(e) => set({ due: e.target.value || null })} /></label>
              </div>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Items</legend>
                {inv.lines.map((l, i) => (
                  <div key={i} className="grid grid-cols-[1fr_4rem_6rem_2rem] gap-2">
                    <input aria-label={`Item ${i + 1}`} className={input} value={l.description} maxLength={80} placeholder="What you sold" onChange={(e) => setLine(i, { description: e.target.value })} />
                    <input aria-label={`Quantity ${i + 1}`} type="number" min={1} className={input} value={l.qty} onChange={(e) => setLine(i, { qty: Math.max(0, Number(e.target.value)) })} />
                    <input aria-label={`Price ${i + 1}`} type="number" min={0} step="any" className={input} value={l.price || ""} placeholder="Rs" onChange={(e) => setLine(i, { price: Math.max(0, Number(e.target.value)) })} />
                    <button type="button" aria-label={`Remove item ${i + 1}`} disabled={inv.lines.length === 1} onClick={() => set({ lines: inv.lines.filter((_, j) => j !== i) })}
                      className="grid place-items-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-30"><Trash2 className="h-4 w-4" aria-hidden /></button>
                  </div>
                ))}
                <button type="button" onClick={() => set({ lines: [...inv.lines, { description: "", qty: 1, price: 0 }] })} className="inline-flex items-center gap-1 text-sm font-medium text-primary"><Plus className="h-4 w-4" aria-hidden />Add item</button>
              </fieldset>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm font-medium">Discount (Rs)<input type="number" min={0} className={`mt-1 ${input}`} value={inv.discount || ""} onChange={(e) => set({ discount: Math.max(0, Number(e.target.value)) })} /></label>
                <label className="text-sm font-medium">Tax %<input type="number" min={0} max={100} className={`mt-1 ${input}`} value={inv.taxPct || ""} onChange={(e) => set({ taxPct: Math.min(100, Math.max(0, Number(e.target.value))) })} placeholder="e.g. 18" /></label>
              </div>
              <label className="block text-sm font-medium">Note <span className="font-normal text-muted-foreground">(optional)</span><input className={`mt-1 ${input}`} value={inv.note} maxLength={200} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. Bank: Meezan 0123… / JazzCash 0300…" /></label>
              {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
              <div className="flex flex-wrap gap-2 pt-1">
                <button className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"><MessageCircle className="h-4 w-4" aria-hidden />Send on WhatsApp</button>
                <button type="button" onClick={print} className="inline-flex items-center gap-2 rounded-md border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted"><Printer className="h-4 w-4" aria-hidden />Download PDF</button>
                <button type="button" onClick={() => { setInv(blank(list)); setError(null); }} className="inline-flex items-center gap-2 rounded-md px-3 py-2.5 text-sm text-muted-foreground hover:bg-muted"><FilePlus2 className="h-4 w-4" aria-hidden />New</button>
              </div>
              <p className="text-xs text-muted-foreground">"Download PDF" opens the print window; choose "Save as PDF". Invoices you make are kept on this device. When you mark one paid, the sale is saved to your account.</p>
            </form>

            <article className="rounded-2xl border border-border bg-white p-6 text-[#1c2420] shadow-sm print:border-0 print:p-0 print:shadow-none" aria-label="Invoice preview">
              <header className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-[#1e6b52] pb-4">
                <div><p className="text-xl font-bold">{biz.name}</p><p className="text-xs text-[#55625b]">Made with InvoiceIQ</p></div>
                <div className="text-right"><p className="text-2xl font-bold tracking-tight text-[#1e6b52]">INVOICE</p><p className="text-sm">{inv.number}</p></div>
              </header>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div><p className="text-xs uppercase text-[#55625b]">Bill to</p><p className="font-semibold">{inv.customer || "Customer name"}</p>{inv.phone && <p>{inv.phone}</p>}</div>
                <div className="text-right"><p><span className="text-[#55625b]">Date: </span>{full(inv.date)}</p>{inv.due && <p><span className="text-[#55625b]">Pay by: </span>{full(inv.due)}</p>}</div>
              </div>
              <table className="mt-5 w-full text-sm">
                <thead><tr className="border-b border-[#c9d3ce] text-left text-xs uppercase text-[#55625b]"><th className="py-2 font-medium">Item</th><th className="py-2 text-right font-medium">Qty</th><th className="py-2 text-right font-medium">Price</th><th className="py-2 text-right font-medium">Amount</th></tr></thead>
                <tbody>
                  {inv.lines.filter((l) => l.description.trim() || l.price).map((l, i) => (
                    <tr key={i} className="border-b border-[#e4ebe7]"><td className="py-2">{l.description || "—"}</td><td className="py-2 text-right">{l.qty}</td><td className="py-2 text-right">{formatPkr(l.price)}</td><td className="py-2 text-right">{formatPkr(l.qty * l.price)}</td></tr>
                  ))}
                </tbody>
              </table>
              <dl className="ml-auto mt-4 w-60 space-y-1 text-sm">
                <div className="flex justify-between"><dt className="text-[#55625b]">Subtotal</dt><dd>{formatPkr(totals!.subtotal)}</dd></div>
                {totals!.discount > 0 && <div className="flex justify-between"><dt className="text-[#55625b]">Discount</dt><dd>−{formatPkr(totals!.discount)}</dd></div>}
                {totals!.tax > 0 && <div className="flex justify-between"><dt className="text-[#55625b]">Tax ({inv.taxPct}%)</dt><dd>{formatPkr(totals!.tax)}</dd></div>}
                <div className="flex justify-between border-t-2 border-[#1e6b52] pt-1.5 text-base font-bold"><dt>Total</dt><dd>{formatPkr(totals!.total)}</dd></div>
              </dl>
              {inv.note.trim() && <p className="mt-5 rounded-md bg-[#f4f8f6] p-3 text-sm">{inv.note}</p>}
              <p className="mt-6 text-center text-xs text-[#55625b]">Thank you for your business.</p>
            </article>
          </div>
        )}

        {canEdit && (
          <section className="rounded-2xl border border-border bg-card p-5 print:hidden" aria-labelledby="inv-list">
            <h2 id="inv-list" className="text-lg font-semibold">Your invoices</h2>
            {list.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">No invoices yet. Fill in the form above and send your first one.</p>
            ) : (
              <ul className="mt-3 divide-y divide-border">
                {list.map((i) => {
                  const t = invoiceTotals(i.lines, i.taxPct, i.discount);
                  return (
                    <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <button type="button" className="min-w-0 text-left hover:underline" onClick={() => { setInv(i); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                        <span className="font-medium">{i.customer || "Customer"}</span><span className="text-muted-foreground"> · {i.number} · {niceDate(i.date)}</span>
                      </button>
                      <span className="flex items-center gap-3">
                        <span className="font-medium">{formatPkr(t.total)}</span>
                        {i.status === "paid" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-primary"><Check className="h-3 w-3" aria-hidden />Paid</span>
                        ) : (
                          <>
                            {i.due && i.due < isoDate(new Date()) && <span className="rounded-full bg-review-soft px-2 py-0.5 text-xs font-medium text-review">Overdue</span>}
                            <a href={waLink(waPhone(i.phone), `Reminder: ${invoiceMessage(i, biz.name, full)}`)} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-primary hover:underline">Remind</a>
                            <button type="button" disabled={markPaid.isPending} onClick={() => markPaid.mutate(i)} className="rounded-md border border-primary px-2.5 py-1 text-xs font-medium text-primary hover:bg-accent disabled:opacity-60">Mark paid</button>
                          </>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-3 text-xs text-muted-foreground">Paid invoices show in <Link to="/records" search={{ tab: "sales" }} className="text-primary hover:underline">Sales</Link>.</p>
          </section>
        )}
      </main>
    </div>
  );
}
