import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { AlertTriangle, CalendarClock, Check, Target, Upload, Wallet } from "lucide-react";
import { AskPanel } from "@/components/ask-panel";
import { WelcomeTour } from "@/components/welcome-tour";
import { setTourStep } from "@/lib/tour";
import { supabase } from "@/lib/supabase";
import { loadHomeData, type HomeData } from "@/lib/home-data";
import type { Workspace } from "@/lib/workspace";
import { formatPkr, isOwner, readsUsedThisMonth } from "@/lib/settings";
import {
  cashRunway, dueSoon, goalMonthlyNeed, isoDate, niceDate, monthSummary, recurringPayments, spendByCategory, studentRunway,
} from "@/lib/insights";

const card = "rounded-2xl border border-border bg-card p-5";
const inputClass = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-hidden focus:ring-2 focus:ring-ring";

export function HomeDashboard({ workspace }: { workspace: Workspace }) {
  const { business, membership } = workspace;
  const q = useQuery({ queryKey: ["home", business.id], queryFn: () => loadHomeData(business.id, business.plan) });
  const student = business.account_type === "personal";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-primary">{student ? "Your money" : "Your business"}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">{student ? `Hi ${business.name}` : business.name}</h1>
        </div>
        <div className="flex items-center gap-4">
          <WelcomeTour />
          <Link to="/upload" data-tour="upload-button" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90">
            <Upload className="h-4 w-4" aria-hidden /> Upload a bill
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
  const due = dueSoon(data.bills, today, 7);
  const month = isoDate(today).slice(0, 7);
  const sum = monthSummary(data.txns, data.bills, month);
  const used = readsUsedThisMonth(business.month_usage, business.usage_month);
  const runway = cashRunway(business.cash_balance, data.bills, today, 14);
  const todayIso = isoDate(today);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <Link to="/review" data-tour="review-card" className={`${card} hover:border-review`}>
          <p className="text-sm text-muted-foreground">Needs review</p>
          <p className={`mt-1 text-3xl font-bold ${data.reviewCount ? "text-review" : ""}`}>{data.reviewCount}</p>
          <p className="mt-1 text-xs text-muted-foreground">{data.reviewCount ? "Tap to check them" : "All clear"}</p>
        </Link>
        <Link to="/insights" className={`${card} hover:border-primary`} aria-label={`This month: sales ${formatPkr(sum.sales)}, expenses ${formatPkr(sum.expenses)}, ${sum.profit < 0 ? "loss" : "profit"} ${formatPkr(Math.abs(sum.profit))}`}>
          <p className="text-sm text-muted-foreground">This month</p>
          <dl className="mt-2 space-y-1 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Sales (money in)</dt><dd className="font-semibold text-primary">{formatPkr(sum.sales)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Expenses (money out)</dt><dd className="font-semibold">{formatPkr(sum.expenses)}</dd></div>
            <div className="flex justify-between gap-3 border-t border-border pt-1"><dt className="font-medium">{sum.profit < 0 ? "Loss" : "Profit"}</dt><dd className={`text-lg font-bold ${sum.profit < 0 ? "text-destructive" : ""}`}>{formatPkr(Math.abs(sum.profit))}</dd></div>
          </dl>
        </Link>
        <UsageCard used={used} limit={data.monthlyReads} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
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
                    <span className={`ml-2 ${b.due_date! < todayIso ? "font-medium text-destructive" : "text-muted-foreground"}`}>
                      {b.due_date! < todayIso ? `overdue ${niceDate(b.due_date!)}` : niceDate(b.due_date!)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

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

  return (
    <>
      <section className={card} data-tour="cash">
        <div className="flex items-center gap-2"><Wallet className="h-5 w-5 text-primary" aria-hidden /><h2 className="text-lg font-semibold">How long your money lasts</h2></div>
        {runway.kind === "no_balance" ? (
          <p className="mt-3 text-sm text-muted-foreground">Enter how much money you have now to see how long it lasts.</p>
        ) : runway.kind === "no_spend" ? (
          <p className="mt-3 text-sm text-muted-foreground">No spending in the last 30 days yet. Upload a bill or forward bank emails to see your runway.</p>
        ) : (
          <p className={`mt-3 text-lg font-medium ${runway.beforeAllowance ? "text-review" : ""}`}>
            At this pace your money lasts until {niceDate(runway.until)}
            {runway.allowance && <span className="text-muted-foreground">; allowance on {niceDate(runway.allowance)}</span>}
            <span className="mt-1 block text-sm font-normal text-muted-foreground">You spend about {formatPkr(Math.round(runway.perDay))} a day.</span>
          </p>
        )}
        <CashBalanceForm workspace={workspace} />
      </section>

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
