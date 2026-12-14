import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Check, FileUp, Lock, Minus } from "lucide-react";
import { WorkspaceHeader } from "@/components/workspace-header";
import { supabase } from "@/lib/supabase";
import { useWorkspace, type Workspace } from "@/lib/workspace";
import { validateStatementFile } from "@/lib/bank-emails";
import { readErrorFor } from "@/lib/uploads";
import { currentTaxYear, statementGrid, taxYearLabel, type BankAccountRow, type MonthState, type StatementRow } from "@/lib/statements";

export const Route = createFileRoute("/_authenticated/statements")({
  head: () => ({
    meta: [
      { title: "Statements — InvoiceIQ" },
      { name: "description", content: "Which months of bank statements you have, per account." },
      { property: "og:title", content: "Statements — InvoiceIQ" },
      { property: "og:description", content: "Which months of bank statements you have, per account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StatementsPage,
});

const card = "rounded-2xl border border-border bg-card p-5";

async function loadStatements(businessId: string) {
  const [statements, accounts] = await Promise.all([
    supabase.from("statements").select("id, bank_name, account_last4, period_start, period_end, received_at, status, file_path").eq("business_id", businessId).order("received_at", { ascending: false }),
    supabase.from("bank_accounts").select("id, bank_name, account_last4, nickname").eq("business_id", businessId),
  ]);
  if (statements.error) throw statements.error;
  return { statements: (statements.data ?? []) as StatementRow[], accounts: accounts.error ? [] : ((accounts.data ?? []) as BankAccountRow[]) };
}

function StatementsPage() {
  const w = useWorkspace();
  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <WorkspaceHeader />
      <main className="mx-auto max-w-6xl space-y-5 px-4 pb-16 pt-8 sm:px-5">
        <div>
          <p className="text-sm font-medium text-primary">Statements</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Bank statements by month</h1>
          <p className="mt-2 text-muted-foreground">Forwarded statements appear here. Fill the gaps before you send the tax pack.</p>
        </div>
        {w.isPending ? <div className="h-64 animate-pulse rounded-2xl bg-muted" aria-label="Loading" />
          : w.isError ? <p className="rounded-xl border border-destructive p-5 text-destructive">We couldn't load your account. Please refresh.</p>
          : !w.data ? <div className={card}><p>Set up your account first.</p><Link to="/app" className="mt-4 inline-block rounded-md bg-primary px-4 py-2.5 font-medium text-primary-foreground">Finish setup</Link></div>
          : <Statements workspace={w.data} />}
      </main>
    </div>
  );
}

function Statements({ workspace }: { workspace: Workspace }) {
  const qc = useQueryClient();
  const today = new Date();
  const thisYear = currentTaxYear(today);
  const [ty, setTy] = useState(thisYear);
  const businessId = workspace.business.id;
  const q = useQuery({ queryKey: ["statements", businessId], queryFn: () => loadStatements(businessId) });
  const canUpload = workspace.membership.role !== "tax_filer";
  const grid = q.data ? statementGrid(q.data.statements, q.data.accounts, ty, today) : [];
  const anyLocked = grid.some((r) => r.months.some((m) => m.state === "locked"));

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="block text-sm font-medium">Tax year
          <select className="mt-1 block rounded-md border border-input bg-background px-3 py-2 text-sm" value={ty} onChange={(e) => setTy(Number(e.target.value))}>
            {[thisYear, thisYear - 1, thisYear - 2].map((y) => <option key={y} value={y}>{taxYearLabel(y)}</option>)}
          </select>
        </label>
        {canUpload && <StatementUpload businessId={businessId} onDone={() => qc.invalidateQueries({ queryKey: ["statements", businessId] })} />}
      </div>

      <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
        <Legend state="received" /> <Legend state="locked" /> <Legend state="missing" />
      </div>

      {q.isPending ? <div className="h-48 animate-pulse rounded-2xl bg-muted" aria-label="Loading" />
        : q.isError ? <p className="rounded-xl border border-destructive p-5 text-destructive">We couldn't load your statements. Please refresh.</p>
        : grid.length === 0 ? (
          <div className={card}>
            <p className="font-medium">No bank statements yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Set up forwarding on <Link to="/settings/bank-emails" className="font-medium text-primary underline">Bank emails</Link>, or upload a statement PDF.</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="px-3 py-2 text-left font-medium text-muted-foreground">Account</th>
                  {grid[0]!.months.map((m) => <th key={m.key} className="px-1 py-2 text-center font-medium text-muted-foreground">{m.label}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {grid.map((row) => (
                  <tr key={row.key}>
                    <td className="whitespace-nowrap px-3 py-2 font-medium">{row.label}</td>
                    {row.months.map((m) => <td key={m.key} className="px-1 py-2 text-center"><Cell state={m.state} label={`${row.label} ${m.label}: ${STATE_LABEL[m.state]}`} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

      {anyLocked && (
        <div className="rounded-xl border border-review bg-review-soft p-4 text-sm">
          <p className="font-medium text-review">Some statements are locked with a password</p>
          <p className="mt-1">Open the PDF, Print &gt; Save as PDF, then upload the copy here with "Upload a statement PDF".</p>
        </div>
      )}
    </>
  );
}

const STATE_LABEL: Record<MonthState, string> = { received: "Received", locked: "Locked (password-protected)", missing: "Missing", future: "Not yet" };

function Cell({ state, label }: { state: MonthState; label: string }) {
  const cls = state === "received" ? "bg-accent text-primary" : state === "locked" ? "bg-review-soft text-review" : state === "missing" ? "border border-dashed border-border text-muted-foreground" : "text-muted-foreground/40";
  return (
    <span title={label} aria-label={label} className={`mx-auto flex h-8 w-8 items-center justify-center rounded-md ${cls}`}>
      {state === "received" ? <Check className="h-4 w-4" aria-hidden /> : state === "locked" ? <Lock className="h-4 w-4" aria-hidden /> : <Minus className="h-3 w-3" aria-hidden />}
    </span>
  );
}

function Legend({ state }: { state: MonthState }) {
  return <span className="flex items-center gap-2"><Cell state={state} label={STATE_LABEL[state]} />{STATE_LABEL[state]}</span>;
}

function StatementUpload({ businessId, onDone }: { businessId: string; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{ busy: boolean; text: string | null; ok: boolean }>({ busy: false, text: null, ok: true });

  async function upload(file: File) {
    const invalid = validateStatementFile(file);
    if (invalid) { setStatus({ busy: false, text: invalid, ok: false }); return; }
    setStatus({ busy: true, text: "Uploading…", ok: true });
    const filePath = `${businessId}/${crypto.randomUUID()}.pdf`;
    const { error } = await supabase.storage.from("statements").upload(filePath, file, { contentType: "application/pdf", upsert: false });
    if (error) { setStatus({ busy: false, text: `This file could not be saved: ${error.message}`, ok: false }); return; }
    setStatus({ busy: true, text: "Reading the statement… this can take a minute.", ok: true });
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 120_000);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("signed out");
      const res = await fetch("/api/extract-bill", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ file_path: filePath, kind: "statement" }),
        signal: controller.signal,
      });
      const raw = await res.text();
      let payload: unknown = raw;
      try { payload = JSON.parse(raw); } catch { /* text */ }
      if (!res.ok) { setStatus({ busy: false, text: readErrorFor(res.status, payload).message, ok: false }); return; }
      setStatus({ busy: false, text: "Statement read. Its transactions are in Records and Review.", ok: true });
      onDone();
    } catch {
      setStatus({ busy: false, text: "The file is saved, but we couldn't read it right now. Please try again later.", ok: false });
    } finally {
      window.clearTimeout(timer);
    }
  }

  return (
    <div className="text-right">
      <button onClick={() => input.current?.click()} disabled={status.busy} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
        <FileUp className="h-4 w-4" aria-hidden /> {status.busy ? "Working…" : "Upload a statement PDF"}
      </button>
      <input ref={input} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
      {status.text && <p aria-live="polite" className={`mt-2 max-w-sm text-sm ${status.ok ? "text-muted-foreground" : "text-destructive"}`}>{status.text}</p>}
    </div>
  );
}
