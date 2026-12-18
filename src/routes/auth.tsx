import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { EmailInput } from "@/components/email-input";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { PasswordInput } from "@/components/password-input";
import { loadEnabledProviders } from "@/lib/verify";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/password";
import { normalizeReferralCode, rememberPendingReferral } from "@/lib/referral";

export const Route = createFileRoute("/auth")({
  validateSearch: z.object({ mode: z.string().optional(), ref: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Sign in — InvoiceIQ" },
      { name: "description", content: "Sign in or create your InvoiceIQ account." },
      { property: "og:title", content: "Sign in — InvoiceIQ" },
      { property: "og:description", content: "Sign in or create your InvoiceIQ account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot";

const emailSchema = z.string().trim().email("Enter a valid email").max(255);
const schema = z.object({
  email: emailSchema,
  password: z.string().min(PASSWORD_MIN, `Password must be at least ${PASSWORD_MIN} characters`).max(PASSWORD_MAX),
});

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>(search.mode === "signup" || search.mode === "forgot" ? search.mode : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refCode, setRefCode] = useState(search.ref ?? "");

  const providers = useQuery({ queryKey: ["auth-providers"], queryFn: loadEnabledProviders, staleTime: 10 * 60_000 });

  /** Checks the optional accountant's code. Returns false (and shows why) if one was typed but looks wrong. */
  function keepReferral(): boolean {
    if (mode !== "signup" || !refCode.trim()) return true;
    const code = normalizeReferralCode(refCode);
    if (!code) { setError("That accountant's code doesn't look right. It starts with IQ and has 8 letters and numbers. You can also leave it empty."); return false; }
    rememberPendingReferral(code);
    return true;
  }

  async function social(provider: "google" | "apple") {
    setError(null);
    if (!keepReferral()) return;
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: `${window.location.origin}/app` } });
    if (error) setError(error.message);
  }

  function switchTo(next: Mode) {
    setMode(next); setError(null); setNotice(null); setPassword("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setNotice(null);
    if (mode === "forgot") {
      const parsed = emailSchema.safeParse(email);
      if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Enter a valid email"); return; }
      setBusy(true);
      const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, { redirectTo: `${window.location.origin}/reset-password` });
      setBusy(false);
      if (error) { setError(/rate limit/i.test(error.message) ? "Too many reset emails were sent just now. Please try again in an hour." : error.message); return; }
      setNotice("If that email has an account, we've sent a link to set a new password. Check your inbox (and spam).");
      return;
    }
    const parsed = schema.safeParse({ email, password });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Check your details"); return; }
    if (!keepReferral()) return;
    setBusy(true);
    if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({ ...parsed.data, options: { emailRedirectTo: `${window.location.origin}/app` } });
      setBusy(false);
      if (error) { setError(error.message); return; }
      if (!data.session) { setNotice("Check your email and click the link to confirm your account."); return; }
    } else {
      const { error } = await supabase.auth.signInWithPassword(parsed.data);
      setBusy(false);
      if (error) { setError(error.message); return; }
    }
    navigate({ to: "/app" });
  }

  const input = "w-full rounded-md border border-input bg-background px-3 py-2.5 outline-hidden focus:ring-2 focus:ring-ring";
  const title = mode === "signup" ? "Create your account" : mode === "forgot" ? "Reset your password" : "Sign in";
  const action = mode === "signup" ? "Sign up" : mode === "forgot" ? "Send reset link" : "Sign in";
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/50 px-5 font-sans">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-7">
        <Link to="/" className="text-lg font-bold">Invoice<span className="text-primary">IQ</span></Link>
        <h1 className="mt-5 text-2xl font-bold">{title}</h1>
        {mode === "forgot" && <p className="mt-1 text-sm text-muted-foreground">Enter your email and we'll send you a link to choose a new password.</p>}
        {mode !== "forgot" && (providers.data?.google || providers.data?.apple) && (
          <div className="mt-6 space-y-2">
            {providers.data?.google && (
              <button type="button" onClick={() => void social("google")} className="flex w-full items-center justify-center gap-2 rounded-md border border-border bg-background py-2.5 font-medium hover:bg-muted">
                <GoogleMark /> Continue with Google
              </button>
            )}
            {providers.data?.apple && (
              <button type="button" onClick={() => void social("apple")} className="flex w-full items-center justify-center gap-2 rounded-md bg-foreground py-2.5 font-medium text-background hover:opacity-90">
                Continue with Apple
              </button>
            )}
            <div className="flex items-center gap-3 pt-2 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or with email<span className="h-px flex-1 bg-border" /></div>
          </div>
        )}
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-sm font-medium">Email
            <EmailInput autoComplete="email" className={`mt-1 ${input}`} value={email} onValueChange={setEmail} />
          </label>
          {mode !== "forgot" && (
            <div>
              <PasswordInput
                key={mode} id="password" label="Password" value={password} onChange={setPassword}
                autoComplete={mode === "signup" ? "new-password" : "current-password"} showRules={mode === "signup"}
              />
              {mode === "signin" && (
                <button type="button" onClick={() => switchTo("forgot")} className="mt-2 text-sm font-medium text-primary hover:underline">
                  Forgot password?
                </button>
              )}
            </div>
          )}
          {mode === "signup" && (
            <label className="block text-sm font-medium">Your accountant's code <span className="font-normal text-muted-foreground">(optional)</span>
              <input value={refCode} onChange={(e) => setRefCode(e.target.value)} maxLength={12} autoComplete="off" spellCheck={false} placeholder="e.g. IQ3F9A1C"
                className={`mt-1 uppercase placeholder:normal-case ${input}`} aria-describedby="ref-help" />
              <span id="ref-help" className="mt-1 block text-xs font-normal text-muted-foreground">If your accountant or tax filer gave you a code, enter it so they can help you, and you get 10% off once payments start.</span>
            </label>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
          {notice && <p className="rounded-md bg-accent p-3 text-sm text-accent-foreground">{notice}</p>}
          <button disabled={busy} className="w-full rounded-md bg-primary py-2.5 font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
            {busy ? "Please wait…" : action}
          </button>
        </form>
        <p className="mt-5 text-center text-sm text-muted-foreground">
          {mode === "forgot" ? "Remembered it? " : mode === "signup" ? "Already have an account? " : "New to InvoiceIQ? "}
          <button type="button" className="font-medium text-primary" onClick={() => switchTo(mode === "signin" ? "signup" : "signin")}>
            {mode === "signin" ? "Sign up" : "Sign in"}
          </button>
        </p>
      </div>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
