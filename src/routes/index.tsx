import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { QUIZ, quizResult, quizVerdict, type QuizAnswers } from "@/lib/readiness-quiz";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "InvoiceIQ — Bills and bank emails into clean records" },
      { name: "description", content: "Bills, receipts and bank emails into clean records. Tax pack ready for your filer." },
      { property: "og:title", content: "InvoiceIQ" },
      { property: "og:description", content: "Bills, receipts and bank emails into clean records. Tax pack ready for your filer." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const STUDENT_PRICE = "Rs 500";
const SEASON_PASS = { price: "Rs 1,500", from: "June", to: "September" };

const plans = [
  { name: "Free", price: "Rs 0", reads: "15 documents a month", features: ["Bills and receipts", "-No bank emails"], highlight: false },
  { name: "Student", price: STUDENT_PRICE, reads: "150 reads a month", features: ["Bank emails", "Budget", "Goals", "Tax pack"], highlight: false },
  { name: "Business Pro", price: "Rs 1,500", reads: "300 reads a month", features: ["Team roles", "Reminders", "Tax pack", "Export"], highlight: true },
];

const steps = [
  { n: "1", t: "Send it in", d: "Snap a bill or receipt, or forward your bank emails to your InvoiceIQ address." },
  { n: "2", t: "We read it", d: "Vendor, date, amount, tax and category are pulled out. Anything unclear is marked for review." },
  { n: "3", t: "Hand it over", d: "Your records stay clean all year, and your tax pack is ready to send to your filer." },
];

function Index() {
  return (
    <div className="min-h-screen font-sans text-foreground">
      <header className="glass-header sticky top-0 z-40 border-b border-border/60"><div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <span className="text-lg font-bold tracking-tight">Invoice<span className="text-gradient">IQ</span></span>
        <nav className="flex items-center gap-3 text-sm sm:gap-5">
          <a href="#tax-check" className="hidden text-muted-foreground hover:text-foreground sm:inline">Free tax check</a>
          <a href="#pricing" className="hidden text-muted-foreground hover:text-foreground sm:inline">Pricing</a>
          <Link to="/auth" search={{ mode: "signin" }} className="rounded-md border border-border px-4 py-2 font-medium hover:bg-muted">Sign in</Link>
          <Link to="/auth" search={{ mode: "signup" }} className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground hover:bg-primary/90">Start free</Link>
        </nav>
      </div></header>

      <section className="relative mx-auto grid max-w-6xl gap-12 px-5 pb-20 pt-10 md:grid-cols-2 md:items-center md:pt-16">
        <div aria-hidden className="pointer-events-none absolute -left-24 top-0 -z-10 h-72 w-72 rounded-full bg-emerald-400/25 blur-3xl float-a" />
        <div aria-hidden className="pointer-events-none absolute -right-10 top-24 -z-10 h-80 w-80 rounded-full bg-violet-500/20 blur-3xl float-b" />
        <div className="rise-in">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-card px-3 py-1 text-xs font-semibold text-primary">✨ AI bookkeeping for Pakistani small businesses</p>
          <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            Bills, receipts and bank emails into <span className="text-gradient">clean records</span>. Tax pack ready for your filer.
          </h1>
          <p className="mt-5 max-w-lg text-lg text-muted-foreground">
            For small businesses, and for students and freelancers who earn. Stop sorting paper and inboxes at tax time.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/auth" search={{ mode: "signup" }} className="rounded-md bg-primary px-5 py-3 font-medium text-primary-foreground hover:bg-primary/90">Start free</Link>
            <a href="#tax-check" className="rounded-md border border-border px-5 py-3 font-medium hover:bg-muted">Free tax readiness check</a>
          </div>
          <p className="mt-5 flex items-center gap-2 text-sm font-medium text-foreground">
            <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden />
            Your files are private. We never ask for bank passwords.
          </p>
        </div>
        <SampleBill />
      </section>

      <section className="border-y border-border bg-muted/40">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="text-2xl font-bold sm:text-3xl">Who it is for</h2>
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            <div className="rounded-xl border border-border bg-card p-6">
              <h3 className="text-lg font-semibold">Small businesses</h3>
              <p className="mt-2 text-muted-foreground">Supplier bills, bank statements and expenses in one place. Give your accountant and tax filer their own access.</p>
            </div>
            <div className="rounded-xl border border-border bg-card p-6">
              <h3 className="text-lg font-semibold">Students and freelancers</h3>
              <p className="mt-2 text-muted-foreground">Track what you earn and spend, set a budget, save toward goals, and keep tax deducted on record.</p>
            </div>
          </div>
        </div>
      </section>

      <section id="how" className="mx-auto max-w-6xl px-5 py-16">
        <h2 className="text-2xl font-bold sm:text-3xl">How it works</h2>
        <ol className="mt-8 grid gap-5 md:grid-cols-3">
          {steps.map((s) => (
            <li key={s.n} className="rounded-xl border border-border p-6">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent font-semibold text-accent-foreground">{s.n}</span>
              <h3 className="mt-4 text-lg font-semibold">{s.t}</h3>
              <p className="mt-2 text-muted-foreground">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <TaxCheck />

      <section id="pricing" className="border-t border-border bg-muted/50">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="text-2xl font-bold sm:text-3xl">Pricing</h2>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {plans.map((p) => (
              <div key={p.name} className={`flex flex-col rounded-xl border bg-card p-6 ${p.highlight ? "border-primary ring-1 ring-primary" : "border-border"}`}>
                <h3 className="text-lg font-semibold">{p.name}</h3>
                <p className="mt-3"><span className="text-3xl font-bold">{p.price}</span><span className="text-muted-foreground"> / month</span></p>
                <p className="mt-1 text-sm font-medium text-primary">{p.reads}</p>
                <ul className="mt-5 flex-1 space-y-2 text-sm">
                  {p.features.map((f) => (
                    f.startsWith("-") ? (
                      <li key={f} className="flex gap-2 text-muted-foreground"><span aria-label="Not included">✕</span>{f.slice(1)}</li>
                    ) : (
                      <li key={f} className="flex gap-2"><span className="text-primary" aria-label="Included">✓</span>{f}</li>
                    )
                  ))}
                </ul>
                <Link to="/auth" search={{ mode: "signup" }} className={`mt-6 rounded-md px-4 py-2.5 text-center font-medium ${p.highlight ? "bg-primary text-primary-foreground hover:bg-primary/90" : "border border-border hover:bg-muted"}`}>
                  Choose {p.name}
                </Link>
              </div>
            ))}
          </div>
          <div className="mt-5 flex flex-col gap-4 rounded-xl border border-dashed border-primary bg-card p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-primary">For students and freelancers</p>
              <h3 className="mt-1 text-lg font-semibold">Tax season pass: {SEASON_PASS.price} once</h3>
              <p className="mt-1 text-sm text-muted-foreground">Only need it at tax time? Get everything in the Student plan from {SEASON_PASS.from} to {SEASON_PASS.to}, paid once instead of every month.</p>
            </div>
            <Link to="/auth" search={{ mode: "signup" }} className="shrink-0 rounded-md border border-primary px-4 py-2.5 text-center font-medium text-primary hover:bg-accent">Get the pass</Link>
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-5 py-8 text-sm text-muted-foreground">
        <span>© InvoiceIQ</span>
        <Link to="/privacy" className="hover:text-foreground hover:underline">Privacy policy</Link>
        <Link to="/terms" className="hover:text-foreground hover:underline">Terms of service</Link>
      </footer>
    </div>
  );
}

function SampleBill() {
  const rows = [
    ["Vendor", "Al-Noor Stationers"],
    ["Invoice no.", "INV-2041"],
    ["Date", "3 Nov 2026"],
    ["Category", "Office supplies"],
    ["Tax", "Rs 612"],
  ];
  return (
    <div className="relative rounded-2xl border border-border bg-card p-6 shadow-lg">
      <span className="absolute -top-3 left-6 rounded-full bg-foreground px-3 py-1 text-xs font-semibold uppercase tracking-wide text-background">Sample</span>
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">Bill read</h3>
        <span className="shrink-0 rounded-full bg-review-soft px-3 py-1 text-xs font-semibold text-review">Needs review</span>
      </div>
      <dl className="mt-5 divide-y divide-border text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2.5">
            <dt className="text-muted-foreground">{k}</dt><dd className="font-medium">{v}</dd>
          </div>
        ))}
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 pt-3">
          <dt className="font-semibold">Total</dt><dd className="text-lg font-bold">Rs 4,212</dd>
        </div>
      </dl>
      <p className="mt-4 text-xs text-muted-foreground">Sample bill for illustration only.</p>
    </div>
  );
}

/** Free 5-question tax readiness check. Answers stay in the browser; nothing is saved or sent. */
function TaxCheck() {
  const [answers, setAnswers] = useState<QuizAnswers>({});
  const [done, setDone] = useState(false);
  const r = quizResult(answers);
  const all = r.answered === QUIZ.length;
  return (
    <section id="tax-check" className="border-t border-border">
      <div className="mx-auto max-w-3xl px-5 py-16">
        <h2 className="text-2xl font-bold sm:text-3xl">Free tax readiness check</h2>
        <p className="mt-2 text-muted-foreground">Five quick questions. See how ready you are to hand your papers to a tax filer. No sign-up needed, and nothing you click here is saved.</p>
        {!done ? (
          <form className="mt-6 space-y-3" onSubmit={(e) => { e.preventDefault(); if (all) setDone(true); }}>
            {QUIZ.map((item, i) => (
              <fieldset key={item.id} className="rounded-xl border border-border bg-card p-4">
                <legend className="sr-only">Question {i + 1}</legend>
                <p className="font-medium">{i + 1}. {item.q}</p>
                <div className="mt-3 flex gap-2">
                  {[true, false].map((v) => (
                    <label key={String(v)} className={`cursor-pointer rounded-md border px-4 py-1.5 text-sm font-medium focus-within:ring-2 focus-within:ring-ring ${answers[item.id] === v ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted"}`}>
                      <input type="radio" name={item.id} className="sr-only" checked={answers[item.id] === v} onChange={() => setAnswers({ ...answers, [item.id]: v })} />
                      {v ? "Yes" : "No"}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            <button disabled={!all} className="rounded-md bg-primary px-5 py-3 font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              {all ? "See my score" : `Answer all ${QUIZ.length} to see your score (${r.answered}/${QUIZ.length})`}
            </button>
          </form>
        ) : (
          <div className="mt-6 rounded-2xl border border-border bg-card p-6" aria-live="polite">
            <p className="text-sm text-muted-foreground">Your tax readiness</p>
            <p className={`mt-1 text-5xl font-bold ${r.score >= 85 ? "text-primary" : r.score >= 50 ? "text-review" : "text-destructive"}`}>{r.score}%</p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={r.score} aria-valuemin={0} aria-valuemax={100} aria-label="Tax readiness">
              <div className="h-full rounded-full bg-primary" style={{ width: `${r.score}%` }} />
            </div>
            <p className="mt-4 font-medium">{quizVerdict(r.score)}</p>
            {r.fixes.length > 0 && (
              <>
                <p className="mt-4 text-sm font-semibold">What to sort out</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">{r.fixes.map((f) => <li key={f}>{f}</li>)}</ul>
              </>
            )}
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/auth" search={{ mode: "signup" }} className="rounded-md bg-primary px-5 py-3 font-medium text-primary-foreground hover:bg-primary/90">Sign up free to get ready</Link>
              <button type="button" onClick={() => { setAnswers({}); setDone(false); }} className="rounded-md border border-border px-5 py-3 font-medium hover:bg-muted">Start again</button>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">A rough guide, not tax advice. Your filer has the final word.</p>
          </div>
        )}
      </div>
    </section>
  );
}
