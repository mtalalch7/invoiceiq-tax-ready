import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Printer, Upload } from "lucide-react";
import { WorkspaceHeader } from "@/components/workspace-header";
import { useWorkspace } from "@/lib/workspace";
import { loadHomeData } from "@/lib/home-data";
import { formatPkr } from "@/lib/settings";
import { isoDate, lastMonths, monthlyReport, niceDate, parseDate } from "@/lib/insights";

export const Route = createFileRoute("/_authenticated/report")({
  validateSearch: z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).optional() }),
  head: () => ({
    meta: [
      { title: "Monthly report — InvoiceIQ" },
      { name: "description", content: "A one-page monthly report you can print or save as PDF." },
      { property: "og:title", content: "Monthly report — InvoiceIQ" },
      { property: "og:description", content: "A one-page monthly report you can print or save as PDF." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ReportPage,
});

const monthName = (m: string) => parseDate(`${m}-01`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

function ReportPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const w = useWorkspace();
  const biz = w.data?.business;
  const q = useQuery({ queryKey: ["home", biz?.id], queryFn: () => loadHomeData(biz!.id, biz!.plan), enabled: Boolean(biz) });
  const today = new Date();
  const month = search.month ?? isoDate(today).slice(0, 7);
  const months = lastMonths(today, 12).reverse();
  const personal = biz?.account_type === "personal";
  const L = personal ? { in: "Income", out: "Spending", who: "Who paid you" } : { in: "Sales", out: "Expenses", who: "Top customers" };
  const r = q.data ? monthlyReport(q.data.txns, q.data.bills, month) : null;
  const empty = r && r.sales === 0 && r.expenses === 0 && r.due.length === 0;

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <WorkspaceHeader />
      <main className="mx-auto max-w-4xl space-y-5 px-4 pb-24 pt-6 sm:px-5 print:max-w-none print:p-0">
        <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
          <div>
            <p className="text-sm font-medium text-primary">Monthly report</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">{monthName(month)}</h1>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-sm font-medium">Month
              <select className="mt-1 block rounded-md border border-input bg-background px-3 py-2 text-sm" value={month}
                onChange={(e) => navigate({ search: { month: e.target.value }, replace: true })}>
                {months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
              </select>
            </label>
            <button type="button" onClick={() => window.print()} disabled={!r || Boolean(empty)}
              className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
              <Printer className="h-4 w-4" aria-hidden /> Download PDF
            </button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground print:hidden">"Download PDF" opens your browser's print window. Choose "Save as PDF" there.</p>

        {w.isPending || q.isPending ? (
          <div className="h-96 animate-pulse rounded-2xl bg-muted" aria-label="Loading" />
        ) : q.isError || !r ? (
          <p className="rounded-xl border border-destructive p-5 text-destructive">We couldn't load this report. Please refresh.</p>
        ) : empty ? (
          <div className="rounded-2xl border border-border p-8 text-center">
            <p className="text-muted-foreground">Nothing recorded in {monthName(month)} yet.</p>
            <Link to="/upload" className="mt-4 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground"><Upload className="h-4 w-4" aria-hidden />Upload a bill</Link>
          </div>
        ) : (
          <article className="rounded-2xl border border-border bg-card p-6 print:border-0 print:p-0">
            <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-4">
              <div>
                <p className="text-lg font-bold">Invoice<span className="text-primary">IQ</span> · {biz!.name}</p>
                <p className="text-sm text-muted-foreground">Monthly report for {monthName(month)}</p>
              </div>
              <p className="text-xs text-muted-foreground">Made on {niceDate(isoDate(today))} {today.getFullYear()}, from records you confirmed</p>
            </header>
            <div className="mt-5 grid grid-cols-3 gap-3">
              <Stat label={L.in} value={formatPkr(r.sales)} tone="text-primary" />
              <Stat label={L.out} value={formatPkr(r.expenses)} />
              <Stat label={r.profit < 0 ? (personal ? "Overspent" : "Loss") : personal ? "Saved" : "Profit"} value={formatPkr(Math.abs(r.profit))} tone={r.profit < 0 ? "text-destructive" : ""} />
            </div>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 print:grid-cols-2">
              <Table title={`${L.out} by category`} rows={r.categories.map((c) => [c.category, formatPkr(c.total)])} empty="No spending this month." />
              <Table title={L.who} rows={r.customers.map((c) => [c.name, formatPkr(c.total)])} empty={`No ${L.in.toLowerCase()} this month.`} />
              <Table title={personal ? "Where you spent most" : "Top vendors"} rows={r.vendors.map((v) => [v.name, formatPkr(v.total)])} empty="No payments this month." />
              <Table title="Unpaid bills due" rows={r.due.map((b) => [`${b.vendor ?? "Bill"} · ${niceDate(b.due_date!)}`, formatPkr(b.total)])} empty="No unpaid bills due." />
            </div>
          </article>
        )}
      </main>
    </div>
  );
}

function Stat({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl bg-muted/60 p-3 print:border print:border-border">
      <p className="text-xs text-muted-foreground sm:text-sm">{label}</p>
      <p className={`mt-1 text-lg font-bold sm:text-2xl ${tone}`}>{value}</p>
    </div>
  );
}

function Table({ title, rows, empty }: { title: string; rows: string[][]; empty: string }) {
  return (
    <section>
      <h2 className="text-sm font-semibold">{title}</h2>
      {rows.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">{empty}</p> : (
        <table className="mt-2 w-full text-sm"><tbody>
          {rows.map(([a, b], i) => <tr key={i} className="border-b border-border last:border-0"><td className="py-1.5 pr-3">{a}</td><td className="py-1.5 text-right font-medium">{b}</td></tr>)}
        </tbody></table>
      )}
    </section>
  );
}
