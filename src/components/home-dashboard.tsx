import { useCountUp } from "@/hooks/use-count-up";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowRight, MessageCircle, Zap, FileText, Repeat, ArrowDownRight, ArrowUpRight, Award, CalendarClock, Check, ClipboardCheck, Flame, Leaf, Plus, Target, Upload, Wallet } from "lucide-react";
import { recurringBills, whenLabel } from "@/lib/recurring";
import { applyReferralCode, pendingReferral, referralNotSetUp, rememberPendingReferral, REFERRAL_DISCOUNT } from "@/lib/referral";
import { budgetWins, goalMilestone, loggingStreak, noSpendDays } from "@/lib/progress";
import { AskPanel } from "@/components/ask-panel";
import { SmartHome } from "@/components/smart-home";
import { useWhatsAppConnected, whatsappChatUrl } from "@/components/whatsapp-shortcut";
import { WelcomeTour } from "@/components/welcome-tour";
import { ClientFile } from "@/components/client-file";
import { setTourStep } from "@/lib/tour";
import { supabase } from "@/lib/supabase";
import { loadHomeData, type HomeData } from "@/lib/home-data";
import type { Workspace } from "@/lib/workspace";
import { formatPkr, isOwner, readsUsedThisMonth } from "@/lib/settings";
import { adjustCash, cashDelta } from "@/lib/money-flow";
import {
  cashRunway, dueSoon, owedBills, goalMonthlyNeed, isoDate, monthLabel, niceDate, monthSummary, pctChange, prevMonthKey, recurringPayments, salesInMonth, spendByCategory, studentRunway,
} from "@/lib/insights";
import type { HomeBill } from "@/lib/insights";

const card = "rounded-2xl border border-border bg-card p-5";
const inputClass = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-hidden focus:ring-2 focus:ring-ring";

export function HomeDashboard({ workspace }: { workspace: Workspace }) {
  const { business, membership } = workspace;
  const q = useQuery({ queryKey: ["home", business.id], queryFn: () => loadHomeData(business.id, business.plan) });
  const student = business.account_type === "personal";
  useApplyPendingReferral(business.id, membership.role);

  if (membership.role === "tax_filer") return <ClientFile workspace={workspace} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-primary">{student ? "Your money" : "Your business"}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{student ? <>Hi <span className="text-gradient">{business.name}</span></> : <span className="text-gradient">{business.name}</span>}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-4">
          <WelcomeTour />
          {!student && membership.role !== "tax_filer" && (
            <Link to="/invoice" className="inline-flex items-center gap-2 rounded-md border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <FileText className="h-4 w-4" aria-hidden /> New invoice
            </Link>
          )}
          {!student && membership.role !== "tax_filer" && <RecordSaleButton workspace={workspace} />}
          <Link to="/upload" data-tour="upload-button" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Upload className="h-4 w-4" aria-hidden /> {student ? "Add a bill" : "Upload a bill"}
          </Link>
        </div>
      </div>

      {q.data && !q.data.bills.length && !q.data.txns.length && membership.role !== "tax_filer" && (
        <div className="rounded-2xl border border-primary/30 bg-accent px-5 py-4 text-sm text-accent-foreground">
          <p className="font-medium">Welcome! Your home page will fill up as you add things.</p>
          <p className="mt-1">
            A good first step is to {business.cash_balance == null ? <>enter the cash you have right now (just below), or </> : null}
            <Link to="/upload" className="font-medium text-primary underline-offset-2 hover:underline">upload a bill or receipt</Link>.
            {" "}Not sure where to begin? We'd be happy to{" "}
            <button type="button" onClick={() => setTourStep(0)} className="font-medium text-primary underline-offset-2 hover:underline">show you around</button>
            {" "}— it only takes a minute.
          </p>
        </div>
      )}

      {q.isPending ? (
        <div className="h-64 animate-pulse rounded-2xl bg-muted" aria-label="Loading" />
      ) : q.isError ? (
        <p className="rounded-xl border border-destructive p-5 text-destructive">We couldn't load your numbers. Please refresh.</p>
      ) : student ? (
        <StudentHome workspace={workspace} data={q.data} />
      ) : (
        <BusinessHome workspace={workspace} data={q.data} />
      )}

      {membership.role !== "tax_filer" && <div data-tour="ask"><AskPanel /></div>}
    </div>
  );
}

function BusinessHome({ workspace, data }: { workspace: Workspace; data: HomeData }) {
  const today = new Date();
  const { business } = workspace;
  const owed = owedBills(data.bills, data.txns);
  const due = dueSoon(owed, today, 7);
  const month = isoDate(today).slice(0, 7);
  const prev = prevMonthKey(month);
  const now = monthSummary(data.txns, data.bills, month);
  const before = monthSummary(data.txns, data.bills, prev);
  const used = readsUsedThisMonth(business.month_usage, business.usage_month);
  const runway = cashRunway(business.cash_balance, owed, today, 14);
  const todayIso = isoDate(today);
  const prevLabel = monthLabel(prev);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <BigNumber label="Sales this month" hint="Money you received" value={now.sales} before={before.sales} prevLabel={prevLabel} tone="text-primary" strip="linear-gradient(90deg,#10b981,#14b8a6)"
          to="/records" tab="sales" />
        <BigNumber label="Expenses this month" hint="Money you paid" value={now.expenses} before={before.expenses} prevLabel={prevLabel} upIsBad strip="linear-gradient(90deg,#f97316,#f43f5e)"
          to="/records" tab="expenses" />
        <BigNumber label={now.profit < 0 ? "Loss this month" : "Profit this month"} hint="Sales minus expenses" value={now.profit} before={before.profit} prevLabel={prevLabel}
          tone={now.profit < 0 ? "text-destructive" : ""} to="/insights" strip="linear-gradient(90deg,#6366f1,#a855f7)" />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <section className={card}>
          <div className="flex items-center gap-2"><CalendarClock className="h-5 w-5 text-primary" aria-hidden /><h2 className="text-lg font-semibold">Due soon</h2></div>
          {due.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No unpaid bills due in the next 7 days.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {due.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 truncate">{b.vendor ?? "Bill"}</span>
                  <span className="shrink-0 text-right">
                    <span className="font-medium">{formatPkr(b.total)}</span>
                    {b.paid ? <span className="ml-1 text-xs text-muted-foreground">left of {formatPkr(b.full_total ?? null)}</span> : null}
                    <span className={`ml-2 ${b.due_date! < todayIso ? "font-medium text-destructive" : "text-muted-foreground"}`}>
                      {b.due_date! < todayIso ? `overdue ${niceDate(b.due_date!)}` : niceDate(b.due_date!)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-4">
          <Link to="/review" data-tour="review-card" className={`${card} block hover:border-review focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}>
            <div className="flex items-center gap-2"><ClipboardCheck className="h-5 w-5 text-review" aria-hidden /><p className="text-sm text-muted-foreground">Needs review</p></div>
            <p className={`mt-1 text-3xl font-bold ${data.reviewCount ? "text-review" : ""}`}>{data.reviewCount}</p>
            <p className="mt-1 text-xs text-muted-foreground">{data.reviewCount ? "Tap to check them" : "All clear"}</p>
          </Link>
          <UsageCard used={used} limit={data.monthlyReads} />
        </div>

        <section className={card} data-tour="cash">
          <div className="flex items-center gap-2"><Wallet className="h-5 w-5 text-primary" aria-hidden /><h2 className="text-lg font-semibold">Cash for the next 14 days</h2></div>
          {runway.kind === "no_balance" ? (
            <p className="mt-3 text-sm text-muted-foreground">Enter how much cash you have to see if it covers your bills.</p>
          ) : runway.kind === "short" ? (
            <p className="mt-3 flex items-start gap-2 font-medium text-review"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />Short by {formatPkr(runway.shortBy)} on {niceDate(runway.date)}</p>
          ) : (
            <p className="mt-3 flex items-start gap-2 font-medium text-primary"><Check className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />Covered: {formatPkr(runway.due)} due across {runway.count} {runway.count === 1 ? "bill" : "bills"}</p>
          )}
          <CashBalanceForm workspace={workspace} />
        </section>
      </div>

      <QuickCaptureCard />
      <SmartHome bills={data.bills} txns={data.txns} balance={business.cash_balance} reviewCount={data.reviewCount} />

      <RecurringCard bills={data.bills} today={today} />
    </>
  );
}

function BigNumber({ label, hint, value, before, prevLabel, tone = "", upIsBad = false, to, tab, strip }: {
  label: string; hint: string; value: number; before: number; prevLabel: string; tone?: string; upIsBad?: boolean; strip?: string;
  to: "/records" | "/insights"; tab?: "sales" | "expenses";
}) {
  const change = pctChange(value, before);
  const counted = useCountUp(Math.abs(value));
  const good = change == null || change === 0 ? null : upIsBad ? change < 0 : change > 0;
  return (
    <Link to={to} search={to === "/records" && tab ? { tab } : {}}
      className={`${card} accent-top rise-in block hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
      style={strip ? ({ "--accent-strip": strip } as React.CSSProperties) : undefined}>
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p className={`mt-1 text-3xl font-bold tracking-tight sm:text-4xl ${tone}`}>{formatPkr(counted)}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      <p className={`mt-3 inline-flex items-center gap-1 text-xs font-medium ${good == null ? "text-muted-foreground" : good ? "text-primary" : "text-review"}`}>
        {change == null ? (before === 0 ? `Nothing in ${prevLabel} to compare` : "") : (
          <>{change >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" aria-hidden /> : <ArrowDownRight className="h-3.5 w-3.5" aria-hidden />}
            {Math.abs(change)}% {change >= 0 ? "more" : "less"} than {prevLabel}</>
        )}
      </p>
    </Link>
  );
}

/** "Record a sale": a short form saved as money received (income), which also raises the cash balance. */
function RecordSaleButton({ workspace }: { workspace: Workspace }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const blank = { customer: "", amount: "", date: isoDate(new Date()), note: "" };
  const [form, setForm] = useState(blank);
  const save = useMutation({
    mutationFn: async () => {
      const amount = Number(form.amount);
      if (!(amount > 0)) throw new Error("Enter the amount you received, in rupees.");
      if (!form.date) throw new Error("Choose the date.");
      if (form.date > isoDate(new Date())) throw new Error("The date can't be in the future.");
      const customer = form.customer.trim() || null;
      const { error } = await supabase.from("transactions").insert({
        business_id: workspace.business.id, amount, direction: "in", source: "manual", status: "confirmed",
        txn_date: form.date, counterparty: customer, description: customer ? `Sale to ${customer}` : "Sale",
        category: "Sales", note: form.note.trim() || "Recorded as a sale",
      });
      if (error) throw error;
      await adjustCash(workspace.business.id, cashDelta("received", amount));
    },
    onSuccess: async () => {
      setOpen(false); setForm(blank);
      toast.success("Sale saved");
      await Promise.all([qc.invalidateQueries({ queryKey: ["home"] }), qc.invalidateQueries({ queryKey: ["records"] }), qc.invalidateQueries({ queryKey: ["workspace"] })]);
    },
  });

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-md border border-primary px-4 py-2.5 text-sm font-medium text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Plus className="h-4 w-4" aria-hidden /> Record a sale
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-labelledby="sale-title">
          <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="absolute inset-0 bg-foreground/40" />
          <form className="relative w-full max-w-md space-y-3 rounded-t-2xl bg-card p-5 shadow-xl sm:rounded-2xl" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
            <h2 id="sale-title" className="text-lg font-semibold">Record a sale</h2>
            <p className="text-sm text-muted-foreground">Money a customer paid you. It's added to Sales and to your cash.</p>
            <Field label="Customer (optional)"><input className={inputClass} value={form.customer} maxLength={80} onChange={(e) => setForm({ ...form, customer: e.target.value })} autoFocus /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount (Rs)"><input type="number" min={1} step="any" inputMode="decimal" required className={inputClass} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
              <Field label="Date"><input type="date" required max={isoDate(new Date())} className={inputClass} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
            </div>
            <Field label="Note (optional)"><input className={inputClass} value={form.note} maxLength={200} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
            {save.isError && <p className="text-sm text-destructive" role="alert">{(save.error as Error).message}</p>}
            <div className="flex gap-2 pt-1">
              <button disabled={save.isPending} className="rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-60">{save.isPending ? "Saving…" : "Save sale"}</button>
              <button type="button" onClick={() => setOpen(false)} className="rounded-md border border-border px-4 py-2.5 text-sm">Cancel</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

function StudentHome({ workspace, data }: { workspace: Workspace; data: HomeData }) {
  const today = new Date();
  const { business } = workspace;
  const month = isoDate(today).slice(0, 7);
  const runway = studentRunway(business.cash_balance, data.txns, data.bills, today, business.allowance_day);
  const cats = spendByCategory(data.txns, data.bills, month);
  const spent = cats.reduce((s, c) => s + c.total, 0);
  const budget = business.monthly_budget ? Number(business.monthly_budget) : null;
  const subs = recurringPayments(data.txns, today);
  const used = readsUsedThisMonth(business.month_usage, business.usage_month);
  const income = salesInMonth(data.txns, month);

  return (
    <>
      <QuickCaptureCard />
      <section className={card} data-tour="cash">
        <div className="flex items-center gap-2"><Wallet className="h-5 w-5 text-primary" aria-hidden /><h2 className="text-lg font-semibold">Money left this month</h2></div>
        {runway.kind === "no_balance" ? (
          <p className="mt-3 text-sm text-muted-foreground">Enter how much money you have now to see how long it lasts.</p>
        ) : runway.kind === "no_spend" ? (
          <p className="mt-3 text-sm text-muted-foreground">No spending in the last 30 days yet. Upload a bill or forward bank emails to see your runway.</p>
        ) : (
          <p className={`mt-3 text-lg font-medium ${runway.beforeAllowance ? "text-review" : ""}`}>
            {business.cash_balance != null && <span className="block text-3xl font-bold text-foreground">{formatPkr(business.cash_balance)}</span>}
            At this pace it lasts until {niceDate(runway.until)}.
            {runway.allowance && <span className="text-muted-foreground"> Allowance on the {ordinal(parseInt(runway.allowance.slice(8, 10), 10))}.</span>}
            <span className="mt-1 block text-sm font-normal text-muted-foreground">You spend about {formatPkr(Math.round(runway.perDay))} a day.</span>
          </p>
        )}
        <CashBalanceForm workspace={workspace} />
      </section>

      <ProgressCard data={data} budget={budget} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Link to="/records" search={{ tab: "sales" }} className={`${card} block hover:border-primary`}>
          <p className="text-sm text-muted-foreground">Income this month</p>
          <p className="mt-1 text-3xl font-bold text-primary">{formatPkr(income)}</p>
          <p className="mt-1 text-xs text-muted-foreground">Allowance, pay and money you received</p>
        </Link>
        <Link to="/records" search={{ tab: "expenses" }} className={`${card} block hover:border-primary`}>
          <p className="text-sm text-muted-foreground">Spent this month</p>
          <p className="mt-1 text-3xl font-bold">{formatPkr(spent)}</p>
          <p className="mt-1 text-xs text-muted-foreground">{budget ? `${formatPkr(Math.max(0, budget - spent))} left of your ${formatPkr(budget)} budget` : "No monthly budget set yet"}</p>
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className={card}>
          <h2 className="text-lg font-semibold">Budget this month</h2>
          {budget ? (
            <>
              <p className="mt-2 text-sm"><span className="font-medium">{formatPkr(spent)}</span> <span className="text-muted-foreground">of {formatPkr(budget)}</span></p>
              <Meter value={spent} max={budget} />
            </>
          ) : <p className="mt-2 text-sm text-muted-foreground">No monthly budget set.</p>}
          {cats.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Nothing spent yet this month.</p>
          ) : (
            <ul className="mt-4 space-y-2 text-sm">
              {cats.map((c) => (
                <li key={c.category}>
                  <div className="flex justify-between gap-3"><span>{c.category}</span><span className="font-medium">{formatPkr(c.total)}</span></div>
                  <Meter value={c.total} max={budget ?? spent} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <GoalsCard workspace={workspace} goals={data.goals} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className={card}>
          <h2 className="text-lg font-semibold">Subscriptions and fees</h2>
          <p className="mt-1 text-xs text-muted-foreground">Payments that repeat every month for the last 3 months</p>
          {subs.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">None found yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {subs.map((s) => <li key={s.name} className="flex justify-between gap-3 py-2 text-sm"><span>{s.name}</span><span className="font-medium">{formatPkr(s.amount)} / month</span></li>)}
            </ul>
          )}
        </section>
        <UsageCard used={used} limit={data.monthlyReads} />
      </div>
    </>
  );
}

/** The two fastest ways to add bills, right on Home: WhatsApp, and uploading a pile at once. */
function QuickCaptureCard() {
  const connected = useWhatsAppConnected();
  const waInner = (
    <>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm"><MessageCircle className="h-6 w-6" aria-hidden /></span>
        <span className="min-w-0">
          <span className="block font-semibold">Send bills on WhatsApp</span>
          <span className="mt-0.5 block text-sm text-muted-foreground">Send a bill photo. It's saved for you.</span>
          <span className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary">{connected ? "Open WhatsApp" : "Connect WhatsApp"} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden /></span>
        </span>
    </>
  );
  const waClass = `${card} group flex items-start gap-3 hover:border-primary`;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {connected
        ? <a href={whatsappChatUrl()} target="_blank" rel="noreferrer" className={waClass} data-tour="whatsapp">{waInner}</a>
        : <Link to="/settings/chat-apps" className={waClass} data-tour="whatsapp">{waInner}</Link>}
      <Link to="/upload" className={`${card} group flex items-start gap-3 hover:border-primary`}>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white shadow-sm" style={{ background: "var(--brand-gradient)" }}><Zap className="h-6 w-6" aria-hidden /></span>
        <span className="min-w-0">
          <span className="block font-semibold">Upload a pile of bills at once</span>
          <span className="mt-0.5 block text-sm text-muted-foreground">Add many photos or PDFs. We sort them.</span>
          <span className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary">Upload straight to InvoiceIQ <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden /></span>
        </span>
      </Link>
    </div>
  );
}

function UsageCard({ used, limit }: { used: number; limit: number | null }) {
  return (
    <div className={card}>
      <p className="text-sm text-muted-foreground">Reads this month</p>
      <p className="mt-1 text-3xl font-bold">{used}<span className="text-base font-normal text-muted-foreground"> of {limit ?? "—"} reads</span></p>
      {limit ? <Meter value={used} max={limit} /> : null}
    </div>
  );
}

function Meter({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={Math.round(max)}>
      <div className={`h-full rounded-full ${value > max ? "bg-review" : "bg-primary"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function CashBalanceForm({ workspace }: { workspace: Workspace }) {
  const qc = useQueryClient();
  const { business, membership } = workspace;
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(business.cash_balance != null ? String(business.cash_balance) : "");
  const save = useMutation({
    mutationFn: async () => {
      const n = Number(value);
      if (!Number.isFinite(n) || n < 0) throw new Error("Enter an amount in rupees.");
      const { error } = await supabase.from("businesses").update({ cash_balance: n, cash_as_of: isoDate(new Date()) }).eq("id", business.id);
      if (error) throw error;
    },
    onSuccess: () => { setOpen(false); toast.success("Cash balance updated"); return qc.invalidateQueries({ queryKey: ["workspace"] }); },
  });
  if (!isOwner(membership.role)) {
    return business.cash_balance != null ? <p className="mt-3 text-xs text-muted-foreground">Cash entered: {formatPkr(business.cash_balance)}</p> : null;
  }
  return (
    <div className="mt-4 border-t border-border pt-3">
      {!open ? (
        <button onClick={() => setOpen(true)} className="text-sm font-medium text-primary hover:underline">
          {business.cash_balance != null ? `Cash now: ${formatPkr(business.cash_balance)} · Update` : "Enter cash balance"}
        </button>
      ) : (
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <label className="sr-only" htmlFor="cash">Cash you have now (Rs)</label>
          <input id="cash" type="number" min={0} inputMode="numeric" className={`${inputClass} max-w-40`} value={value} onChange={(e) => setValue(e.target.value)} placeholder="Rs" />
          <button disabled={save.isPending} className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60">{save.isPending ? "Saving…" : "Save"}</button>
          <button type="button" onClick={() => setOpen(false)} className="rounded-md border border-border px-3 py-2 text-sm">Cancel</button>
          {save.isError && <p className="w-full text-sm text-destructive">{(save.error as Error).message}</p>}
        </form>
      )}
    </div>
  );
}

function GoalsCard({ workspace, goals }: { workspace: Workspace; goals: HomeData["goals"] }) {
  const qc = useQueryClient();
  const today = new Date();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: "", target: "", saved: "", date: "" });
  const add = useMutation({
    mutationFn: async () => {
      const target = Number(form.target);
      if (!form.name.trim() || !(target > 0)) throw new Error("Enter a goal name and target amount.");
      const { error } = await supabase.from("goals").insert({
        business_id: workspace.business.id, name: form.name.trim(), target, saved: Number(form.saved) || 0, target_date: form.date || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { setAdding(false); setForm({ name: "", target: "", saved: "", date: "" }); toast.success("Goal added"); return qc.invalidateQueries({ queryKey: ["home"] }); },
  });

  return (
    <section className={card}>
      <div className="flex items-center gap-2"><Target className="h-5 w-5 text-primary" aria-hidden /><h2 className="text-lg font-semibold">Savings goals</h2></div>
      {goals.length === 0 && !adding && <p className="mt-3 text-sm text-muted-foreground">No goals yet.</p>}
      <ul className="mt-3 space-y-3 text-sm">
        {goals.map((g) => {
          const need = goalMonthlyNeed(g, today);
          return (
            <li key={g.id}>
              <div className="flex justify-between gap-3"><span className="font-medium">{g.name}</span><span>{formatPkr(g.saved)} of {formatPkr(g.target)}</span></div>
              <Meter value={Number(g.saved)} max={Number(g.target)} />
              <p className="mt-1 text-xs text-muted-foreground">
                {need === 0 ? "Reached!" : need == null ? "No target date" : `${formatPkr(need)} a month needed${g.target_date ? ` until ${niceDate(g.target_date)}` : ""}`}
              </p>
            </li>
          );
        })}
      </ul>
      {adding ? (
        <form className="mt-4 grid grid-cols-2 gap-2" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
          <Field label="Goal"><input className={inputClass} value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Target (Rs)"><input type="number" min={1} className={inputClass} value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} /></Field>
          <Field label="Saved so far (Rs)"><input type="number" min={0} className={inputClass} value={form.saved} onChange={(e) => setForm({ ...form, saved: e.target.value })} /></Field>
          <Field label="By (date)"><input type="date" className={inputClass} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
          {add.isError && <p className="col-span-2 text-sm text-destructive">{(add.error as Error).message}</p>}
          <div className="col-span-2 flex gap-2">
            <button disabled={add.isPending} className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60">{add.isPending ? "Saving…" : "Add goal"}</button>
            <button type="button" onClick={() => setAdding(false)} className="rounded-md border border-border px-3 py-2 text-sm">Cancel</button>
          </div>
        </form>
      ) : (
        <button onClick={() => setAdding(true)} className="mt-4 text-sm font-medium text-primary hover:underline">Add a goal</button>
      )}
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-xs font-medium text-muted-foreground">{label}<span className="mt-1 block">{children}</span></label>;
}

/** "Your progress" for students: earned only from their own records. */
function ProgressCard({ data, budget }: { data: HomeData; budget: number | null }) {
  const today = new Date();
  const streak = loggingStreak(data.txns, data.bills, today);
  const wins = budgetWins(data.txns, data.bills, budget, today);
  const free = noSpendDays(data.txns, data.bills, today);
  const goals = data.goals.map((g) => ({ g, m: goalMilestone(g) }));
  const nextGoal = goals.filter((x) => x.m.next != null).sort((a, b) => b.m.pct - a.m.pct)[0];
  const lastMonthWin = wins.includes(monthLabelKey(today, -1));
  return (
    <section className={card} aria-labelledby="progress-title">
      <h2 id="progress-title" className="text-lg font-semibold">Your progress</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-muted/60 p-4">
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Flame className="h-4 w-4 text-review" aria-hidden />Logging streak</p>
          <p className="mt-1 text-2xl font-bold">{streak.weeks} {streak.weeks === 1 ? "week" : "weeks"}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {streak.broken ? "Your streak reset. No worries: add one record this week to start again." : streak.weeks ? "Weeks in a row with at least one record." : "Add a record this week to start a streak."}
          </p>
        </div>
        <div className="rounded-xl bg-muted/60 p-4">
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Leaf className="h-4 w-4 text-primary" aria-hidden />No-spend days</p>
          <p className="mt-1 text-2xl font-bold">{free} <span className="text-base font-normal text-muted-foreground">of {today.getDate()} this month</span></p>
          <p className="mt-1 text-xs text-muted-foreground">Days with nothing spent.</p>
        </div>
        <div className="rounded-xl bg-muted/60 p-4">
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Award className="h-4 w-4 text-primary" aria-hidden />Budget wins</p>
          <p className="mt-1 text-2xl font-bold">{wins.length}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {!budget ? "Set a monthly budget to earn these." : lastMonthWin ? "You stayed under budget last month. Nice." : "Months you stayed under budget (last 6)."}
          </p>
        </div>
      </div>
      {goals.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2" aria-label="Goal milestones">
          {goals.filter((x) => x.m.reached > 0).map(({ g, m }) => (
            <li key={g.id} className="animate-in zoom-in-50 fade-in duration-500 inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground motion-reduce:animate-none">
              <Target className="h-3.5 w-3.5" aria-hidden /> {g.name}: {m.reached === 100 ? "reached!" : `${m.reached}% saved`}
            </li>
          ))}
        </ul>
      )}
      {nextGoal && (
        <p className="mt-3 text-sm text-muted-foreground">Next milestone: <span className="font-medium text-foreground">{nextGoal.g.name}</span> at {nextGoal.m.next}% (now {nextGoal.m.pct}%).</p>
      )}
    </section>
  );
}

function monthLabelKey(today: Date, offset: number): string {
  return isoDate(new Date(today.getFullYear(), today.getMonth() + offset, 1)).slice(0, 7);
}

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

export { GoalsCard, Meter };

/** Bills that come every month (rent, internet, electricity): when the next one is expected, before it arrives. */
function RecurringCard({ bills, today }: { bills: HomeBill[]; today: Date }) {
  const list = recurringBills(bills, today);
  return (
    <section className={card} aria-labelledby="recurring-title">
      <div className="flex items-center gap-2"><Repeat className="h-5 w-5 text-primary" aria-hidden /><h2 id="recurring-title" className="text-lg font-semibold">Monthly bills coming up</h2></div>
      {list.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">When the same bill (like rent, internet or electricity) arrives two months in a row, we'll remind you here before next month's one comes.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {list.slice(0, 5).map((r) => {
            const soon = r.daysAway <= 7;
            return (
              <li key={r.vendor + r.next} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm">
                <span className="min-w-0">
                  <span className="font-medium">{r.vendor}</span>
                  <span className="text-muted-foreground"> · every month ({r.months} so far)</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="font-medium">about {formatPkr(r.amount)}</span>
                  <span className={`ml-2 ${soon ? "font-medium text-review" : "text-muted-foreground"}`}>
                    {r.daysAway < 0 ? `expected ${niceDate(r.next)}, not uploaded yet` : `next ${niceDate(r.next)} (${whenLabel(r.daysAway)})`}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** The accountant's code typed at sign-up is saved on the business once setup is done (owner only). */
function useApplyPendingReferral(businessId: string, role: string) {
  useEffect(() => {
    const code = pendingReferral();
    if (!code || role !== "owner") return;
    applyReferralCode(businessId, code).then(
      () => { rememberPendingReferral(null); toast.success(`Accountant's code ${code} added. You'll get ${REFERRAL_DISCOUNT} once payments start.`); },
      (e: { code?: string; message?: string }) => { if (!referralNotSetUp(e)) rememberPendingReferral(null); },
    );
  }, [businessId, role]);
}
