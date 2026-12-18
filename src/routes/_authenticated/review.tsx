import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AlertTriangle, Check, FileText, Save, X } from "lucide-react";
import { WorkspaceHeader } from "@/components/workspace-header";
import { loadMembership, useWorkspace } from "@/lib/workspace";
import { supabase } from "@/lib/supabase";
import { categorySuggestions } from "@/lib/onboarding";
import { isSampleBill, reviewStatus, SAMPLE_BILL_BLOCKED } from "@/lib/uploads";
import { billBulkApprovable, txnBulkApprovable } from "@/lib/bulk-approve";
import { recalledAdvance, rememberAdvance, splitAdvance, applyDocKind, DEFAULT_DOC_KIND, DOC_KINDS, kindWarning, localToday, nameNeedsCheck, recalledKind, reviewReasons, type DocKind } from "@/lib/money-flow";

export const Route = createFileRoute("/_authenticated/review")({
  head: () => ({
    meta: [
      { title: "Review records — InvoiceIQ" },
      { name: "description", content: "Check and approve bills and transactions that need your attention." },
      { property: "og:title", content: "Review records — InvoiceIQ" },
      { property: "og:description", content: "Check and approve bills and transactions that need your attention." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ReviewPage,
});

type Bill = {
  id: string;
  business_id: string;
  vendor: string | null;
  invoice_no: string | null;
  bill_date: string | null;
  due_date: string | null;
  total: number | null;
  tax: number | null;
  category: string | null;
  duplicate_of: string | null;
  file_path: string | null;
  confidence?: number | null;
};

type Transaction = {
  id: string;
  business_id: string;
  txn_date: string;
  description: string | null;
  counterparty: string | null;
  direction: string;
  amount: number;
  category: string | null;
  tax_category: string | null;
  tax_deducted: number;
  note: string | null;
  confidence?: number | null;
  bills: { file_path: string | null } | null;
  statements: { file_path: string | null } | null;
};

async function getReviewItems() {
  const membership = await loadMembership();
  if (!membership) return null;
  const [billsResult, transactionsResult] = await Promise.all([
    supabase.from("bills").select("*").eq("business_id", membership.business_id)
      .eq("status", "needs_review").order("created_at", { ascending: false }).limit(100),
    supabase.from("transactions").select("*, bills(file_path), statements(file_path)")
      .eq("business_id", membership.business_id).eq("status", "needs_review")
      .order("created_at", { ascending: false }).limit(100),
  ]);
  if (billsResult.error) throw billsResult.error;
  if (transactionsResult.error) throw transactionsResult.error;
  return {
    businessId: membership.business_id,
    bills: billsResult.data as Bill[],
    transactions: transactionsResult.data as Transaction[],
  };
}

function ReviewPage() {
  const query = useQuery({ queryKey: ["review-items"], queryFn: getReviewItems });
  return (
    <div className="min-h-screen font-sans text-foreground">
      <WorkspaceHeader />
      <CategoryOptions />
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-5 sm:pt-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-review">Needs review</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">Check your records</h1>
            <p className="mt-2 text-muted-foreground">Compare the original, make corrections, then approve or reject.</p>
          </div>
          <Link to="/upload" className="rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90">Upload a bill</Link>
        </div>

        {query.isPending ? (
          <div className="mt-8 h-72 animate-pulse rounded-2xl bg-muted" aria-label="Loading records" />
        ) : query.isError ? (
          <p className="mt-8 rounded-xl border border-destructive p-5 text-destructive">We couldn't load your review list. Please refresh.</p>
        ) : !query.data ? (
          <div className="mt-8 rounded-xl border border-border p-6">
            <p>Set up your account to start reviewing records.</p>
            <Link to="/app" className="mt-4 inline-block rounded-md bg-primary px-4 py-2.5 font-medium text-primary-foreground">Finish setup</Link>
          </div>
        ) : query.data.bills.length === 0 && query.data.transactions.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-border bg-card px-6 py-14 text-center">
            <Check className="mx-auto h-9 w-9 text-primary" aria-hidden />
            <h2 className="mt-4 text-xl font-semibold">Nothing needs your attention</h2>
            <p className="mt-2 text-muted-foreground">New bills and transactions that need a look will appear here.</p>
          </div>
        ) : (
          <div className="mt-10 space-y-12">
            <ApproveConfident bills={query.data.bills} transactions={query.data.transactions} />
            {query.data.bills.length > 0 && (
              <ReviewSection title="Bills" count={query.data.bills.length}>
                {query.data.bills.map((bill) => <BillReview key={bill.id} bill={bill} />)}
              </ReviewSection>
            )}
            {query.data.transactions.length > 0 && (
              <ReviewSection title="Transactions" count={query.data.transactions.length}>
                {query.data.transactions.map((transaction) => <TransactionReview key={transaction.id} transaction={transaction} />)}
              </ReviewSection>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

function ApproveConfident({ bills, transactions }: { bills: Bill[]; transactions: Transaction[] }) {
  const queryClient = useQueryClient();
  const ws = useWorkspace();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const okBills = bills.filter((b) => billBulkApprovable(b, ws.data?.business.name));
  const okTxns = transactions.filter(txnBulkApprovable);
  const count = okBills.length + okTxns.length;
  if (count === 0) return null;

  async function approveAll() {
    setBusy(true);
    let done = 0;
    let failed = 0;
    for (const bill of okBills) {
      const { error } = await supabase.from("bills").update({ status: "unpaid" })
        .eq("id", bill.id).eq("business_id", bill.business_id).eq("status", "needs_review");
      if (error) { failed++; continue; }
      const kind = recalledKind(bill.file_path) ?? DEFAULT_DOC_KIND;
      const flow = { id: bill.id, business_id: bill.business_id, vendor: bill.vendor, total: bill.total, bill_date: bill.bill_date, category: bill.category };
      if (kind !== "to_pay") {
        const problem = await applyDocKind(kind, flow);
        if (problem) { failed++; continue; }
      } else {
        // A bill that showed an advance when it was read: split it now that it's approved.
        const advance = recalledAdvance(bill.file_path);
        if (advance && !(await splitAdvance(flow, advance)).error && bill.file_path) rememberAdvance(bill.file_path, null);
      }
      done++;
    }
    if (okTxns.length) {
      const { error } = await supabase.from("transactions").update({ status: "confirmed" })
        .in("id", okTxns.map((t) => t.id)).eq("status", "needs_review");
      if (error) failed += okTxns.length; else done += okTxns.length;
    }
    setBusy(false); setAsking(false);
    if (done) toast.success(`Approved ${done} item${done === 1 ? "" : "s"}`);
    if (failed) toast.error(`${failed} item${failed === 1 ? "" : "s"} couldn't be approved. Please check them one by one.`);
    await queryClient.invalidateQueries({ queryKey: ["review-items"] });
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm">
        <span className="font-semibold">{count} item{count === 1 ? " was" : "s were"} read with 90% or more confidence</span>
        <span className="text-muted-foreground"> and {count === 1 ? "has" : "have"} every field filled in. Possible duplicates are left for you to check.</span>
      </p>
      {asking ? (
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={approveAll} disabled={busy} className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
            {busy ? "Approving..." : `Yes, approve ${count}`}
          </button>
          <button type="button" onClick={() => setAsking(false)} disabled={busy} className="rounded-md border border-border px-3 py-2 text-sm">Cancel</button>
        </div>
      ) : (
        <button type="button" onClick={() => setAsking(true)} className="inline-flex shrink-0 items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
          <Check className="h-4 w-4" aria-hidden /> Approve all {count}
        </button>
      )}
    </div>
  );
}

function ReviewSection({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-4 flex items-center gap-3">
        <h2 className="text-xl font-semibold">{title}</h2>
        <span className="rounded-full bg-review-soft px-2.5 py-1 text-xs font-semibold text-review">{count}</span>
      </div>
      <div className="space-y-6">{children}</div>
    </section>
  );
}

const inputClass = "mt-1 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-ring";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-sm font-medium">{label}{children}</label>;
}

function numberValue(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function BillReview({ bill }: { bill: Bill }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    vendor: bill.vendor ?? "", invoice_no: bill.invoice_no ?? "", bill_date: bill.bill_date ?? "",
    due_date: bill.due_date ?? "", total: bill.total?.toString() ?? "", tax: bill.tax?.toString() ?? "",
    category: bill.category ?? "",
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function set(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const sample = isSampleBill(bill.file_path);
  const [kind, setKind] = useState<DocKind>(() => recalledKind(bill.file_path) ?? DEFAULT_DOC_KIND);
  // "Half paid": a bill to pay with an advance already paid. Pre-filled when the AI read an advance on it.
  const [part, setPart] = useState(() => recalledAdvance(bill.file_path) != null);
  const [advanceText, setAdvanceText] = useState(() => recalledAdvance(bill.file_path)?.toString() ?? "");
  const ws = useWorkspace();
  const nameMissing = nameNeedsCheck(form.vendor, ws.data?.business.name);

  async function update(status?: "unpaid" | "rejected") {
    if (sample && status === "unpaid") return;
    if (status === "unpaid" && nameMissing) {
      setError(kind === "received" ? "Please type the name of the client who paid you." : "Please type the shop or company name.");
      return;
    }
    const totalNow = numberValue(form.total);
    const advanceNow = part ? numberValue(advanceText) : null;
    if (status === "unpaid" && part && !(advanceNow != null && advanceNow > 0 && (totalNow == null || advanceNow < totalNow))) {
      setError("Type how much is already paid. It must be more than 0 and less than the total.");
      return;
    }
    setBusy(status ?? "save"); setError(null); setNotice(null);
    const payload = {
      vendor: form.vendor.trim() || null,
      invoice_no: form.invoice_no.trim() || null,
      bill_date: form.bill_date || null,
      due_date: form.due_date || null,
      total: numberValue(form.total),
      tax: numberValue(form.tax),
      category: form.category.trim() || null,
      ...(status ? { status } : {}),
    };
    const { error: updateError } = await supabase.from("bills").update(payload)
      .eq("id", bill.id).eq("business_id", bill.business_id);
    setBusy(null);
    if (updateError) { setError(updateError.message); return; }
    const flow = { id: bill.id, business_id: bill.business_id, vendor: payload.vendor, total: payload.total, bill_date: payload.bill_date, category: payload.category };
    let splitNote = "";
    if (status === "unpaid" && kind !== "to_pay") {
      const problem = await applyDocKind(kind, flow);
      if (problem) { setError(problem); return; }
    } else if (status === "unpaid") {
      const advance = part ? advanceNow : null;
      if (advance) {
        const r = await splitAdvance(flow, advance);
        if (!r.error) {
          if (bill.file_path) rememberAdvance(bill.file_path, null);
          splitNote = ` and split: Rs ${advance.toLocaleString("en-PK")} already paid, Rs ${r.left.toLocaleString("en-PK")} still to pay`;
        }
      }
    }
    if (status) {
      toast.success(status === "rejected" ? "Bill rejected" : kind === "received" ? "Saved as money received" : kind === "paid" ? "Saved as paid" : `Bill confirmed${splitNote}`);
      await queryClient.invalidateQueries({ queryKey: ["review-items"] });
    } else setNotice("Changes saved.");
  }

  async function notDuplicate() {
    setBusy("duplicate"); setError(null); setNotice(null);
    const { error: updateError } = await supabase.from("bills").update({ duplicate_of: null })
      .eq("id", bill.id).eq("business_id", bill.business_id);
    setBusy(null);
    if (updateError) { setError(updateError.message); return; }
    setNotice("Marked as not a duplicate.");
    await queryClient.invalidateQueries({ queryKey: ["review-items"] });
  }

  return (
    <article className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h3 className="font-semibold">{bill.vendor || "Unnamed vendor"}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">{bill.invoice_no || "No invoice number"}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-review-soft px-3 py-1 text-xs font-semibold text-review">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Needs review
        </span>
      </div>
      <div className="border-b border-border bg-review-soft/60 px-5 py-3">
        <p className="text-sm font-semibold text-review">Why this is in Review</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-foreground">
          {reviewReasons(bill, { ownName: ws.data?.business.name, kind: recalledKind(bill.file_path), sample, todayIso: localToday() }).map((r) => <li key={r}>{r}</li>)}
        </ul>
      </div>
      <div className="grid lg:grid-cols-2">
        <OriginalFile bucket="bills" path={bill.file_path} title={`Original bill from ${bill.vendor || "vendor"}`} />
        <div className="p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={kind === "received" ? "Received from (client)" : "Vendor"}><input className={inputClass} value={form.vendor} onChange={(e) => set("vendor", e.target.value)} /></Field>
            <Field label="Invoice number"><input className={inputClass} value={form.invoice_no} onChange={(e) => set("invoice_no", e.target.value)} /></Field>
            <Field label="Bill date"><input type="date" className={inputClass} value={form.bill_date} onChange={(e) => set("bill_date", e.target.value)} /></Field>
            <Field label="Due date"><input type="date" className={inputClass} value={form.due_date} onChange={(e) => set("due_date", e.target.value)} /></Field>
            <Field label="Total (Rs)"><input type="number" min="0" step="0.01" className={inputClass} value={form.total} onChange={(e) => set("total", e.target.value)} /></Field>
            <Field label="Tax (Rs)"><input type="number" min="0" step="0.01" className={inputClass} value={form.tax} onChange={(e) => set("tax", e.target.value)} /></Field>
            <div className="sm:col-span-2"><Field label="Category"><input list="category-options" className={inputClass} value={form.category} onChange={(e) => set("category", e.target.value)} /></Field></div>
          </div>
          {!sample && (
            <div className="mt-4">
              <p className="text-sm font-medium">This is</p>
              <div className="mt-1 flex flex-wrap gap-2" role="radiogroup">
                {DOC_KINDS.map((k) => (
                  <button key={k.value} type="button" role="radio" aria-checked={kind === k.value && !part} onClick={() => { setKind(k.value); setPart(false); }}
                    className={`rounded-full border px-3 py-1.5 text-sm font-medium ${kind === k.value && !part ? "border-primary bg-accent text-accent-foreground" : "border-border hover:bg-muted"}`}>
                    {k.label}
                  </button>
                ))}
                <button type="button" role="radio" aria-checked={part} onClick={() => { setKind("to_pay"); setPart(true); }}
                  className={`rounded-full border px-3 py-1.5 text-sm font-medium ${part ? "border-primary bg-accent text-accent-foreground" : "border-border hover:bg-muted"}`}>
                  Half paid / advance paid
                </button>
              </div>
              {part && (
                <div className="mt-3 grid gap-3 rounded-lg border border-primary/30 bg-accent/40 p-3 sm:grid-cols-2">
                  <Field label="Already paid (Rs)">
                    <input type="number" min="0" step="0.01" className={inputClass} value={advanceText} onChange={(e) => setAdvanceText(e.target.value)} placeholder="e.g. 30000" />
                  </Field>
                  <div className="text-sm">
                    <p className="font-medium">Still to pay</p>
                    <p className="mt-2 text-lg font-semibold text-review">
                      {(() => { const t = numberValue(form.total); const a = numberValue(advanceText); return t != null && a != null && a < t ? `Rs ${(t - a).toLocaleString("en-PK")}` : "—"; })()}
                    </p>
                    <p className="text-xs text-muted-foreground">Approving splits the bill: the paid part is recorded now, and we remind you about the rest.</p>
                  </div>
                </div>
              )}
              {(() => {
                const w = kindWarning(kind, { due_date: form.due_date || null, bill_date: form.bill_date || null }, localToday());
                return w ? (
                  <p className="mt-2 rounded-md bg-review-soft p-3 text-sm text-foreground">
                    {w.message}{" "}
                    <button type="button" onClick={() => setKind(w.suggest)} className="font-medium text-primary hover:underline">{w.suggestLabel}</button>
                  </p>
                ) : null;
              })()}
            </div>
          )}
          {!sample && nameMissing && (
            <p className="mt-3 rounded-md bg-review-soft p-3 text-sm text-foreground">
              {kind === "received"
                ? "Who paid you? We couldn't read the client's name, or we read your own shop's name. Please type it above before approving."
                : "We couldn't read the shop's name, or we read your own shop's name. Please type who this bill is from before approving."}
            </p>
          )}
          {sample && <p className="mt-4 rounded-md bg-review-soft p-3 text-sm font-medium text-review">{SAMPLE_BILL_BLOCKED}</p>}
          {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
          {notice && <p className="mt-4 text-sm font-medium text-primary">{notice}</p>}
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              disabled={busy !== null}
              aria-disabled={sample}
              title={sample ? SAMPLE_BILL_BLOCKED : undefined}
              onClick={() => { if (!sample) void update(reviewStatus("bill", "approve")); }}
              className={`inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-60 ${sample ? "cursor-not-allowed opacity-40" : "hover:bg-primary/90"}`}
            >
              <Check className="h-4 w-4" aria-hidden /> {busy === "unpaid" ? "Approving…" : "Approve"}
            </button>
            <button disabled={busy !== null} onClick={() => void update(reviewStatus("bill", "reject"))} className="inline-flex items-center gap-1.5 rounded-md border border-destructive px-4 py-2.5 text-sm font-medium text-destructive hover:bg-muted disabled:opacity-60">
              <X className="h-4 w-4" aria-hidden /> Reject
            </button>
            <button disabled={busy !== null} onClick={() => void update()} className="inline-flex items-center gap-1.5 rounded-md border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted disabled:opacity-60">
              <Save className="h-4 w-4" aria-hidden /> Save changes
            </button>
            <button disabled={busy !== null} onClick={() => void notDuplicate()} className="rounded-md border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted disabled:opacity-60">
              {busy === "duplicate" ? "Saving…" : "Not a duplicate"}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

function TransactionReview({ transaction }: { transaction: Transaction }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    txn_date: transaction.txn_date, description: transaction.description ?? "",
    counterparty: transaction.counterparty ?? "", direction: transaction.direction,
    amount: transaction.amount.toString(), category: transaction.category ?? "",
    tax_category: transaction.tax_category ?? "", tax_deducted: transaction.tax_deducted.toString(),
    note: transaction.note ?? "",
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const filePath = transaction.bills?.file_path ?? transaction.statements?.file_path ?? null;
  const bucket = transaction.bills?.file_path ? "bills" : "statements";

  function set(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function update(status?: "confirmed" | "rejected") {
    setBusy(status ?? "save"); setError(null); setNotice(null);
    const amount = numberValue(form.amount);
    if (amount === null) { setBusy(null); setError("Enter a valid amount."); return; }
    const payload = {
      txn_date: form.txn_date,
      description: form.description.trim() || null,
      counterparty: form.counterparty.trim() || null,
      direction: form.direction.trim(),
      amount,
      category: form.category.trim() || null,
      tax_category: form.tax_category.trim() || null,
      tax_deducted: numberValue(form.tax_deducted) ?? 0,
      note: form.note.trim() || null,
      ...(status ? { status } : {}),
    };
    const { error: updateError } = await supabase.from("transactions").update(payload)
      .eq("id", transaction.id).eq("business_id", transaction.business_id);
    setBusy(null);
    if (updateError) { setError(updateError.message); return; }
    if (status) {
      toast.success(status === "rejected" ? "Transaction rejected" : "Transaction confirmed");
      await queryClient.invalidateQueries({ queryKey: ["review-items"] });
    } else setNotice("Changes saved.");
  }

  return (
    <article className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h3 className="font-semibold">{transaction.counterparty || transaction.description || "Transaction"}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">Rs {transaction.amount.toLocaleString()}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-review-soft px-3 py-1 text-xs font-semibold text-review">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Needs review
        </span>
      </div>
      <div className="grid lg:grid-cols-2">
        <OriginalFile bucket={bucket} path={filePath} title="Original transaction document" />
        <div className="p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date"><input type="date" className={inputClass} value={form.txn_date} onChange={(e) => set("txn_date", e.target.value)} /></Field>
            <Field label="Amount (Rs)"><input type="number" min="0" step="0.01" className={inputClass} value={form.amount} onChange={(e) => set("amount", e.target.value)} /></Field>
            <Field label="Counterparty"><input className={inputClass} value={form.counterparty} onChange={(e) => set("counterparty", e.target.value)} /></Field>
            <Field label="Direction"><input className={inputClass} value={form.direction} onChange={(e) => set("direction", e.target.value)} /></Field>
            <div className="sm:col-span-2"><Field label="Description"><input className={inputClass} value={form.description} onChange={(e) => set("description", e.target.value)} /></Field></div>
            <Field label="Category"><input list="category-options" className={inputClass} value={form.category} onChange={(e) => set("category", e.target.value)} /></Field>
            <Field label="Tax category"><input className={inputClass} value={form.tax_category} onChange={(e) => set("tax_category", e.target.value)} /></Field>
            <Field label="Tax deducted (Rs)"><input type="number" min="0" step="0.01" className={inputClass} value={form.tax_deducted} onChange={(e) => set("tax_deducted", e.target.value)} /></Field>
            <Field label="Note"><input className={inputClass} value={form.note} onChange={(e) => set("note", e.target.value)} /></Field>
          </div>
          {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
          {notice && <p className="mt-4 text-sm font-medium text-primary">{notice}</p>}
          <div className="mt-5 flex flex-wrap gap-2">
            <button disabled={busy !== null} onClick={() => void update(reviewStatus("transaction", "approve"))} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
              <Check className="h-4 w-4" aria-hidden /> {busy === "confirmed" ? "Approving…" : "Approve"}
            </button>
            <button disabled={busy !== null} onClick={() => void update(reviewStatus("transaction", "reject"))} className="inline-flex items-center gap-1.5 rounded-md border border-destructive px-4 py-2.5 text-sm font-medium text-destructive hover:bg-muted disabled:opacity-60">
              <X className="h-4 w-4" aria-hidden /> Reject
            </button>
            <button disabled={busy !== null} onClick={() => void update()} className="inline-flex items-center gap-1.5 rounded-md border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted disabled:opacity-60">
              <Save className="h-4 w-4" aria-hidden /> Save changes
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

function OriginalFile({ bucket, path, title }: { bucket: string; path: string | null; title: string }) {
  const query = useQuery({
    queryKey: ["signed-file", bucket, path],
    enabled: Boolean(path),
    staleTime: 45 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path!, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  });
  return (
    <div className="border-b border-border bg-muted/50 p-5 lg:border-b-0 lg:border-r">
      <h4 className="mb-3 text-sm font-semibold">Original file</h4>
      {!path ? (
        <div className="flex h-72 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-background text-center">
          <FileText className="h-8 w-8 text-muted-foreground" aria-hidden />
          <p className="mt-3 text-sm text-muted-foreground">No original file attached.</p>
        </div>
      ) : query.isPending ? (
        <div className="h-96 animate-pulse rounded-xl bg-muted" aria-label="Loading original file" />
      ) : query.isError ? (
        <p className="rounded-xl border border-border bg-background p-5 text-sm text-destructive">The original file couldn't be loaded. You can still edit this record.</p>
      ) : path.toLowerCase().endsWith(".pdf") ? (
        <iframe src={query.data} title={title} className="h-[32rem] w-full rounded-xl border border-border bg-background" />
      ) : (
        <a href={query.data} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-border bg-background">
          <img src={query.data} alt={title} className="max-h-[32rem] w-full object-contain" />
        </a>
      )}
    </div>
  );
}

/** Suggested categories for the Category boxes (depends on the business type, e.g. clothing). */
function CategoryOptions() {
  const ws = useWorkspace();
  return (
    <datalist id="category-options">
      {categorySuggestions(ws.data?.business.business_type).map((c) => <option key={c} value={c} />)}
    </datalist>
  );
}
