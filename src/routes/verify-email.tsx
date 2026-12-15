import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BadgeCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { openedFromEmailLink } from "@/lib/verify";

export const Route = createFileRoute("/verify-email")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Verify your email — InvoiceIQ" },
      { name: "description", content: "Confirm your InvoiceIQ email address." },
      { property: "og:title", content: "Verify your email — InvoiceIQ" },
      { property: "og:description", content: "Confirm your InvoiceIQ email address." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: VerifyEmailPage,
});

/** Landing page for the verification link: marks the account verified only if this session came from that email link. */
function VerifyEmailPage() {
  const qc = useQueryClient();
  const [state, setState] = useState<"checking" | "done" | "bad">("checking");

  useEffect(() => {
    let finished = false;
    async function check() {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token || finished) return false;
      if (!openedFromEmailLink(token)) return false;
      finished = true;
      const { error } = await supabase.auth.updateUser({ data: { email_verified_by_link: true, email_verified_at: new Date().toISOString() } });
      if (error) { setState("bad"); return true; }
      await qc.invalidateQueries({ queryKey: ["auth-user"] });
      setState("done");
      return true;
    }
    const { data: sub } = supabase.auth.onAuthStateChange(() => { void check(); });
    const t = setTimeout(async () => { if (!(await check()) && !finished) setState("bad"); }, 2000);
    return () => { sub.subscription.unsubscribe(); clearTimeout(t); };
  }, [qc]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/50 px-5 font-sans">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-7 text-center">
        <Link to="/" className="text-lg font-bold">Invoice<span className="text-primary">IQ</span></Link>
        {state === "checking" ? (
          <p className="mt-6 text-sm text-muted-foreground">Checking your link…</p>
        ) : state === "done" ? (
          <>
            <BadgeCheck className="mx-auto mt-6 h-10 w-10 text-primary" aria-hidden />
            <h1 className="mt-3 text-2xl font-bold">Email verified</h1>
            <p className="mt-2 text-sm text-muted-foreground">Thanks! Your account is confirmed.</p>
            <Link to="/app" className="mt-6 block w-full rounded-md bg-primary py-2.5 font-medium text-primary-foreground hover:bg-primary/90">Go to my dashboard</Link>
          </>
        ) : (
          <>
            <h1 className="mt-6 text-2xl font-bold">This link didn't work</h1>
            <p className="mt-2 text-sm text-muted-foreground">It may have expired or already been used. Send a new one from Settings › Account.</p>
            <Link to="/settings/account" className="mt-6 block w-full rounded-md bg-primary py-2.5 font-medium text-primary-foreground hover:bg-primary/90">Go to Settings › Account</Link>
          </>
        )}
      </div>
    </div>
  );
}
