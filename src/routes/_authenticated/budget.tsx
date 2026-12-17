import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { WorkspaceHeader } from "@/components/workspace-header";
import { GoalsCard, Meter } from "@/components/home-dashboard";
import { useWorkspace } from "@/lib/workspace";
import { loadHomeData } from "@/lib/home-data";
import { supabase } from "@/lib/supabase";
import { formatPkr, isOwner } from "@/lib/settings";
import { isoDate, spendByCategory } from "@/lib/insights";

export const Route = createFileRoute("/_authenticated/budget")({
  head: () => ({
    meta: [
      { title: "Budget and goals — InvoiceIQ" },
      { name: "description", content: "Your monthly budget and savings goals." },
      { property: "og:title", content: "Budget and goals — InvoiceIQ" },
      { property: "og:description", content: "Your monthly budget and savings goals." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: BudgetPage,
});

const card = "rounded-2xl border border-border bg-card p-5";

function BudgetPage() {
  const w = useWorkspace();
  const biz = w.data?.business;
  const q = useQuery({ queryKey: ["home", biz?.id], queryFn: () => loadHomeData(biz!.id, biz!.plan), enabled: Boolean(biz) });
  const month = isoDate(new Date()).slice(0, 7);

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <WorkspaceHeader />
      <main className="mx-auto max-w-5xl space-y-5 px-4 pb-24 pt-6 sm:px-5">
        <div>
          <p className="text-sm font-medium text-primary">Budget and goals</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Stay on track this month</h1>
        </div>
        {w.isPending || q.isPending ? (
          <div className="grid gap-4 md:grid-cols-2"><div className="h-64 animate-pulse rounded-2xl bg-muted" aria-label="Loading" /><div className="h-64 animate-pulse rounded-2xl bg-muted" /></div>
        ) : w.isError || q.isError || !w.data ? (
          <p className="rounded-xl border border-destructive p-5 text-destructive">We couldn't load your budget. Please refresh.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <BudgetCard budget={biz!.monthly_budget ? Number(biz!.monthly_budget) : null} cats={spendByCategory(q.data.txns, q.data.bills, month)}
              businessId={biz!.id} canEdit={isOwner(w.data.membership.role)} />
            <GoalsCard workspace={w.data} goals={q.data.goals} />
          </div>
        )}
      </main>
    </div>
  );
}

function BudgetCard({ budget, cats, businessId, canEdit }: { budget: number | null; cats: { category: string; total: number }[]; businessId: string; canEdit: boolean }) {
  const qc = useQueryClient();
  const spent = cats.reduce((s, c) => s + c.total, 0);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(budget ? String(budget) : "");
  const save = useMutation({
    mutationFn: async () => {
      const n = Number(value);
      if (!(n > 0)) throw new Error("Enter your monthly budget in rupees.");
      const { error } = await supabase.from("businesses").update({ monthly_budget: n }).eq("id", businessId);
      if (error) throw error;
    },
    onSuccess: () => { setEditing(false); toast.success("Budget saved"); return qc.invalidateQueries({ queryKey: ["workspace"] }); },
  });
  return (
    <section className={card}>
      <h2 className="text-lg font-semibold">Budget this month</h2>
      {budget ? (
        <>
          <p className="mt-2 text-sm"><span className="text-2xl font-bold">{formatPkr(spent)}</span> <span className="text-muted-foreground">of {formatPkr(budget)}</span></p>
          <Meter value={spent} max={budget} />
          <p className={`mt-2 text-sm ${spent > budget ? "font-medium text-review" : "text-muted-foreground"}`}>
            {spent > budget ? `${formatPkr(spent - budget)} over budget` : `${formatPkr(budget - spent)} left`}
          </p>
        </>
      ) : <p className="mt-2 text-sm text-muted-foreground">No monthly budget set yet.</p>}
      {canEdit && (editing ? (
        <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <label className="sr-only" htmlFor="budget">Monthly budget (Rs)</label>
          <input id="budget" type="number" min={1} inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Rs"
            className="w-40 rounded-md border border-input bg-background px-3 py-2 text-sm focus:ring-2 focus:ring-ring" />
          <button disabled={save.isPending} className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60">{save.isPending ? "Saving…" : "Save"}</button>
          <button type="button" onClick={() => setEditing(false)} className="rounded-md border border-border px-3 py-2 text-sm">Cancel</button>
          {save.isError && <p className="w-full text-sm text-destructive">{(save.error as Error).message}</p>}
        </form>
      ) : (
        <button onClick={() => setEditing(true)} className="mt-3 text-sm font-medium text-primary hover:underline">{budget ? "Change budget" : "Set a monthly budget"}</button>
      ))}
      <h3 className="mt-5 text-sm font-semibold">By category</h3>
      {cats.length === 0 ? (
        <div className="mt-2 text-sm text-muted-foreground">Nothing spent yet this month. <Link to="/upload" className="font-medium text-primary underline">Add a bill</Link></div>
      ) : (
        <ul className="mt-2 space-y-2 text-sm">
          {cats.map((c) => (
            <li key={c.category}>
              <div className="flex justify-between gap-3"><span>{c.category}</span><span className="font-medium">{formatPkr(c.total)}</span></div>
              <Meter value={c.total} max={budget ?? spent} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
