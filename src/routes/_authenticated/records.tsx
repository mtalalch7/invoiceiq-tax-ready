import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useMemo, useState } from "react";
import { z } from "zod";
import { Download, FileText, Lock, X } from "lucide-react";
import { WorkspaceHeader } from "@/components/workspace-header";
import { loadMembership } from "@/lib/workspace";
import { supabase } from "@/lib/supabase";
import { markBillPaid, markBillUnpaid } from "@/lib/money-flow";
import { isSampleBill } from "@/lib/uploads";
import {
  bankLabel, canExport, downloadRecordsWorkbook, exportLocked,
  type RecordBill, type RecordTxn,
} from "@/lib/records";

const searchSchema = z.object({
  tab: z.string().optional(),
  vendor: z.string().optional(), bmonth: z.string().optional(), bcat: z.string().optional(), bstatus: z.string().optional(),
  bank: z.string().optional(), month: z.string().optional(), dir: z.string().optional(),
  cat: z.string().optional(), tax: z.string().optional(), status: z.string().optional(), q: z.string().optional(),
});

export const Route = createFileRoute("/_authenticated/records")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Records — InvoiceIQ" },
      { name: "description", content: "Search your bills and transactions and download them to Excel." },
      { property: "og:title", content: "Records — InvoiceIQ" },
      { property: "og:description", content: "Search your bills and transactions and download them to Excel." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: RecordsPage,
});

async function getRecords() {
  const membership = await loadMembership();
  if (!membership) return null;
  const id = membership.business_id;
  const [biz, bills, txns] = await Promise.all([
    supabase.from("businesses").select("plan, name, account_type").eq("id", id).single(),
    supabase.from("bills").select("id, business_id, vendor, invoice_no, bill_date, due_date, total, tax, category, status, file_path")
      .eq("business_id", id).order("bill_date", { ascending: false, nullsFirst: false }).limit(1000),
    supabase.from("transactions").select("id, business_id, bank_name, account_last4, txn_date, description, counterparty, direction, amount, category, tax_category, tax_deducted, source, note, status, bill_id")
      .eq("business_id", id).order("txn_date", { ascending: false }).limit(2000),
  ]);
  if (biz.error) throw biz.error;
  if (bills.error) throw bills.error;
  if (txns.error) throw txns.error;
  // Uploads saved as "Money I received" live in Transactions only, so hide the bill row they came from.
  const receivedFrom = new Set((txns.data as { bill_id: string | null; direction: string }[])
    .filter((t) => t.direction === "in" && t.bill_id).map((t) => t.bill_id));
  return {
    role: membership.role, plan: biz.data.plan, name: biz.data.name, personal: biz.data.account_type === "personal",
    // Made-up sample bills (from "Try a sample bill") never count as records.
    bills: (bills.data as RecordBill[]).filter((b) => !isSampleBill(b.file_path) && !receivedFrom.has(b.id)), transactions: txns.data as RecordTxn[],
  };
}

const inputClass = "mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-hidden focus:ring-2 focus:ring-ring";
const uniq = (v: (string | null)[]) => [...new Set(v.filter((x): x is string => Boolean(x)))].sort();
const money = (n: number | null) => n == null ? "—" : `Rs ${Number(n).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
const STATUS_LABEL: Record<string, string> = { needs_review: "Needs review", unpaid: "Unpaid", paid: "Paid", confirmed: "Confirmed", rejected: "Rejected" };
const statusLabel = (s: string) => STATUS_LABEL[s] ?? s;

function RecordsPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const query = useQuery({ queryKey: ["records"], queryFn: getRecords });
  const labels = query.data?.personal ? { sales: "Income", expenses: "Spending" } : { sales: "Sales", expenses: "Expenses" };
  const sales = useMemo(() => (query.data?.transactions ?? []).filter((t) => t.direction === "in" && t.status !== "rejected"), [query.data]);
  const tab = search.tab === "bank" || search.tab === "transactions" ? "bank" : search.tab === "sales" ? "sales" : "expenses";
  const setSearch = (patch: Partial<z.infer<typeof searchSchema>>) =>
    navigate({ to: ".", search: (prev) => {
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries({ ...prev, ...patch })) if (v) next[k] = v;
      return next;
    }, replace: true });

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <WorkspaceHeader />
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-5 sm:pt-12">
        {query.isPending ? (
          <div className="h-72 animate-pulse rounded-2xl bg-muted" aria-label="Loading records" />
        ) : query.isError ? (
          <p className="rounded-xl border border-destructive p-5 text-destructive">We couldn't load your records. Please refresh.</p>
        ) : !query.data ? (
          <div className="rounded-xl border border-border p-6">
            <p>Set up your account to see records.</p>
            <Link to="/app" className="mt-4 inline-block rounded-md bg-primary px-4 py-2.5 font-medium text-primary-foreground">Finish setup</Link>
          </div>
        ) : !canExport(query.data.role) ? (
          <div className="rounded-xl border border-border p-6">
            <h1 className="text-xl font-semibold">Records are for owners and accountants</h1>
            <p className="mt-2 text-muted-foreground">Ask the account owner if you need access.</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
              <div className="min-w-0">
                <h1 className="text-3xl font-bold tracking-tight">{tab === "sales" ? labels.sales : tab === "expenses" ? labels.expenses : "Bank transactions"}</h1>
                <p className="mt-2 text-muted-foreground">{tab === "sales" ? (query.data.personal ? "Allowance, pay and other money you received." : "Money your customers paid you.") : tab === "expenses" ? "Bills and receipts you paid or still need to pay." : "Everything from your bank statements and emails."}</p>
              </div>
              <ExportButton data={query.data} />
            </div>
            <div role="tablist" data-tour="records-tabs" className="mt-8 flex gap-1 overflow-x-auto whitespace-nowrap border-b border-border">
              {(["sales", "expenses", "bank"] as const).map((t) => (
                <button key={t} role="tab" aria-selected={tab === t} onClick={() => setSearch({ tab: t, dir: undefined, q: undefined })}
                  className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-4 ${tab === t ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
                  {t === "sales" ? `${labels.sales} (${sales.length})` : t === "expenses" ? `${labels.expenses} (${query.data?.bills.length ?? 0})` : `Bank transactions (${query.data?.transactions.length ?? 0})`}
                </button>
              ))}
            </div>
            {tab === "expenses"
              ? <BillsTab bills={query.data.bills} search={search} setSearch={setSearch} title={labels.expenses} />
              : tab === "sales"
                ? <TransactionsTab txns={sales} search={search} setSearch={setSearch} hideDirection title={labels.sales} personal={query.data.personal} />
                : <TransactionsTab txns={query.data.transactions} search={search} setSearch={setSearch} title="Bank transactions" personal={query.data.personal} />}
          </>
        )}
      </main>
    </div>
  );
}

function ExportButton({ data }: { data: NonNullable<Awaited<ReturnType<typeof getRecords>>> }) {
  const [busy, setBusy] = useState(false);
  if (exportLocked(data.plan)) {
    return (
      <Link to="/settings/plan" className="inline-flex items-center gap-2 rounded-md border border-border px-4 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted">
        <Lock className="h-4 w-4" aria-hidden /> Upgrade to export
      </Link>
    );
  }
  async function download() {
    setBusy(true);
    try {
      await downloadRecordsWorkbook(data.bills, data.transactions, `InvoiceIQ-records-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } finally { setBusy(false); }
  }
  return (
    <button onClick={download} disabled={busy} className="inline-flex shrink-0 items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
      <Download className="h-4 w-4" aria-hidden /> {busy ? "Preparing…" : "Download Excel"}
    </button>
  );
}

type Search = z.infer<typeof searchSchema>;
type TabProps = { search: Search; setSearch: (p: Partial<Search>) => void };

function Select({ label, value, options, onChange }: { label: string; value: string | undefined; options: { value: string; label: string }[]; onChange: (v: string | undefined) => void }) {
  return (
    <label className="block text-sm font-medium">{label}
      <select className={inputClass} value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)}>
        <option value="">All</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}
const opts = (v: string[]) => v.map((x) => ({ value: x, label: x }));

function BillsTab({ bills, search, setSearch, title }: TabProps & { bills: RecordBill[]; title: string }) {
  const [open, setOpen] = useState<RecordBill | null>(null);
  const filtered = useMemo(() => bills.filter((b) =>
    (!search.vendor || (b.vendor ?? "").toLowerCase().includes(search.vendor.toLowerCase())) &&
    (!search.bmonth || (b.bill_date ?? "").startsWith(search.bmonth)) &&
    (!search.bcat || b.category === search.bcat) &&
    (!search.bstatus || b.status === search.bstatus)), [bills, search]);
  const months = uniq(bills.map((b) => b.bill_date?.slice(0, 7) ?? null)).reverse();
  const total = filtered.filter((b) => b.status === "paid" || b.status === "unpaid").reduce((sum, b) => sum + Number(b.total ?? 0), 0);
  const unpaid = filtered.filter((b) => b.status === "unpaid").reduce((sum, b) => sum + Number(b.total ?? 0), 0);
  if (bills.length === 0) return <EmptyTab text="No bills yet. Upload a photo of a bill or receipt and it shows up here." to="/upload" cta="Upload a bill" />;
  return (
    <section className="mt-6">
      <TotalBar label={`${title}${search.bmonth ? ` in ${search.bmonth}` : ""}`} value={total} extra={unpaid ? `${money(unpaid)} still unpaid` : undefined} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <label className="col-span-2 block text-sm font-medium md:col-span-1">Vendor
          <input className={inputClass} type="search" placeholder="Search vendor" value={search.vendor ?? ""} onChange={(e) => setSearch({ vendor: e.target.value || undefined })} />
        </label>
        <Select label="Month" value={search.bmonth} options={opts(months)} onChange={(v) => setSearch({ bmonth: v })} />
        <Select label="Category" value={search.bcat} options={opts(uniq(bills.map((b) => b.category)))} onChange={(v) => setSearch({ bcat: v })} />
        <Select label="Status" value={search.bstatus} options={uniq(bills.map((b) => b.status)).map((s) => ({ value: s, label: statusLabel(s) }))} onChange={(v) => setSearch({ bstatus: v })} />
      </div>
      {filtered.length === 0 ? <Empty /> : (
        <ul className="mt-5 divide-y divide-border rounded-xl border border-border">
          {filtered.map((b) => (
            <li key={b.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
              <button onClick={() => setOpen(b)} className="min-w-0 text-left">
                <p className="truncate font-medium hover:text-primary">{b.vendor || "Unnamed vendor"}</p>
                <p className="truncate text-sm text-muted-foreground">{b.bill_date ?? "No date"} · {b.category ?? "No category"}</p>
              </button>
              <div className="text-right">
                <p className="font-medium">{money(b.total)}</p>
                <StatusPill status={b.status} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {open && <BillDialog bill={open} onClose={() => setOpen(null)} onChange={setOpen} />}
    </section>
  );
}

function StatusPill({ status }: { status: string }) {
  const cls = status === "needs_review" ? "bg-review-soft text-review" : status === "paid" || status === "confirmed" ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground";
  return <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}>{statusLabel(status)}</span>;
}

function TotalBar({ label, value, extra }: { label: string; value: number; extra?: string | undefined }) {
  return (
    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-muted/60 px-4 py-3">
      <p className="text-sm text-muted-foreground">Total {label.toLowerCase()}</p>
      <p className="text-2xl font-bold">{money(value)}{extra && <span className="ml-2 text-sm font-normal text-muted-foreground">{extra}</span>}</p>
    </div>
  );
}

function EmptyTab({ text, to, cta }: { text: string; to: "/upload" | "/app" | "/statements"; cta: string }) {
  return (
    <div className="mt-6 rounded-xl border border-border px-5 py-10 text-center">
      <p className="text-muted-foreground">{text}</p>
      <Link to={to} className="mt-4 inline-block rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90">{cta}</Link>
    </div>
  );
}

function Empty() {
  return <p className="mt-5 rounded-xl border border-border px-5 py-10 text-center text-muted-foreground">No records match these filters.</p>;
}

function BillDialog({ bill, onClose, onChange }: { bill: RecordBill; onClose: () => void; onChange: (b: RecordBill) => void }) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const file = useQuery({
    queryKey: ["signed-file", "bills", bill.file_path], enabled: Boolean(bill.file_path), staleTime: 45 * 60 * 1000,
    queryFn: async () => {
      const { data, error: e } = await supabase.storage.from("bills").createSignedUrl(bill.file_path!, 3600);
      if (e) throw e; return data.signedUrl;
    },
  });
  async function setStatus(status: "paid" | "unpaid") {
    setBusy(true); setError(null);
    // Paying a bill also records the payment and lowers the cash balance; undoing it gives the cash back.
    const problem = status === "paid" ? await markBillPaid(bill) : await markBillUnpaid(bill);
    setBusy(false);
    if (problem) { setError(problem); return; }
    onChange({ ...bill, status });
    toast.success(status === "paid" ? "Marked paid — cash balance updated" : "Marked unpaid");
    await queryClient.invalidateQueries();
  }
  const canPay = bill.status === "unpaid" || bill.status === "paid";
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/40 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={bill.vendor || "Bill"}>
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-t-2xl bg-background sm:rounded-2xl">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold">{bill.vendor || "Unnamed vendor"}</h2>
            <p className="text-sm text-muted-foreground">{bill.invoice_no || "No invoice number"}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-2 hover:bg-muted"><X className="h-5 w-5" /></button>
        </div>
        <div className="grid lg:grid-cols-[1.2fr_1fr]">
          <div className="border-b border-border bg-muted/50 p-5 lg:border-b-0 lg:border-r">
            {!bill.file_path ? (
              <div className="flex h-60 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-background">
                <FileText className="h-8 w-8 text-muted-foreground" aria-hidden />
                <p className="mt-3 text-sm text-muted-foreground">No original file attached.</p>
              </div>
            ) : file.isPending ? <div className="h-80 animate-pulse rounded-xl bg-muted" />
              : file.isError ? <p className="text-sm text-destructive">The original file couldn't be loaded.</p>
              : bill.file_path.toLowerCase().endsWith(".pdf")
                ? <iframe src={file.data} title="Original file" className="h-[28rem] w-full rounded-xl border border-border bg-background" />
                : <a href={file.data} target="_blank" rel="noreferrer"><img src={file.data} alt="Original file" className="max-h-[28rem] w-full rounded-xl border border-border bg-background object-contain" /></a>}
          </div>
          <dl className="space-y-3 p-5 text-sm">
            {[["Date", bill.bill_date ?? "—"], ["Due date", bill.due_date ?? "—"], ["Total", money(bill.total)], ["Tax", money(bill.tax)], ["Category", bill.category ?? "—"], ["Status", statusLabel(bill.status)]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium">{v}</dd></div>
            ))}
            {error && <p className="text-destructive">{error}</p>}
            {canPay ? (
              <button disabled={busy} onClick={() => setStatus(bill.status === "paid" ? "unpaid" : "paid")}
                className="mt-4 w-full rounded-md bg-primary px-4 py-2.5 font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
                {bill.status === "paid" ? "Mark unpaid" : "Mark paid"}
              </button>
            ) : bill.status === "needs_review" ? (
              <Link to="/review" className="mt-4 block rounded-md border border-border px-4 py-2.5 text-center font-medium hover:bg-muted">Review this bill first</Link>
            ) : null}
          </dl>
        </div>
      </div>
    </div>
  );
}

function TransactionsTab({ txns, search, setSearch, hideDirection = false, title, personal }: TabProps & { txns: RecordTxn[]; hideDirection?: boolean; title: string; personal: boolean }) {
  const filtered = useMemo(() => txns.filter((t) =>
    (!search.q || `${t.counterparty ?? ""} ${t.description ?? ""}`.toLowerCase().includes(search.q.toLowerCase())) &&
    (!search.bank || bankLabel(t) === search.bank) &&
    (!search.month || t.txn_date.startsWith(search.month)) &&
    (!search.dir || t.direction === search.dir) &&
    (!search.cat || t.category === search.cat) &&
    (!search.tax || t.tax_category === search.tax) &&
    (!search.status || t.status === search.status)), [txns, search]);
  const months = uniq(txns.map((t) => t.txn_date.slice(0, 7))).reverse();
  const cats = uniq(txns.map((t) => t.category));
  const taxes = uniq(txns.map((t) => t.tax_category));
  const counted = filtered.filter((t) => t.status === "confirmed");
  const inSum = counted.filter((t) => t.direction === "in").reduce((s2, t) => s2 + Number(t.amount), 0);
  const outSum = counted.filter((t) => t.direction === "out").reduce((s2, t) => s2 + Number(t.amount), 0);
  if (txns.length === 0) {
    return hideDirection
      ? <EmptyTab text={personal ? "No income recorded yet. Upload a payment receipt as \"Money I received\"." : "No sales yet. Record a sale on Home, or upload a payment receipt as \"Money I received\"."} to={personal ? "/upload" : "/app"} cta={personal ? "Add income" : "Record a sale"} />
      : <EmptyTab text="No bank transactions yet. Upload a bank statement PDF and they appear here." to="/statements" cta="Upload a statement" />;
  }
  return (
    <section className="mt-6">
      <TotalBar label={`${title}${search.month ? ` in ${search.month}` : ""}`} value={hideDirection ? inSum : inSum - outSum}
        extra={hideDirection ? `${counted.length} confirmed` : `${money(inSum)} in · ${money(outSum)} out`} />
      <label className="mb-3 block text-sm font-medium">Search
        <input className={inputClass} type="search" placeholder={hideDirection ? "Customer or note" : "Name or description"} value={search.q ?? ""} onChange={(e) => setSearch({ q: e.target.value || undefined })} />
      </label>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Select label="Bank account" value={search.bank} options={opts(uniq(txns.map(bankLabel)))} onChange={(v) => setSearch({ bank: v })} />
        <Select label="Month" value={search.month} options={opts(months)} onChange={(v) => setSearch({ month: v })} />
        {!hideDirection && <Select label="Direction" value={search.dir} options={[{ value: "in", label: "Money in" }, { value: "out", label: "Money out" }]} onChange={(v) => setSearch({ dir: v })} />}
        <Select label="Category" value={search.cat} options={opts(cats)} onChange={(v) => setSearch({ cat: v })} />
        <Select label="Tax category" value={search.tax} options={opts(taxes)} onChange={(v) => setSearch({ tax: v })} />
        <Select label="Status" value={search.status} options={uniq(txns.map((t) => t.status)).map((s) => ({ value: s, label: statusLabel(s) }))} onChange={(v) => setSearch({ status: v })} />
      </div>
      <datalist id="txn-categories">{cats.map((c) => <option key={c} value={c} />)}</datalist>
      <datalist id="txn-tax-categories">{taxes.map((c) => <option key={c} value={c} />)}</datalist>
      {filtered.length === 0 ? <Empty /> : (
        <ul className="mt-5 divide-y divide-border rounded-xl border border-border">
          {filtered.map((t) => <TxnRow key={t.id} txn={t} />)}
        </ul>
      )}
    </section>
  );
}

function TxnRow({ txn }: { txn: RecordTxn }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  async function save(field: "category" | "tax_category", raw: string) {
    const value = raw.trim() || null;
    if (value === txn[field]) return;
    setState("saving");
    const { error } = await supabase.from("transactions").update({ [field]: value }).eq("id", txn.id).eq("business_id", txn.business_id);
    if (error) { setState("error"); return; }
    setState("saved");
    await queryClient.invalidateQueries({ queryKey: ["records"] });
  }
  return (
    <li className="px-4 py-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium">{txn.description || txn.counterparty || "No description"}</p>
          <p className="truncate text-sm text-muted-foreground">{txn.txn_date} · {!txn.bank_name && !txn.account_last4 && (txn.source === "bill" || txn.source === "manual") ? "From an upload" : bankLabel(txn)}</p>
        </div>
        <div className="text-right">
          <p className={`font-medium ${txn.direction === "in" ? "text-primary" : ""}`}>{txn.direction === "in" ? "+" : "−"}{money(txn.amount)}</p>
          <StatusPill status={txn.status} />
        </div>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-3 sm:max-w-md">
        <label className="text-xs font-medium text-muted-foreground">Category
          <input list="txn-categories" defaultValue={txn.category ?? ""} onBlur={(e) => save("category", e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className={inputClass} />
        </label>
        <label className="text-xs font-medium text-muted-foreground">Tax category
          <input list="txn-tax-categories" defaultValue={txn.tax_category ?? ""} onBlur={(e) => save("tax_category", e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className={inputClass} />
        </label>
      </div>
      {state !== "idle" && <p className={`mt-1 text-xs ${state === "error" ? "text-destructive" : "text-muted-foreground"}`}>{state === "saving" ? "Saving…" : state === "saved" ? "Saved" : "Couldn't save. Try again."}</p>}
    </li>
  );
}
