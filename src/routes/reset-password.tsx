import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { PasswordInput } from "@/components/password-input";
import { passwordOk } from "@/lib/password";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Set a new password — InvoiceIQ" },
      { name: "description", content: "Choose a new password for your InvoiceIQ account." },
      { property: "og:title", content: "Set a new password — InvoiceIQ" },
      { property: "og:description", content: "Choose a new password for your InvoiceIQ account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

/** Opened from the reset email: Supabase signs the user in from the link, then they choose a new password. */
function ResetPasswordPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState<"checking" | "yes" | "no">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN" || event === "INITIAL_SESSION")) setReady("yes");
    });
    // The link's token is read on load; if there is still no session after a moment, the link is bad or expired.
    const t = setTimeout(async () => {
      const { data: s } = await supabase.auth.getSession();
      setReady(s.session ? "yes" : "no");
    }, 1500);
    return () => { data.subscription.unsubscribe(); clearTimeout(t); };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!passwordOk(password)) { setError("Your new password needs at least 8 characters."); return; }
    if (password !== confirm) { setError("The two passwords don't match."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) { setError(error.message); return; }
    navigate({ to: "/app", replace: true });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/50 px-5 font-sans">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-7">
        <Link to="/" className="text-lg font-bold">Invoice<span className="text-primary">IQ</span></Link>
        <h1 className="mt-5 text-2xl font-bold">Set a new password</h1>
        {ready === "checking" ? (
          <p className="mt-4 text-sm text-muted-foreground">Checking your link…</p>
        ) : ready === "no" ? (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-muted-foreground">This reset link has expired or was already used. Please ask for a new one.</p>
            <Link to="/auth" search={{ mode: "forgot" }} className="block w-full rounded-md bg-primary py-2.5 text-center font-medium text-primary-foreground hover:bg-primary/90">
              Send a new link
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <PasswordInput id="new-password" label="New password" value={password} onChange={setPassword} autoComplete="new-password" showRules />
            <PasswordInput id="confirm-password" label="Type it again" value={confirm} onChange={setConfirm} autoComplete="new-password" />
            {error && <p className="text-sm text-destructive">{error}</p>}
            <button disabled={busy} className="w-full rounded-md bg-primary py-2.5 font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
              {busy ? "Please wait…" : "Save new password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
