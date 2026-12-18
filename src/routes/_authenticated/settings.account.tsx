import { ThemeChoice } from "@/components/theme-toggle";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { BadgeCheck, Copy, MailWarning, Users } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Workspace } from "@/lib/workspace";
import {
  applyReferralCode, loadMyReferredBy, loadReferredClients, normalizeReferralCode, referralCodeFor, referralErrorText, referralLink, REFERRAL_DISCOUNT,
} from "@/lib/referral";
import { toast } from "sonner";
import { SettingsLayout } from "@/components/settings-layout";
import { supabase } from "@/lib/supabase";
import { isVerified, useAuthUser } from "@/lib/verify";

export const Route = createFileRoute("/_authenticated/settings/account")({
  head: () => ({
    meta: [
      { title: "Account — InvoiceIQ" },
      { name: "description", content: "Your InvoiceIQ login and email verification." },
      { property: "og:title", content: "Account — InvoiceIQ" },
      { property: "og:description", content: "Your InvoiceIQ login and email verification." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AccountPage,
});

function AccountPage() {
  return (
    <SettingsLayout title="Account">
      {(w) => (<><AccountDetails /><Referral workspace={w} /></>)}
    </SettingsLayout>
  );
}

function AccountDetails() {
  const user = useAuthUser();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (user.isPending) return <div className="h-32 animate-pulse rounded-2xl bg-muted" aria-label="Loading" />;
  const u = user.data;
  if (!u) return null;
  const verified = isVerified(u);
  const providers = ((u.app_metadata?.["providers"] as string[] | undefined) ?? []).filter((p) => p !== "email");

  async function sendLink() {
    if (!u?.email) return;
    setBusy(true); setError(null);
    const { error: e } = await supabase.auth.signInWithOtp({
      email: u.email,
      options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/verify-email` },
    });
    setBusy(false);
    if (e) { setError(/rate limit|security purposes/i.test(e.message) ? "Too many emails were sent just now. Please try again in a little while." : e.message); return; }
    setSent(true);
    toast.success(`Verification link sent to ${u.email}`);
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-semibold">Your login</h2>
        <p className="mt-2 text-sm"><span className="text-muted-foreground">Email:</span> <span className="font-medium">{u.email}</span></p>
        {providers.length > 0 && (
          <p className="mt-1 text-sm"><span className="text-muted-foreground">Also signs in with:</span> <span className="font-medium capitalize">{providers.join(", ")}</span></p>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <ThemeChoice />
      </section>

      {verified ? (
        <section className="flex items-start gap-3 rounded-2xl border border-border bg-card p-5">
          <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
          <div>
            <h2 className="font-semibold">Email verified</h2>
            <p className="mt-1 text-sm text-muted-foreground">Your email is confirmed, so password resets and notices will reach you.</p>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-review bg-review-soft p-5">
          <div className="flex items-start gap-3">
            <MailWarning className="mt-0.5 h-5 w-5 shrink-0 text-review" aria-hidden />
            <div>
              <h2 className="font-semibold text-review">Verify your email</h2>
              <p className="mt-1 text-sm">
                You can keep using InvoiceIQ, but please confirm {u.email} is yours. We'll email you a link; open it on this device and you're done.
              </p>
            </div>
          </div>
          {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
          {sent && <p className="mt-3 rounded-md bg-background p-3 text-sm">Link sent. Check your inbox (and spam) and click it. The email may say "Log in" — that's the right one.</p>}
          <button onClick={() => void sendLink()} disabled={busy} className="mt-4 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
            {busy ? "Sending…" : sent ? "Send it again" : "Send verification link"}
          </button>
        </section>
      )}
    </div>
  );
}

/** Accountant referral: your own code to share, who joined with it, and (owners) your accountant's code. */
function Referral({ workspace }: { workspace: Workspace }) {
  const qc = useQueryClient();
  const user = useAuthUser();
  const clients = useQuery({ queryKey: ["referred-clients"], queryFn: loadReferredClients });
  const referredBy = useQuery({ queryKey: ["referred-by", workspace.business.id], queryFn: () => loadMyReferredBy(workspace.business.id) });
  const [input, setInput] = useState("");
  const save = useMutation({
    mutationFn: async () => {
      const code = normalizeReferralCode(input);
      if (!code) throw new Error("invalid code");
      await applyReferralCode(workspace.business.id, code);
    },
    onSuccess: () => { setInput(""); toast.success("Accountant's code saved"); return qc.invalidateQueries({ queryKey: ["referred-by"] }); },
  });
  const uid = user.data?.id;
  if (!uid) return null;
  const code = referralCodeFor(uid);
  const link = typeof window === "undefined" ? "" : referralLink(window.location.origin, code);
  const owner = workspace.membership.role === "owner";

  return (
    <section className="mt-5 rounded-2xl border border-border bg-card p-5" aria-labelledby="referral-title">
      <div className="flex items-center gap-2"><Users className="h-5 w-5 text-primary" aria-hidden /><h2 id="referral-title" className="font-semibold">Accountant referral</h2></div>
      <p className="mt-1 text-sm text-muted-foreground">
        Are you an accountant or tax filer? Give clients your code. They get {REFERRAL_DISCOUNT} once payments start, and you can see here who joined with it.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="rounded-md border border-border bg-muted px-3 py-1.5 font-mono text-base font-semibold tracking-wider">{code}</span>
        <button type="button" className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted"
          onClick={() => { void navigator.clipboard?.writeText(link).then(() => toast.success("Sign-up link copied")); }}>
          <Copy className="h-4 w-4" aria-hidden /> Copy sign-up link
        </button>
      </div>
      <h3 className="mt-4 text-sm font-semibold">Clients who joined with your code</h3>
      {clients.isPending ? (
        <div className="mt-2 h-10 animate-pulse rounded-md bg-muted" aria-label="Loading" />
      ) : clients.data === null ? (
        <p className="mt-1 text-sm text-muted-foreground">This list switches on once your team runs referral_codes.sql in Supabase.</p>
      ) : clients.isError ? (
        <p className="mt-1 text-sm text-destructive">We couldn't load your clients. Please refresh.</p>
      ) : clients.data.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">No one yet. Share your code or the sign-up link with a client.</p>
      ) : (
        <ul className="mt-2 divide-y divide-border text-sm">
          {clients.data.map((c, i) => (
            <li key={`${c.business_name}-${i}`} className="flex justify-between gap-3 py-2">
              <span className="font-medium">{c.business_name}</span>
              <span className="text-muted-foreground">{c.account_type === "personal" ? "Student / freelancer" : "Business"} · {c.plan}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-muted-foreground">To open a client's records, ask them to invite you from Settings › Team as their accountant or tax filer.</p>

      {owner && referredBy.data !== undefined && (
        <div className="mt-5 border-t border-border pt-4">
          <h3 className="text-sm font-semibold">Your accountant's code</h3>
          {referredBy.data ? (
            <p className="mt-1 text-sm">Added: <span className="font-mono font-semibold">{referredBy.data}</span></p>
          ) : (
            <form className="mt-2 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
              <label className="sr-only" htmlFor="acct-code">Your accountant's code</label>
              <input id="acct-code" value={input} onChange={(e) => setInput(e.target.value)} maxLength={12} placeholder="e.g. IQ3F9A1C" autoComplete="off"
                className="w-40 rounded-md border border-input bg-background px-3 py-2 text-sm uppercase placeholder:normal-case focus:ring-2 focus:ring-ring" />
              <button disabled={save.isPending || !input.trim()} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60">
                {save.isPending ? "Saving…" : "Add code"}
              </button>
            </form>
          )}
          {save.isError && <p className="mt-2 text-sm text-destructive" role="alert">{referralErrorText(save.error as { message?: string })}</p>}
        </div>
      )}
    </section>
  );
}
