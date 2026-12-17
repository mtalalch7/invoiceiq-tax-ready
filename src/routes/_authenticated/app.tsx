import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { BUSINESS_TYPES, INCOME_SOURCES, validateStudent } from "@/lib/onboarding";
import { loadMembership, useWorkspace } from "@/lib/workspace";
import { HomeDashboard } from "@/components/home-dashboard";
import { markTourOffer } from "@/lib/tour";
import { WorkspaceHeader } from "@/components/workspace-header";

export const Route = createFileRoute("/_authenticated/app")({
  head: () => ({
    meta: [
      { title: "Your records — InvoiceIQ" },
      { name: "description", content: "Your InvoiceIQ workspace." },
      { property: "og:title", content: "InvoiceIQ" },
      { property: "og:description", content: "Your InvoiceIQ workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AppHome,
});

function AppHome() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["membership"], queryFn: loadMembership });

  return (
    <div className="min-h-screen bg-background font-sans">
      <WorkspaceHeader />
      <main className={`mx-auto px-5 pb-16 pt-6 ${q.data ? "max-w-5xl" : "max-w-xl"}`}>
        {q.isPending ? <p className="text-muted-foreground">Loading…</p>
          : q.isError ? <p className="text-destructive">We couldn't load your account. Please refresh.</p>
          : q.data ? <Home />
          : <Onboarding onDone={() => { void qc.invalidateQueries({ queryKey: ["membership"] }); void qc.invalidateQueries({ queryKey: ["workspace"] }); }} />}
      </main>
    </div>
  );
}

function Home() {
  const w = useWorkspace();
  if (w.isPending) return <div className="h-64 animate-pulse rounded-2xl bg-muted" aria-label="Loading" />;
  if (w.isError || !w.data) return <UploadFirst />;
  return <HomeDashboard workspace={w.data} />;
}

function UploadFirst() {
  return (
    <div className="rounded-2xl border border-border p-8 text-center">
      <h1 className="text-2xl font-bold">Upload your first bill or statement</h1>
      <p className="mt-2 text-muted-foreground">A photo of a bill, a receipt, or a bank statement PDF.</p>
      <Link to="/upload" className="mt-6 inline-block rounded-md bg-primary px-5 py-3 font-medium text-primary-foreground hover:bg-primary/90">
        Upload a bill or receipt
      </Link>
      <p className="mt-4 text-sm text-muted-foreground">Bank statement uploads are coming next.</p>
    </div>
  );
}

const input = "mt-1 w-full rounded-md border border-input bg-background px-3 py-2.5 outline-hidden focus:ring-2 focus:ring-ring";

function Onboarding({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [kind, setKind] = useState<"business" | "student" | null>(null);
  const [bizName, setBizName] = useState("");
  const [bizType, setBizType] = useState<string>(BUSINESS_TYPES[0]);
  const [firstName, setFirstName] = useState("");
  const [allowanceDay, setAllowanceDay] = useState("");
  const [budget, setBudget] = useState("");
  const [sources, setSources] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function finish(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (kind === "business") {
      if (!bizName.trim() || bizName.length > 120) { setError("Enter your business name."); return; }
    } else {
      const v = validateStudent({ firstName, allowanceDay, budget, sources });
      if (v) { setError(v); return; }
    }
    setBusy(true);
    const { data: id, error: e1 } = await supabase.rpc("create_business", kind === "business"
      ? { p_name: bizName.trim(), p_account_type: "business", p_business_type: bizType }
      : { p_name: firstName.trim(), p_account_type: "personal", p_business_type: null });
    if (e1 || !id) { setBusy(false); setError(e1?.message ?? "Could not create your account."); return; }
    if (kind === "student") {
      const { error: e2 } = await supabase.from("businesses")
        .update({ allowance_day: Number(allowanceDay), monthly_budget: Number(budget), income_sources: sources })
        .eq("id", id as string);
      if (e2) { setBusy(false); setError(e2.message); return; }
    }
    setBusy(false);
    markTourOffer();
    onDone();
  }

  if (step === 1) {
    return (
      <div>
        <p className="text-sm font-medium text-primary">Step 1 of 2</p>
        <h1 className="mt-1 text-2xl font-bold">Who is this for?</h1>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {([["business", "Business", "Shop, clinic, school, NGO and more"], ["student", "Student / freelancer", "Track what you earn and spend"]] as const).map(([k, t, d]) => (
            <button key={k} onClick={() => { setKind(k); setStep(2); }} className="rounded-xl border border-border p-5 text-left hover:border-primary hover:bg-accent">
              <span className="block font-semibold">{t}</span>
              <span className="mt-1 block text-sm text-muted-foreground">{d}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={finish}>
      <p className="text-sm font-medium text-primary">Step 2 of 2</p>
      <h1 className="mt-1 text-2xl font-bold">{kind === "business" ? "About your business" : "About you"}</h1>
      <div className="mt-6 space-y-4">
        {kind === "business" ? (
          <>
            <label className="block text-sm font-medium">Business name
              <input className={input} value={bizName} maxLength={120} onChange={(e) => setBizName(e.target.value)} />
            </label>
            <label className="block text-sm font-medium">Business type
              <select className={input} value={bizType} onChange={(e) => setBizType(e.target.value)}>
                {BUSINESS_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
          </>
        ) : (
          <>
            <label className="block text-sm font-medium">First name
              <input className={input} value={firstName} maxLength={60} onChange={(e) => setFirstName(e.target.value)} />
            </label>
            <label className="block text-sm font-medium">Allowance day (1–31)
              <input type="number" min={1} max={31} inputMode="numeric" className={input} value={allowanceDay} onChange={(e) => setAllowanceDay(e.target.value)} />
            </label>
            <label className="block text-sm font-medium">Monthly budget (Rs)
              <input type="number" min={0} inputMode="numeric" className={input} value={budget} onChange={(e) => setBudget(e.target.value)} />
            </label>
            <fieldset>
              <legend className="text-sm font-medium">Income sources</legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {INCOME_SOURCES.map((s) => (
                  <label key={s} className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm">
                    <input type="checkbox" className="accent-primary" checked={sources.includes(s)}
                      onChange={(e) => setSources(e.target.checked ? [...sources, s] : sources.filter((x) => x !== s))} />
                    {s}
                  </label>
                ))}
              </div>
            </fieldset>
          </>
        )}
      </div>
      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
      <div className="mt-6 flex gap-3">
        <button type="button" onClick={() => setStep(1)} className="rounded-md border border-border px-4 py-2.5 hover:bg-muted">Back</button>
        <button disabled={busy} className="flex-1 rounded-md bg-primary py-2.5 font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
          {busy ? "Setting up…" : "Finish"}
        </button>
      </div>
    </form>
  );
}
