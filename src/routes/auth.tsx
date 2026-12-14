import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowBigUp, Eye, EyeOff } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/lib/supabase";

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

const schema = z.object({
  email: z.string().trim().email("Enter a valid email").max(255),
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
});

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState(search.mode === "signup" ? "signup" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const checkCaps = (e: React.KeyboardEvent<HTMLInputElement>) => setCapsLock(e.getModifierState("CapsLock"));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setNotice(null);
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
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/50 px-5 font-sans">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-7">
        <Link to="/" className="text-lg font-bold">Invoice<span className="text-primary">IQ</span></Link>
        <h1 className="mt-5 text-2xl font-bold">{mode === "signup" ? "Create your account" : "Sign in"}</h1>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-sm font-medium">Email
            <input type="email" autoComplete="email" className={`mt-1 ${input}`} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <div>
            <label htmlFor="password" className="block text-sm font-medium">Password</label>
            <div className="relative mt-1">
              <input id="password" type={showPassword ? "text" : "password"} autoComplete={mode === "signup" ? "new-password" : "current-password"} className={`${input} pr-11`} value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={checkCaps} onKeyUp={checkCaps} onBlur={() => setCapsLock(false)} aria-describedby={capsLock ? "caps-lock-warning" : undefined} />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
              </button>
            </div>
            {capsLock && (
              <p id="caps-lock-warning" role="status" className="mt-1.5 flex items-center gap-1.5 text-sm text-review">
                <ArrowBigUp className="h-4 w-4" aria-hidden /> Caps Lock is on
              </p>
            )}
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {notice && <p className="rounded-md bg-accent p-3 text-sm text-accent-foreground">{notice}</p>}
          <button disabled={busy} className="w-full rounded-md bg-primary py-2.5 font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
            {busy ? "Please wait…" : mode === "signup" ? "Sign up" : "Sign in"}
          </button>
        </form>
        <p className="mt-5 text-center text-sm text-muted-foreground">
          {mode === "signup" ? "Already have an account? " : "New to InvoiceIQ? "}
          <button type="button" className="font-medium text-primary" onClick={() => { setMode(mode === "signup" ? "signin" : "signup"); setError(null); setNotice(null); setShowPassword(false); }}>
            {mode === "signup" ? "Sign in" : "Sign up"}
          </button>
        </p>
      </div>
    </div>
  );
}
