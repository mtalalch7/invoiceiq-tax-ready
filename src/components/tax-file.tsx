import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { AlertTriangle, Check, Circle, Download, FileText, Trash2, Upload } from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { Workspace } from "@/lib/workspace";
import { downloadRecordsWorkbook, type RecordBill, type RecordTxn } from "@/lib/records";
import { formatPkr } from "@/lib/settings";
import { inTaxYear, statementGrid, taxYearLabel, taxYearRange, type BankAccountRow, type StatementRow } from "@/lib/statements";
import {
  FILER_DOC_ACCEPT, FILER_DOC_BUCKET, LINK_DAYS, fileExtension, statementsForYear, validateFilerDoc,
  type FilerDoc, type FilerDocKind,
} from "@/lib/filer-docs";
import { DOC_STATUS_LABEL, docItems, readiness } from "@/lib/readiness";

/** Shared by the Tax pack page and the tax filer's Client file. */

const card = "rounded-2xl border border-border bg-card p-5";
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export async function loadTaxYear(businessId: string, ty: number) {
  const { start, end } = taxYearRange(ty);
  const [bills, txns, statements, accounts] = await Promise.all([
    supabase.from("bills").select("id, business_id, vendor, invoice_no, bill_date, due_date, total, tax, category, status, file_path")
      .eq("business_id", businessId).gte("bill_date", start).lte("bill_date", end).limit(5000),
    supabase.from("transactions").select("id, business_id, bank_name, account_last4, txn_date, description, counterparty, direction, amount, category, tax_category, tax_deducted, source, note, status")
      .eq("business_id", businessId).gte("txn_date", start).lte("txn_date", end).order("txn_date").limit(10000),
    supabase.from("statements").select("id, bank_name, account_last4, period_start, period_end, received_at, status, file_path").eq("business_id", businessId),
    supabase.from("bank_accounts").select("id, bank_name, account_last4, nickname").eq("business_id", businessId),
  ]);
  if (bills.error) throw bills.error;
  if (txns.error) throw txns.error;
  return {
    bills: (bills.data ?? []) as RecordBill[],
    txns: (txns.data ?? []) as RecordTxn[],
    statements: (statements.data ?? []) as StatementRow[],
    accounts: accounts.error ? [] : ((accounts.data ?? []) as BankAccountRow[]),
  };
}


export async function loadFilerDocs(businessId: string, ty: number): Promise<FilerDoc[] | null> {
  const { data, error } = await supabase.from("filer_documents").select("id, business_id, tax_year, kind, file_path, file_name, created_at")
    .eq("business_id", businessId).eq("tax_year", ty).order("created_at");
  if (error) return null; // table not set up yet
  return (data ?? []) as FilerDoc[];
}

/** Signed links (7 days) for this year's filer documents and statement PDFs. */
export async function documentLinks(businessId: string, ty: number, statements: StatementRow[]) {
  const seconds = LINK_DAYS * 24 * 3600;
  const links: { label: string; url: string }[] = [];
  const docs = (await loadFilerDocs(businessId, ty)) ?? [];
  for (const d of docs) {
    const { data, error } = await supabase.storage.from(FILER_DOC_BUCKET).createSignedUrl(d.file_path, seconds);
    if (error) throw error;
    const kind = docKindLabel(d.kind);
    links.push({ label: `${kind}: ${d.file_name}`, url: data.signedUrl });
  }
  const { start, end } = taxYearRange(ty);
  for (const s of statementsForYear(statements, start, end)) {
    const { data, error } = await supabase.storage.from("statements").createSignedUrl(s.file_path!, seconds);
    if (error) throw error;
    const period = [s.period_start, s.period_end].filter(Boolean).join(" to ");
    links.push({ label: `Bank statement: ${[s.bank_name, s.account_last4 ? `••${s.account_last4}` : ""].filter(Boolean).join(" ")}${period ? ` (${period})` : ""}`, url: data.signedUrl });
  }
  return links;
}

const docKindLabel = (kind: string) =>
  kind === "salary_certificate" ? "Salary certificate" : kind === "tax_deduction_certificate" ? "Tax deduction certificate" : kind === "property_documents" ? "Property documents" : "Document";


export function DownloadButton({ ty, bills, txns }: { ty: number; bills: RecordBill[]; txns: RecordTxn[] }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      onClick={async () => { setBusy(true); try { await downloadRecordsWorkbook(bills, txns, `InvoiceIQ-tax-year-${ty}.xlsx`); } finally { setBusy(false); } }}
      disabled={busy}
      className="inline-flex items-center gap-2 rounded-md border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted disabled:opacity-60"
    >
      <Download className="h-4 w-4" aria-hidden /> {busy ? "Preparing…" : "Download Excel"}
    </button>
  );
}



const SKIP_STORE = "invoiceiq-doc-skips";

/** "Not needed" ticks: saved in filer_doc_skips when that table exists, otherwise in this browser. */
async function loadSkips(businessId: string, ty: number): Promise<{ kinds: string[]; db: boolean }> {
  const { data, error } = await supabase.from("filer_doc_skips" as never).select("kind").eq("business_id", businessId).eq("tax_year", ty);
  if (!error) return { kinds: ((data ?? []) as { kind: string }[]).map((r) => r.kind), db: true };
  try {
    const all = JSON.parse(localStorage.getItem(SKIP_STORE) || "{}") as Record<string, string[]>;
    return { kinds: all[`${businessId}:${ty}`] ?? [], db: false };
  } catch { return { kinds: [], db: false }; }
}

export function useSkips(businessId: string, ty: number) {
  const qc = useQueryClient();
  const key = ["filer-doc-skips", businessId, ty];
  const q = useQuery({ queryKey: key, queryFn: () => loadSkips(businessId, ty) });
  const m = useMutation({
    mutationFn: async ({ kind, on }: { kind: FilerDocKind; on: boolean }) => {
      if (q.data?.db) {
        const t = supabase.from("filer_doc_skips" as never);
        const { error } = on
          ? await t.insert({ business_id: businessId, tax_year: ty, kind } as never)
          : await t.delete().eq("business_id", businessId).eq("tax_year", ty).eq("kind", kind);
        if (error) throw error;
      } else {
        const all = JSON.parse(localStorage.getItem(SKIP_STORE) || "{}") as Record<string, string[]>;
        const k = `${businessId}:${ty}`;
        const cur = new Set(all[k] ?? []);
        if (on) cur.add(kind); else cur.delete(kind);
        all[k] = [...cur];
        localStorage.setItem(SKIP_STORE, JSON.stringify(all));
      }
    },
    onSuccess: (_d, v) => { toast.success(v.on ? "Marked not needed" : "Marked as needed"); return qc.invalidateQueries({ queryKey: key }); },
    onError: (e: Error) => { toast.error(e.message); },
  });
  return { skipped: q.data?.kinds ?? [], toggle: (kind: FilerDocKind, on: boolean) => m.mutate({ kind, on }), ready: q.isSuccess };
}

export function ReadinessCard({ workspace, ty, data, today, fix = true }: {
  workspace: Workspace; ty: number; data: Awaited<ReturnType<typeof loadTaxYear>>; today: Date; fix?: boolean;
}) {
  const { business } = workspace;
  const docs = useQuery({ queryKey: ["filer-docs", business.id, ty], queryFn: () => loadFilerDocs(business.id, ty) });
  const skips = useSkips(business.id, ty);
  const grid = statementGrid(data.statements.filter((s) => s.status !== "failed"), data.accounts, ty, today);
  const review = data.bills.filter((b) => b.status === "needs_review").length + data.txns.filter((t) => t.status === "needs_review").length;
  const items = docItems(docs.data ?? [], skips.skipped);
  const r = readiness(grid, items, review);
  const included = data.txns.filter((t) => t.status === "confirmed" && inTaxYear(t.txn_date, ty));
  const billsIncluded = data.bills.filter((b) => b.status === "unpaid" || b.status === "paid");
  const taxDeducted = included.reduce((s, t) => s + Number(t.tax_deducted ?? 0), 0);
  const tone = r.score >= 80 ? "text-primary" : r.score >= 50 ? "text-review" : "text-destructive";

  if (docs.isPending || !skips.ready) return <div className="h-48 animate-pulse rounded-2xl bg-muted" aria-label="Loading" />;
  return (
    <section className={card} data-tour="tax-checklist" aria-labelledby="ready-title">
      <div className="flex flex-wrap items-center gap-5">
        <div className="relative h-24 w-24 shrink-0" role="img" aria-label={`${r.score}% complete`}>
          <svg viewBox="0 0 36 36" className="h-24 w-24 -rotate-90">
            <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--muted)" strokeWidth="3.2" />
            <circle cx="18" cy="18" r="15.9" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round"
              className={tone} strokeDasharray={`${r.score} 100`} pathLength={100} />
          </svg>
          <span className={`absolute inset-0 flex items-center justify-center text-2xl font-bold ${tone}`}>{r.score}%</span>
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="ready-title" className="text-xl font-semibold">Your tax file is {r.score}% complete</h2>
          <p className="mt-1 text-sm text-muted-foreground">{taxYearLabel(ty)}. Bank statements count for half, filer documents for 30% and an empty Review for 20%.</p>
        </div>
      </div>
      {r.missing.length === 0 ? (
        <p className="mt-4 flex items-center gap-2 text-sm font-medium text-primary"><Check className="h-4 w-4" aria-hidden /> Nothing missing. Your filer has everything we know about.</p>
      ) : (
        <>
          <h3 className="mt-5 text-sm font-semibold">Still missing</h3>
          <ul className="mt-2 divide-y divide-border rounded-xl border border-border">
            {r.missing.map((m, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="flex min-w-0 items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-review" aria-hidden />{m.text}</span>
                {fix && (m.kind === "statement" || m.kind === "locked" ? (
                  <Link to="/statements" className="shrink-0 rounded-md border border-border px-3 py-1.5 font-medium hover:bg-muted">{m.kind === "locked" ? "Unlock statement" : "Upload statement"}</Link>
                ) : m.kind === "document" ? (
                  <a href="#filer-docs" className="shrink-0 rounded-md border border-border px-3 py-1.5 font-medium hover:bg-muted">Upload certificate</a>
                ) : (
                  <Link to="/review" className="shrink-0 rounded-md border border-border px-3 py-1.5 font-medium hover:bg-muted">Open Review</Link>
                ))}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-4 text-xs text-muted-foreground">
        Included: {included.length} bank {included.length === 1 ? "transaction" : "transactions"} and {billsIncluded.length} {billsIncluded.length === 1 ? "bill" : "bills"}{taxDeducted ? `; tax deducted ${formatPkr(taxDeducted)}` : ""}.
      </p>
    </section>
  );
}

/** Read-only statement months per bank account, for the Client file. */
export function StatementMonths({ ty, data, today }: { ty: number; data: Awaited<ReturnType<typeof loadTaxYear>>; today: Date }) {
  const grid = statementGrid(data.statements.filter((s) => s.status !== "failed"), data.accounts, ty, today);
  const cls = { received: "bg-primary text-primary-foreground", locked: "bg-review-soft text-review", missing: "border border-dashed border-review text-review", future: "bg-muted text-muted-foreground" } as const;
  const word = { received: "received", locked: "locked", missing: "missing", future: "not yet due" } as const;
  return (
    <section className={card}>
      <h2 className="text-lg font-semibold">Bank statements by month</h2>
      {grid.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No bank statements have been added for {taxYearLabel(ty)} yet.</p> : (
        <div className="mt-3 space-y-4">
          {grid.map((r) => (
            <div key={r.key}>
              <p className="text-sm font-medium">{r.label}</p>
              <ul className="mt-2 grid grid-cols-6 gap-1.5 sm:grid-cols-12">
                {r.months.map((m) => (
                  <li key={m.key} className={`rounded-md px-1 py-1.5 text-center text-xs font-medium ${cls[m.state]}`} title={`${m.label}: ${word[m.state]}`}>
                    {m.label.slice(0, 3)}<span className="sr-only"> {word[m.state]}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">Green: received · amber: locked with a password · dashed: missing · grey: not due yet</p>
        </div>
      )}
    </section>
  );
}

export function FilerDocuments({ workspace, ty, readOnly = false }: { workspace: Workspace; ty: number; readOnly?: boolean }) {
  const { business, membership } = workspace;
  const canEdit = !readOnly && (membership.role === "owner" || membership.role === "accountant");
  const skips = useSkips(business.id, ty);
  const qc = useQueryClient();
  const key = ["filer-docs", business.id, ty];
  const q = useQuery({ queryKey: key, queryFn: () => loadFilerDocs(business.id, ty) });
  const [error, setError] = useState<string | null>(null);

  const upload = useMutation({
    mutationFn: async ({ kind, file }: { kind: FilerDocKind; file: File }) => {
      const invalid = validateFilerDoc(file);
      if (invalid) throw new Error(invalid);
      const path = `${business.id}/${crypto.randomUUID()}.${fileExtension(file.name)}`;
      const up = await supabase.storage.from(FILER_DOC_BUCKET).upload(path, file, { contentType: file.type || undefined, upsert: false });
      if (up.error) throw up.error;
      const ins = await supabase.from("filer_documents").insert({ business_id: business.id, tax_year: ty, kind, file_path: path, file_name: file.name.slice(0, 200) });
      if (ins.error) { await supabase.storage.from(FILER_DOC_BUCKET).remove([path]); throw ins.error; }
    },
    onMutate: () => setError(null),
    onError: (e: Error) => setError(e.message),
    onSuccess: () => { toast.success("Document uploaded"); return qc.invalidateQueries({ queryKey: ["filer-docs", business.id] }); },
  });

  const remove = useMutation({
    mutationFn: async (d: FilerDoc) => {
      const del = await supabase.from("filer_documents").delete().eq("id", d.id);
      if (del.error) throw del.error;
      await supabase.storage.from(FILER_DOC_BUCKET).remove([d.file_path]);
    },
    onError: (e: Error) => setError(e.message),
    onSuccess: () => { toast.success("Document removed"); return qc.invalidateQueries({ queryKey: ["filer-docs", business.id] }); },
  });

  async function open(d: FilerDoc) {
    const { data, error: e } = await supabase.storage.from(FILER_DOC_BUCKET).createSignedUrl(d.file_path, 3600);
    if (e) { setError(e.message); return; }
    window.open(data.signedUrl, "_blank", "noopener");
  }

  return (
    <section className={card} data-tour="filer-docs" id="filer-docs">
      <h2 className="text-lg font-semibold">Documents for your filer</h2>
      <p className="mt-1 text-sm text-muted-foreground">Your filer may also need these documents along with your bank records.</p>
      <p className="mt-1 text-xs text-muted-foreground">Uploaded documents are sent to your filer as secure links with the tax pack note.</p>
      {q.isPending ? <div className="mt-4 h-24 animate-pulse rounded-xl bg-muted" aria-label="Loading" />
        : q.data === null ? <p className="mt-4 rounded-md border border-border p-3 text-sm text-muted-foreground">Document uploads aren't switched on yet.</p>
        : (
          <ul className="mt-4 divide-y divide-border">
            {docItems(q.data ?? [], skips.skipped).map((item) => {
              const files = (q.data ?? []).filter((d) => d.kind === item.kind);
              return (
                <li key={item.kind} className="py-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-2">
                      {item.status === "uploaded" ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                        : item.status === "not_yet" ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-review" aria-hidden />
                        : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />}
                      <div>
                        <p className="text-sm font-medium">
                          {item.label}{" "}
                          <span className={`ml-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${item.status === "uploaded" ? "bg-accent text-accent-foreground" : item.status === "not_yet" ? "bg-review-soft text-review" : "bg-muted text-muted-foreground"}`}>
                            {DOC_STATUS_LABEL[item.status]}
                          </span>
                        </p>
                        <p className="mt-0.5 max-w-xl text-sm text-muted-foreground">{item.hint}</p>
                      </div>
                    </div>
                    {canEdit && (
                      <div className="flex flex-wrap items-center gap-2">
                        {item.status !== "uploaded" && (
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-muted-foreground">
                            <input type="checkbox" className="h-4 w-4 accent-primary" checked={item.status === "not_needed"}
                              onChange={(e) => skips.toggle(item.kind, e.target.checked)} />
                            Not needed
                          </label>
                        )}
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-muted focus-within:ring-2 focus-within:ring-ring">
                          <Upload className="h-4 w-4" aria-hidden /> {upload.isPending && upload.variables?.kind === item.kind ? "Uploading…" : "Upload"}
                          <input type="file" accept={FILER_DOC_ACCEPT} className="sr-only" disabled={upload.isPending}
                            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload.mutate({ kind: item.kind, file: f }); }} />
                        </label>
                      </div>
                    )}
                  </div>
                  {files.length > 0 && (
                    <ul className="ml-6 mt-2 space-y-1">
                      {files.map((d) => (
                        <li key={d.id} className="flex items-center gap-2 text-sm">
                          <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                          <button onClick={() => void open(d)} className="truncate text-primary hover:underline">{d.file_name}</button>
                          <span className="shrink-0 text-xs text-muted-foreground">{fmtDate(d.created_at)}</span>
                          {canEdit && (
                            <button onClick={() => remove.mutate(d)} disabled={remove.isPending} aria-label={`Remove ${d.file_name}`} className="ml-auto rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive">
                              <Trash2 className="h-4 w-4" aria-hidden />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
    </section>
  );
}
