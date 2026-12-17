import { ThemeChoice } from "@/components/theme-toggle";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { BadgeCheck, MailWarning } from "lucide-react";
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
      {() => <AccountDetails />}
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
