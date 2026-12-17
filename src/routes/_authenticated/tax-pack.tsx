import { createFileRoute, Link } from "@tanstack/react-router";
import { EmailInput } from "@/components/email-input";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AlertTriangle, Check, Circle, Download, FileText, Lock, Mail, Send, Trash2, Upload } from "lucide-react";
import { WorkspaceHeader } from "@/components/workspace-header";
import { DownloadButton, FilerDocuments, ReadinessCard, documentLinks, loadTaxYear } from "@/components/tax-file";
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
        : <ReadinessCard workspace={workspace} ty={ty} data={q.data} today={today} />}

      {q.data && <FilerDocuments workspace={workspace} ty={ty} />}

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

