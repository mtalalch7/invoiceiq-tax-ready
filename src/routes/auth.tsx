import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { PasswordInput } from "@/components/password-input";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/password";

export const Route = createFileRoute("/auth")({
  validateSearch: z.object({ mode: z.string().optional() }),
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
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-sm font-medium">Email
            <input type="email" autoComplete="email" className={`mt-1 ${input}`} value={email} onChange={(e) => setEmail(e.target.value)} />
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
