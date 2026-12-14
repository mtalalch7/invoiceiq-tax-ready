import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Check, Copy, ExternalLink, ImageIcon, Lock } from "lucide-react";
import { SettingsLayout } from "@/components/settings-layout";
import { supabase } from "@/lib/supabase";
import type { Workspace } from "@/lib/workspace";
import { forwardingConfirmation, inboxAddress } from "@/lib/bank-emails";
import { isOwner } from "@/lib/settings";
import type { BankAccountRow } from "@/lib/statements";

export const Route = createFileRoute("/_authenticated/settings/bank-emails")({
  head: () => ({
    meta: [
      { title: "Bank emails — InvoiceIQ" },
      { name: "description", content: "Forward your bank alert emails and statements to InvoiceIQ." },
      { property: "og:title", content: "Bank emails — InvoiceIQ" },
      { property: "og:description", content: "Forward your bank alert emails and statements to InvoiceIQ." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: BankEmailsPage,
});

const card = "rounded-2xl border border-border bg-card p-5";
const inputClass = "w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-ring";

async function loadBankEmails(businessId: string, planId: string) {
  const [plan, accounts] = await Promise.all([
    supabase.from("plans").select("bank_emails").eq("id", planId).maybeSingle(),
    supabase.from("bank_accounts").select("id, bank_name, account_last4, nickname").eq("business_id", businessId).order("created_at"),
  ]);
  return { allowed: plan.data?.bank_emails === true, accounts: accounts.error ? [] : ((accounts.data ?? []) as BankAccountRow[]) };
}

function BankEmailsPage() {
  return (
    <SettingsLayout title="Bank emails" intro="Forward your bank's alert emails and monthly statements, and we add them to your records.">
      {(w) => (w.membership.role === "tax_filer" ? <p className={card}>Only the owner or accountant can see this.</p> : <BankEmails workspace={w} />)}
    </SettingsLayout>
  );
}

function BankEmails({ workspace }: { workspace: Workspace }) {
  const { business } = workspace;
  const q = useQuery({ queryKey: ["bank-emails", business.id, business.plan], queryFn: () => loadBankEmails(business.id, business.plan) });
  const [copied, setCopied] = useState(false);
  const address = inboxAddress(business.inbox_token);
  const confirm = forwardingConfirmation(business.forwarding_code);

  if (q.isPending) return <div className="h-48 animate-pulse rounded-2xl bg-muted" aria-label="Loading" />;
  if (q.isError) return <p className="rounded-xl border border-destructive p-5 text-destructive">We couldn't load this page. Please refresh.</p>;
  if (!q.data.allowed) {
    return (
      <div className={`${card} flex flex-wrap items-center justify-between gap-3`}>
        <p className="flex items-center gap-2"><Lock className="h-4 w-4 text-muted-foreground" aria-hidden />Bank emails come with the Student and Business Pro plans.</p>
        {isOwner(workspace.membership.role) && <Link to="/settings/plan" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">See plans</Link>}
      </div>
    );
  }

  async function copy() {
    try { await navigator.clipboard.writeText(address); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { /* user can select the text */ }
  }

  return (
    <div className="space-y-5">
      <section className={card}>
        <h2 className="text-lg font-semibold">Your private InvoiceIQ address</h2>
        <p className="mt-1 text-sm text-muted-foreground">Only use it for your own bank emails. Anything sent here lands in your records.</p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <code className="flex-1 break-all rounded-md bg-muted px-3 py-2.5 text-sm">{address}</code>
          <button onClick={copy} className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90">
            {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />} {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </section>

      <section className={card}>
        <h2 className="text-lg font-semibold">Set it up in Gmail (about 3 minutes)</h2>
        <ol className="mt-4 space-y-5">
          <Step n={1} title="Add the forwarding address">
            In Gmail on a computer, open Settings (gear) → See all settings → Forwarding and POP/IMAP → Add a forwarding address, and paste your address from above.
          </Step>
          <Step n={2} title="Confirm it">
            Gmail sends a confirmation email to InvoiceIQ. Within a minute it shows up below. Click it, then come back to Gmail.
            <div className="mt-3">
              {confirm.kind === "link" ? (
                <a href={confirm.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
                  Confirm forwarding <ExternalLink className="h-4 w-4" aria-hidden />
                </a>
              ) : confirm.kind === "code" ? (
                <p className="text-sm">Your Gmail code: <code className="rounded bg-muted px-2 py-1 font-semibold">{confirm.code}</code></p>
              ) : (
                <p className="text-sm text-muted-foreground">Waiting for Gmail's confirmation… refresh this page in a minute.</p>
              )}
            </div>
          </Step>
          <Step n={3} title="Forward only bank emails">
            In Gmail, search for your bank's emails, click "Show search options" → Create filter → tick "Forward it to" and pick your InvoiceIQ address. Do this for each bank.
          </Step>
        </ol>
        <p className="mt-5 text-sm">Password-protected statement PDFs show as "Locked". See them on the <Link to="/statements" className="font-medium text-primary underline">Statements</Link> page.</p>
      </section>

      <BankAccounts workspace={workspace} accounts={q.data.accounts} />
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="grid gap-3 sm:grid-cols-[1fr_200px]">
      <div className="flex gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">{n}</span>
        <div><p className="font-medium">{title}</p><div className="mt-1 text-sm text-muted-foreground">{children}</div></div>
      </div>
      <div className="flex h-28 items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground" aria-hidden>
        <ImageIcon className="mr-1.5 h-4 w-4" /> Screenshot {n}
      </div>
    </li>
  );
}

function BankAccounts({ workspace, accounts }: { workspace: Workspace; accounts: BankAccountRow[] }) {
  const qc = useQueryClient();
  const businessId = workspace.business.id;
  const [form, setForm] = useState({ bank: "", last4: "", nickname: "" });
  const refresh = () => qc.invalidateQueries({ queryKey: ["bank-emails"] });
  const add = useMutation({
    mutationFn: async () => {
      if (!form.bank.trim()) throw new Error("Enter the bank's name.");
      if (form.last4 && !/^\d{4}$/.test(form.last4)) throw new Error("Last 4 digits must be 4 numbers.");
      const { error } = await supabase.from("bank_accounts").insert({
        business_id: businessId, bank_name: form.bank.trim(), account_last4: form.last4 || null, nickname: form.nickname.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { setForm({ bank: "", last4: "", nickname: "" }); toast.success("Bank account added"); return refresh(); },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("bank_accounts").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Bank account removed"); return refresh(); },
  });
  return (
    <section className={card}>
      <h2 className="text-lg font-semibold">Your bank accounts</h2>
      <p className="mt-1 text-sm text-muted-foreground">Add them so the Statements page can show which months are missing.</p>
      {accounts.length > 0 && (
        <ul className="mt-3 divide-y divide-border">
          {accounts.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span>{a.nickname ? `${a.nickname} · ` : ""}{a.bank_name}{a.account_last4 ? ` ••${a.account_last4}` : ""}</span>
              <button onClick={() => remove.mutate(a.id)} disabled={remove.isPending} className="text-sm text-destructive hover:underline">Remove</button>
            </li>
          ))}
        </ul>
      )}
      <form className="mt-3 grid gap-2 sm:grid-cols-[1fr_120px_1fr_auto]" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
        <input className={inputClass} placeholder="Bank (e.g. Meezan Bank)" value={form.bank} maxLength={80} onChange={(e) => setForm({ ...form, bank: e.target.value })} aria-label="Bank name" />
        <input className={inputClass} placeholder="Last 4" inputMode="numeric" value={form.last4} maxLength={4} onChange={(e) => setForm({ ...form, last4: e.target.value.replace(/\D/g, "") })} aria-label="Last 4 digits" />
        <input className={inputClass} placeholder="Nickname (optional)" value={form.nickname} maxLength={60} onChange={(e) => setForm({ ...form, nickname: e.target.value })} aria-label="Nickname" />
        <button disabled={add.isPending} className="rounded-md border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted disabled:opacity-60">{add.isPending ? "Adding…" : "Add"}</button>
      </form>
      {(add.isError || remove.isError) && <p className="mt-2 text-sm text-destructive">{((add.error ?? remove.error) as Error).message}</p>}
    </section>
  );
}
