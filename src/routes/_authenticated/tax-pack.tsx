import { createFileRoute, Link } from "@tanstack/react-router";
import { EmailInput } from "@/components/email-input";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AlertTriangle, Check, Circle, Download, FileText, Lock, Mail, Send, Trash2, Upload } from "lucide-react";
import { WorkspaceHeader } from "@/components/workspace-header";
import { supabase } from "@/lib/supabase";
import { useWorkspace, type Workspace } from "@/lib/workspace";
import { downloadRecordsWorkbook, exportLocked, type RecordBill, type RecordTxn } from "@/lib/records";
import { formatPkr, isOwner, validInviteEmail } from "@/lib/settings";
import {
  currentTaxYear, inTaxYear, missingMonths, statementGrid, taxYearLabel, taxYearRange,
  type BankAccountRow, type StatementRow,
} from "@/lib/statements";
import {
  FILER_DOC_ACCEPT, FILER_DOC_BUCKET, LINK_DAYS, docChecklist, fileExtension, linksHtml, statementsForYear, validateFilerDoc,
  type FilerDoc, type FilerDocKind,
} from "@/lib/filer-docs";
import { TAX_PACK_DISCLAIMER, TAX_PACK_ROLES, htmlToText, noteFromPayload, taxPackError, textToHtml } from "@/lib/tax-pack";

export const Route = createFileRoute("/_authenticated/tax-pack")({
  head: () => ({
    meta: [
      { title: "Tax pack — InvoiceIQ" },
      { name: "description", content: "Get your year's records ready for your tax filer." },
      { property: "og:title", content: "Tax pack — InvoiceIQ" },
      { property: "og:description", content: "Get your year's records ready for your tax filer." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: TaxPackPage,
});

const card = "rounded-2xl border border-border bg-card p-5";
const inputClass = "w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-ring";

async function loadTaxYear(businessId: string, ty: number) {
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

function TaxPackPage() {
  const w = useWorkspace();
  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <WorkspaceHeader />
      <main className="mx-auto max-w-4xl space-y-5 px-4 pb-16 pt-8 sm:px-5">
        <div>
          <p className="text-sm font-medium text-primary">Tax pack</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Get your year ready for your tax filer</h1>
          <p className="mt-2 rounded-md bg-muted p-3 text-sm">{TAX_PACK_DISCLAIMER}</p>
        </div>
        {w.isPending ? <div className="h-64 animate-pulse rounded-2xl bg-muted" aria-label="Loading" />
          : w.isError ? <p className="rounded-xl border border-destructive p-5 text-destructive">We couldn't load your account. Please refresh.</p>
          : !w.data ? <div className={card}><p>Set up your account first.</p><Link to="/app" className="mt-4 inline-block rounded-md bg-primary px-4 py-2.5 font-medium text-primary-foreground">Finish setup</Link></div>
          : !TAX_PACK_ROLES.includes(w.data.membership.role) ? (
            <div className={`${card} flex items-start gap-3`}><Lock className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden /><p>Only the owner or the tax filer can see the tax pack.</p></div>
          ) : <TaxPack workspace={w.data} />}
      </main>
    </div>
  );
}

function TaxPack({ workspace }: { workspace: Workspace }) {
  const today = new Date();
  const thisYear = currentTaxYear(today);
  const [ty, setTy] = useState(thisYear);
  const { business } = workspace;
  const q = useQuery({ queryKey: ["tax-year", business.id, ty], queryFn: () => loadTaxYear(business.id, ty) });
  const locked = exportLocked(business.plan);

  return (
    <>
      <label className="block max-w-md text-sm font-medium">Tax year
        <select className={`${inputClass} mt-1`} value={ty} onChange={(e) => setTy(Number(e.target.value))}>
          {[thisYear, thisYear - 1, thisYear - 2].map((y) => <option key={y} value={y}>{taxYearLabel(y)}</option>)}
        </select>
      </label>

      {q.isPending ? <div className="h-48 animate-pulse rounded-2xl bg-muted" aria-label="Loading" />
        : q.isError ? <p className="rounded-xl border border-destructive p-5 text-destructive">We couldn't load this tax year. Please refresh.</p>
        : <Checklist ty={ty} data={q.data} today={today} />}

      {q.data && <FilerDocuments workspace={workspace} ty={ty} txns={q.data.txns} />}

      {locked ? (
        <div className={`${card} flex flex-wrap items-center justify-between gap-3`}>
          <p className="flex items-center gap-2 text-sm"><Lock className="h-4 w-4 text-muted-foreground" aria-hidden />The tax pack needs the Student or Business Pro plan.</p>
          {isOwner(workspace.membership.role) && <Link to="/settings/plan" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">See plans</Link>}
        </div>
      ) : (
        <>
          {q.data && (
            <div className="flex flex-wrap gap-3" data-tour="tax-download">
              <DownloadButton ty={ty} bills={q.data.bills} txns={q.data.txns} />
            </div>
          )}
          <NoteForFiler ty={ty} businessId={business.id} statements={q.data?.statements ?? []} />
          {isOwner(workspace.membership.role) && <InviteFiler workspace={workspace} />}
        </>
      )}
    </>
  );
}

function Checklist({ ty, data, today }: { ty: number; data: Awaited<ReturnType<typeof loadTaxYear>>; today: Date }) {
  const grid = statementGrid(data.statements.filter((s) => s.status !== "failed"), data.accounts, ty, today);
  const gaps = missingMonths(grid);
  const reviewBills = data.bills.filter((b) => b.status === "needs_review").length;
  const reviewTxns = data.txns.filter((t) => t.status === "needs_review").length;
  const included = data.txns.filter((t) => t.status === "confirmed" && inTaxYear(t.txn_date, ty));
  const billsIncluded = data.bills.filter((b) => b.status === "unpaid" || b.status === "paid");
  const taxDeducted = included.reduce((s, t) => s + Number(t.tax_deducted ?? 0), 0);
  const review = reviewBills + reviewTxns;

  return (
    <section className={card} data-tour="tax-checklist">
      <h2 className="text-lg font-semibold">Is everything ready?</h2>
      <ul className="mt-3 space-y-3 text-sm">
        {gaps.length === 0 ? (
          <Item ok={false}>No bank statements yet. Forward your bank emails, or upload statements on the <Link to="/statements" className="font-medium text-primary underline">Statements</Link> page.</Item>
        ) : gaps.map((g) => (
          <Item key={g.label} ok={g.missing.length === 0 && g.locked.length === 0}>
            <span className="font-medium">{g.label}:</span>{" "}
            {g.missing.length === 0 && g.locked.length === 0 ? "all months so far received"
              : [g.missing.length ? `missing ${g.missing.join(", ")}` : "", g.locked.length ? `locked ${g.locked.join(", ")}` : ""].filter(Boolean).join("; ")}
          </Item>
        ))}
        <Item ok={review === 0}>
          {review === 0 ? "Nothing waiting for review" : <>{review} {review === 1 ? "item needs" : "items need"} review. <Link to="/review" className="font-medium text-primary underline">Review now</Link></>}
        </Item>
        <Item ok={included.length + billsIncluded.length > 0}>
          {included.length} bank {included.length === 1 ? "transaction" : "transactions"} and {billsIncluded.length} {billsIncluded.length === 1 ? "bill" : "bills"} included{taxDeducted ? `; tax deducted ${formatPkr(taxDeducted)}` : ""}
        </Item>
      </ul>
    </section>
  );
}

function Item({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      {ok ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-review" aria-hidden />}
      <span>{children}</span>
    </li>
  );
}

function DownloadButton({ ty, bills, txns }: { ty: number; bills: RecordBill[]; txns: RecordTxn[] }) {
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

async function callTaxPack(body: Record<string, unknown>) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { ok: false, status: 401, payload: null as unknown };
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 90_000);
  try {
    const res = await fetch("/api/tax-pack", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const raw = await res.text();
    let payload: unknown = raw;
    try { payload = JSON.parse(raw); } catch { /* text or HTML reply */ }
    return { ok: res.ok, status: res.status, payload };
  } catch {
    return { ok: false, status: 0, payload: null as unknown };
  } finally {
    window.clearTimeout(timer);
  }
}

function NoteForFiler({ ty, businessId, statements }: { ty: number; businessId: string; statements: StatementRow[] }) {
  const [withLinks, setWithLinks] = useState(true);
  const [note, setNote] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"preview" | "send" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function prepare() {
    setBusy("preview"); setError(null); setSentTo(null);
    const r = await callTaxPack({ action: "preview", tax_year: ty });
    setBusy(null);
    if (!r.ok) { setError(taxPackError(r.status, r.payload)); return; }
    const html = noteFromPayload(r.payload);
    if (!html) { setError("The note came back empty. Please try again."); return; }
    setNote(htmlToText(html));
  }

  async function send() {
    if (!note) return;
    if (!validInviteEmail(email)) { setError("Enter your tax filer's email address."); return; }
    setBusy("send"); setError(null);
    let links: { label: string; url: string }[] = [];
    if (withLinks) {
      try { links = await documentLinks(businessId, ty, statements); }
      catch { setBusy(null); setError("We couldn't prepare the document links. Untick \"Include links\" or try again."); return; }
    }
    const r = await callTaxPack({ action: "send", tax_year: ty, filer_email: email.trim(), note: textToHtml(note) + linksHtml(links) });
    setBusy(null);
    if (!r.ok) { setError(taxPackError(r.status, r.payload)); return; }
    setSentTo(email.trim());
    toast.success(`Tax pack sent to ${email.trim()}`);
  }

  return (
    <section className={card} data-tour="filer-note">
      <h2 className="text-lg font-semibold">Note for your tax filer</h2>
      <p className="mt-1 text-sm text-muted-foreground">We write a short summary of your year. You can edit it before sending; the Excel file goes with it.</p>
      {note == null ? (
        <button onClick={prepare} disabled={busy !== null} className="mt-4 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
          {busy === "preview" ? "Preparing the note…" : "Prepare note for my filer"}
        </button>
      ) : (
        <>
          <label className="mt-4 block text-sm font-medium">Note (you can edit this)
            <textarea className={`${inputClass} mt-1 min-h-64 font-mono text-xs leading-relaxed`} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <label className="mt-3 flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={withLinks} onChange={(e) => setWithLinks(e.target.checked)} />
            <span>Include secure links to my documents and original bank statement PDFs (they open for {LINK_DAYS} days).</span>
          </label>
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
            <label className="block text-sm font-medium">Tax filer's email
              <EmailInput className={`${inputClass} mt-1`} value={email} onValueChange={setEmail} placeholder="filer@example.com" maxLength={200} />
            </label>
            <button onClick={send} disabled={busy !== null} className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
              <Send className="h-4 w-4" aria-hidden /> {busy === "send" ? "Sending…" : "Send to tax filer"}
            </button>
          </div>
          <button onClick={prepare} disabled={busy !== null} className="mt-3 text-sm font-medium text-primary hover:underline disabled:opacity-60">
            {busy === "preview" ? "Preparing…" : "Start the note again"}
          </button>
        </>
      )}
      <div aria-live="polite">
        {error && <p className="mt-3 rounded-md border border-destructive p-3 text-sm text-destructive">{error}</p>}
        {sentTo && <p className="mt-3 flex items-center gap-2 rounded-md border border-primary bg-accent p-3 text-sm"><Mail className="h-4 w-4 text-primary" aria-hidden />Sent to {sentTo} with the Excel file{withLinks ? " and document links" : ""}.</p>}
      </div>
    </section>
  );
}

function InviteFiler({ workspace }: { workspace: Workspace }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function invite() {
    const clean = email.trim().toLowerCase();
    if (!validInviteEmail(clean)) { setMsg({ ok: false, text: "Enter a valid email address." }); return; }
    setBusy(true);
    const { error } = await supabase.from("invites").insert({ business_id: workspace.business.id, email: clean, role: "tax_filer" });
    setBusy(false);
    if (error) { setMsg({ ok: false, text: error.message }); return; }
    setEmail("");
    setMsg({ ok: true, text: `Invite saved. Ask ${clean} to sign up on InvoiceIQ with this email; they get read-only access as your tax filer.` });
    void qc.invalidateQueries({ queryKey: ["team"] });
  }
  return (
    <section className={card}>
      <h2 className="text-lg font-semibold">Invite your tax filer</h2>
      <p className="mt-1 text-sm text-muted-foreground">They get their own read-only login to your records and this tax pack.</p>
      <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void invite(); }}>
        <EmailInput className={inputClass} value={email} onValueChange={setEmail} placeholder="filer@example.com" maxLength={200} aria-label="Tax filer's email" />
        <button disabled={busy} className="rounded-md border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted disabled:opacity-60">{busy ? "Inviting…" : "Invite as tax filer"}</button>
      </form>
      {msg && <p className={`mt-3 text-sm ${msg.ok ? "" : "text-destructive"}`}>{msg.text}</p>}
    </section>
  );
}

async function loadFilerDocs(businessId: string, ty: number): Promise<FilerDoc[] | null> {
  const { data, error } = await supabase.from("filer_documents").select("id, business_id, tax_year, kind, file_path, file_name, created_at")
    .eq("business_id", businessId).eq("tax_year", ty).order("created_at");
  if (error) return null; // table not set up yet
  return (data ?? []) as FilerDoc[];
}

/** Signed links (7 days) for this year's filer documents and statement PDFs. */
async function documentLinks(businessId: string, ty: number, statements: StatementRow[]) {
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

function FilerDocuments({ workspace, ty, txns }: { workspace: Workspace; ty: number; txns: RecordTxn[] }) {
  const { business, membership } = workspace;
  const canEdit = membership.role === "owner" || membership.role === "accountant";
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
    onSuccess: () => { toast.success("Document uploaded"); return qc.invalidateQueries({ queryKey: key }); },
  });

  const remove = useMutation({
    mutationFn: async (d: FilerDoc) => {
      const del = await supabase.from("filer_documents").delete().eq("id", d.id);
      if (del.error) throw del.error;
      await supabase.storage.from(FILER_DOC_BUCKET).remove([d.file_path]);
    },
    onError: (e: Error) => setError(e.message),
    onSuccess: () => { toast.success("Document removed"); return qc.invalidateQueries({ queryKey: key }); },
  });

  async function open(d: FilerDoc) {
    const { data, error: e } = await supabase.storage.from(FILER_DOC_BUCKET).createSignedUrl(d.file_path, 3600);
    if (e) { setError(e.message); return; }
    window.open(data.signedUrl, "_blank", "noopener");
  }

  return (
    <section className={card} data-tour="filer-docs">
      <h2 className="text-lg font-semibold">Documents for your filer</h2>
      <p className="mt-1 text-sm text-muted-foreground">Your filer may also need these documents along with your bank records.</p>
      {q.isPending ? <div className="mt-4 h-24 animate-pulse rounded-xl bg-muted" aria-label="Loading" />
        : q.data === null ? <p className="mt-4 rounded-md border border-border p-3 text-sm text-muted-foreground">Document uploads aren't switched on yet.</p>
        : (
          <ul className="mt-4 divide-y divide-border">
            {docChecklist(q.data ?? [], txns).map((item) => {
              const files = (q.data ?? []).filter((d) => d.kind === item.kind);
              return (
                <li key={item.kind} className="py-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-2">
                      {item.status === "uploaded" ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                        : item.status === "needed" ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-review" aria-hidden />
                        : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />}
                      <div>
                        <p className="text-sm font-medium">
                          {item.label}{" "}
                          <span className={`text-xs font-normal ${item.status === "needed" ? "text-review" : "text-muted-foreground"}`}>
                            {item.status === "uploaded" ? `· ${item.count} uploaded` : item.status === "needed" ? "· needed for your records" : "· if it applies"}
                          </span>
                        </p>
                        <p className="mt-0.5 max-w-xl text-sm text-muted-foreground">{item.hint}</p>
                      </div>
                    </div>
                    {canEdit && (
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-muted">
                        <Upload className="h-4 w-4" aria-hidden /> {upload.isPending && upload.variables?.kind === item.kind ? "Uploading…" : "Upload"}
                        <input type="file" accept={FILER_DOC_ACCEPT} className="sr-only" disabled={upload.isPending}
                          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload.mutate({ kind: item.kind, file: f }); }} />
                      </label>
                    )}
                  </div>
                  {files.length > 0 && (
                    <ul className="ml-6 mt-2 space-y-1">
                      {files.map((d) => (
                        <li key={d.id} className="flex items-center gap-2 text-sm">
                          <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                          <button onClick={() => void open(d)} className="truncate text-primary hover:underline">{d.file_name}</button>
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
