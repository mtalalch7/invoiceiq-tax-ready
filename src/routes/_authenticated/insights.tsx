import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Upload } from "lucide-react";
import { WorkspaceHeader } from "@/components/workspace-header";
import { AskPanel } from "@/components/ask-panel";
import { useWorkspace } from "@/lib/workspace";
import { loadHomeData } from "@/lib/home-data";
import { formatPkr } from "@/lib/settings";
import { incomeBySource, isoDate, monthSummary, salesVsExpensesByMonth, spendByCategory, spendByMonth, topCounterparties, lastMonths } from "@/lib/insights";

export const Route = createFileRoute("/_authenticated/insights")({
  head: () => ({
    meta: [
      { title: "Insights — InvoiceIQ" },
      { name: "description", content: "Where your money goes, from your own records." },
      { property: "og:title", content: "Insights — InvoiceIQ" },
      { property: "og:description", content: "Where your money goes, from your own records." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: InsightsPage,
});

const card = "rounded-2xl border border-border bg-card p-5";

function InsightsPage() {
  const w = useWorkspace();
  const biz = w.data?.business;
  const q = useQuery({ queryKey: ["home", biz?.id], queryFn: () => loadHomeData(biz!.id, biz!.plan), enabled: Boolean(biz) });
  const [category, setCategory] = useState("");
  const today = new Date();

  const view = useMemo(() => {
    if (!q.data) return null;
    const { txns, bills } = q.data;
    const months = lastMonths(today, 6);
    const categories = [...new Set(months.flatMap((m) => spendByCategory(txns, bills, m).map((c) => c.category)))].sort();
    return {
      categories,
      monthly: spendByMonth(txns, bills, today, 6, category || undefined),
      payees: topCounterparties(txns, bills, 6),
      income: incomeBySource(txns).slice(0, 6),
      flow: salesVsExpensesByMonth(txns, bills, today, 6),
      thisMonth: monthSummary(txns, bills, isoDate(today).slice(0, 7)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data, category]);

  const hasData = view && (view.monthly.some((m) => m.total > 0) || view.payees.length > 0 || view.income.length > 0);
  const business = biz?.account_type !== "personal";
  const inLabel = business ? "Sales" : "Money in";
  const outLabel = business ? "Expenses" : "Money out";

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <WorkspaceHeader />
      <main className="mx-auto max-w-5xl space-y-5 px-4 pb-16 pt-8 sm:px-5">
        <div>
          <p className="text-sm font-medium text-primary">Insights</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">{business ? "Sales and expenses" : "Where your money goes"}</h1>
          <p className="mt-2 text-muted-foreground">Built only from bills and bank records you've confirmed.</p>
        </div>

        {w.isPending || q.isPending ? (
          <div className="h-72 animate-pulse rounded-2xl bg-muted" aria-label="Loading" />
        ) : w.isError || q.isError ? (
          <p className="rounded-xl border border-destructive p-5 text-destructive">We couldn't load your records. Please refresh.</p>
        ) : !w.data ? (
          <div className={card}><p>Set up your account first.</p><Link to="/app" className="mt-4 inline-block rounded-md bg-primary px-4 py-2.5 font-medium text-primary-foreground">Finish setup</Link></div>
        ) : !hasData ? (
          <div className={`${card} text-center`}>
            <h2 className="text-lg font-semibold">No numbers to show yet</h2>
            <p className="mt-2 text-sm text-muted-foreground">Upload a few bills or forward your bank emails, confirm them, and your charts appear here.</p>
            <Link to="/upload" className="mt-5 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground"><Upload className="h-4 w-4" aria-hidden />Upload a bill</Link>
          </div>
        ) : (
          <>
            <section className={card} aria-labelledby="flow-title">
              <h2 id="flow-title" className="text-lg font-semibold">{inLabel} vs {outLabel.toLowerCase()}</h2>
              <p className="mt-1 text-sm text-muted-foreground">Money coming in and money going out, kept apart.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <Tile label={`${inLabel} this month`} value={formatPkr(view!.thisMonth.sales)} tone="text-primary" />
                <Tile label={`${outLabel} this month`} value={formatPkr(view!.thisMonth.expenses)} />
                <Tile label={view!.thisMonth.profit < 0 ? "Loss this month" : "Profit this month"} value={formatPkr(Math.abs(view!.thisMonth.profit))} tone={view!.thisMonth.profit < 0 ? "text-destructive" : ""} />
              </div>
              <div className="mt-5 h-64" role="img" aria-label={`${inLabel} and ${outLabel.toLowerCase()} by month: ${view!.flow.map((m) => `${m.label} ${formatPkr(m.sales)} in, ${formatPkr(m.expenses)} out`).join("; ")}`}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={view!.flow} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
                    <YAxis tickLine={false} axisLine={false} width={64} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                    <Tooltip
                      cursor={{ fill: "var(--muted)" }}
                      formatter={(v: number, name: string) => [formatPkr(v), name]}
                      contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)", fontSize: 12 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="sales" name={inLabel} fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={28} />
                    <Bar dataKey="expenses" name={outLabel} fill="var(--chart-2)" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-muted-foreground">Show as table</summary>
                <table className="mt-2 w-full max-w-md">
                  <thead><tr className="text-left text-muted-foreground"><th className="py-1 font-normal">Month</th><th className="py-1 text-right font-normal">{inLabel}</th><th className="py-1 text-right font-normal">{outLabel}</th><th className="py-1 text-right font-normal">Profit</th></tr></thead>
                  <tbody>{view!.flow.map((m) => <tr key={m.month}><td className="py-1">{m.label}</td><td className="py-1 text-right">{formatPkr(m.sales)}</td><td className="py-1 text-right">{formatPkr(m.expenses)}</td><td className={`py-1 text-right ${m.profit < 0 ? "text-destructive" : ""}`}>{m.profit < 0 ? "−" : ""}{formatPkr(Math.abs(m.profit))}</td></tr>)}</tbody>
                </table>
              </details>
            </section>

            {view!.monthly.every((m) => m.total === 0) && !category ? (
              <section className={card}>
                <h2 className="text-lg font-semibold">{outLabel} by month</h2>
                <p className="mt-2 text-sm text-muted-foreground">No confirmed spending in the last 6 months, so there is no chart yet. <Link to="/upload" className="font-medium text-primary underline">Upload a recent bill</Link></p>
              </section>
            ) : (
            <section className={card}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">{outLabel} by month</h2>
                <label className="flex items-center gap-2 text-sm text-muted-foreground">Category
                  <select className="rounded-md border border-input bg-background px-2 py-1.5 text-sm text-foreground" value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="">All categories</option>
                    {view!.categories.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
              </div>
              <div className="mt-4 h-64" role="img" aria-label={`Spending by month${category ? ` on ${category}` : ""}: ${view!.monthly.map((m) => `${m.label} ${formatPkr(m.total)}`).join(", ")}`}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={view!.monthly} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
                    <YAxis tickLine={false} axisLine={false} width={64} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                    <Tooltip
                      cursor={{ fill: "var(--muted)" }}
                      formatter={(v: number) => [formatPkr(v), category || "Spent"]}
                      contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)", fontSize: 12 }}
                    />
                    <Bar dataKey="total" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={40} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-muted-foreground">Show as table</summary>
                <table className="mt-2 w-full max-w-sm"><tbody>
                  {view!.monthly.map((m) => <tr key={m.month}><td className="py-1">{m.label}</td><td className="py-1 text-right">{formatPkr(m.total)}</td></tr>)}
                </tbody></table>
              </details>
            </section>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <BarList title="Who you pay most" rows={view!.payees.map((p) => ({ name: p.name, total: p.total }))} empty="No payments yet." />
              <BarList title={`${inLabel}, by source`} rows={view!.income.map((i) => ({ name: i.source, total: i.total }))} empty="No money in recorded yet." />
            </div>
            <p className="text-xs text-muted-foreground">Figures up to {isoDate(today)}.</p>
          </>
        )}

        {w.data && w.data.membership.role !== "tax_filer" && <AskPanel />}
      </main>
    </div>
  );
}

function Tile({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl bg-muted/50 p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${tone}`}>{value}</p>
    </div>
  );
}

function BarList({ title, rows, empty }: { title: string; rows: { name: string; total: number }[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <section className={card}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {rows.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{empty}</p> : (
        <ul className="mt-3 space-y-2.5 text-sm">
          {rows.map((r) => (
            <li key={r.name} title={`${r.name}: ${formatPkr(r.total)}`}>
              <div className="flex justify-between gap-3"><span className="truncate">{r.name}</span><span className="shrink-0 font-medium">{formatPkr(r.total)}</span></div>
              <div className="mt-1 h-2 rounded-full bg-muted"><div className="h-full rounded-full bg-chart-1" style={{ width: `${Math.max(2, (r.total / max) * 100)}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
