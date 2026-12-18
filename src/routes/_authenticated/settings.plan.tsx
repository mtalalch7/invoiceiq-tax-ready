import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Check } from "lucide-react";
import { SettingsLayout } from "@/components/settings-layout";
import { supabase } from "@/lib/supabase";
import type { Workspace } from "@/lib/workspace";
import { accountTypeLabel, formatPkr, isSeasonPass, plansForAccount, readsUsedThisMonth, sortPlans, type Plan } from "@/lib/settings";

export const Route = createFileRoute("/_authenticated/settings/plan")({
  head: () => ({
    meta: [
      { title: "Plan — InvoiceIQ" },
      { name: "description", content: "Your InvoiceIQ plan and usage." },
      { property: "og:title", content: "Plan — InvoiceIQ" },
      { property: "og:description", content: "Your InvoiceIQ plan and usage." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PlanPage,
});

async function loadPlans(): Promise<Plan[]> {
  const { data, error } = await supabase
    .from("plans")
    .select("id, label, price_pkr, monthly_reads, bank_emails, export_excel, invite_roles");
  if (error) throw error;
  return sortPlans((data ?? []) as Plan[]);
}

function PlanPage() {
  return (
    <SettingsLayout title="Plan" intro="Pick the plan that fits. Upgrades are in test mode, so nothing is charged." ownerOnly>
      {(w) => <PlanCards workspace={w} />}
    </SettingsLayout>
  );
}

function PlanCards({ workspace }: { workspace: Workspace }) {
  const qc = useQueryClient();
  const plans = useQuery({ queryKey: ["plans"], queryFn: loadPlans });
  const [error, setError] = useState<string | null>(null);
  const { business } = workspace;
  const current = plans.data?.find((p) => p.id === business.plan);
  const offered = plansForAccount(plans.data ?? [], business.account_type);
  const used = readsUsedThisMonth(business.month_usage, business.usage_month);

  const change = useMutation({
    mutationFn: async (planId: string) => {
      const { error: e } = await supabase.rpc("set_plan", { p_business: business.id, p_plan: planId });
      if (e) throw e;
    },
    onMutate: () => setError(null),
    onError: (e: Error) => setError(e.message || "We couldn't change your plan. Please try again."),
    onSuccess: () => { toast.success("Plan updated"); return qc.invalidateQueries(); },
  });

  if (plans.isPending) return <div className="h-48 animate-pulse rounded-2xl bg-muted" aria-label="Loading plans" />;
  if (plans.isError) return <p className="rounded-xl border border-destructive p-5 text-destructive">We couldn't load the plans. Please refresh.</p>;

  const limit = current?.monthly_reads ?? 0;
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;

  return (
    <div>
      <section className="rounded-2xl border border-border bg-card p-5">
        <p className="text-sm text-muted-foreground">Current plan</p>
        <p className="mt-1 text-xl font-semibold">{current?.label ?? business.plan}</p>
        <p className="text-sm text-muted-foreground">{accountTypeLabel(business.account_type)}</p>
        <p className="mt-3 text-sm">
          <span className="font-medium">{used} of {limit} reads</span>
          <span className="text-muted-foreground"> used this month</span>
        </p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={used} aria-valuemin={0} aria-valuemax={limit}>
          <div className={`h-full rounded-full ${pct >= 90 ? "bg-review" : "bg-primary"}`} style={{ width: `${pct}%` }} />
        </div>
      </section>

      {error && <p className="mt-4 rounded-md border border-destructive p-3 text-sm text-destructive">{error}</p>}

      <div className={`mt-6 grid gap-4 ${offered.length >= 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        {offered.map((p) => {
          const isCurrent = p.id === business.plan;
          const busy = change.isPending && change.variables === p.id;
          return (
            <div key={p.id} className={`flex flex-col rounded-2xl border p-5 ${isCurrent ? "border-primary bg-accent" : "border-border bg-card"}`}>
              <h2 className="text-lg font-semibold">{p.label}</h2>
              <p className="mt-2"><span className="text-2xl font-bold">{formatPkr(p.price_pkr ?? 0)}</span><span className="text-muted-foreground">{isSeasonPass(p.id) ? " once, June to September" : " / month"}</span></p>
              {isSeasonPass(p.id) && <p className="mt-1 text-xs text-muted-foreground">Only need it at tax time? Everything in Student for the tax season, paid once.</p>}
              <p className="mt-1 text-sm font-medium text-primary">{p.monthly_reads} reads a month</p>
              <ul className="mt-4 flex-1 space-y-1.5 text-sm">
                <Feature on>Bills and receipts</Feature>
                <Feature on={p.bank_emails}>Bank emails</Feature>
                <Feature on={p.export_excel}>Excel export</Feature>
                <Feature on={p.invite_roles.length > 0}>Team roles</Feature>
              </ul>
              {isCurrent ? (
                <p className="mt-5 rounded-md border border-primary py-2 text-center text-sm font-medium text-primary">Your plan</p>
              ) : (
                <button
                  onClick={() => change.mutate(p.id)}
                  disabled={change.isPending}
                  className="mt-5 rounded-md bg-primary py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                >
                  {busy ? "Switching…" : (p.price_pkr ?? 0) < (current?.price_pkr ?? 0) ? "Switch to this plan" : "Upgrade"}
                </button>
              )}
              {!isCurrent && <p className="mt-2 text-center text-xs text-muted-foreground">Test mode, no charge</p>}
            </div>
          );
        })}
      </div>
      {business.account_type === "personal" && !offered.some((p) => isSeasonPass(p.id)) && (
        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-dashed border-primary bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">Only need it at tax time?</p>
            <h2 className="mt-1 text-lg font-semibold">Tax season pass: Rs 1,500 once</h2>
            <p className="mt-1 text-sm text-muted-foreground">Everything in Student from June to September, paid once instead of every month. In test mode the pass switches you to Student, with no charge.</p>
          </div>
          {business.plan === "student" ? (
            <p className="shrink-0 rounded-md border border-primary px-4 py-2 text-center text-sm font-medium text-primary">You have Student</p>
          ) : (
            <button onClick={() => change.mutate("student")} disabled={change.isPending}
              className="shrink-0 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
              {change.isPending && change.variables === "student" ? "Switching…" : "Get the pass"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Feature({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <li className={`flex items-center gap-2 ${on ? "" : "text-muted-foreground line-through"}`}>
      <Check className={`h-4 w-4 shrink-0 ${on ? "text-primary" : "opacity-0"}`} aria-hidden />
      {children}
    </li>
  );
}
