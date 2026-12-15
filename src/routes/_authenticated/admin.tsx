import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Lock } from "lucide-react";
import { WorkspaceHeader } from "@/components/workspace-header";
import { supabase } from "@/lib/supabase";
import { loadIsAdmin } from "@/lib/workspace";
import { formatPkr } from "@/lib/settings";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin — InvoiceIQ" },
      { name: "description", content: "InvoiceIQ admin overview." },
      { property: "og:title", content: "Admin — InvoiceIQ" },
      { property: "og:description", content: "InvoiceIQ admin overview." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

type OverviewRow = {
  biz_id: string; biz_name: string; account_type: string; plan: string; owner_email: string;
  signed_up: string; used_this_month: number; runs: number; failed: number; cost_pkr: number;
};
type HelpMessage = { id: string; email: string | null; topic: string; message: string; status: string; created_at: string };
type FailedRun = { run_id: string; business_name: string; workflow: string; error: string; ran_at: string };

async function loadAdmin() {
  const [overview, failed, help] = await Promise.all([
    supabase.rpc("admin_overview"),
    supabase.rpc("admin_failed_runs", { p_limit: 50 }),
    supabase.from("support_messages").select("id, email, topic, message, status, created_at").order("created_at", { ascending: false }).limit(100),
  ]);
  if (overview.error) throw overview.error;
  if (failed.error) throw failed.error;
  return {
    overview: (overview.data ?? []) as OverviewRow[],
    failed: (failed.data ?? []) as FailedRun[],
    // The help table may not exist yet; the rest of the page still works.
    help: help.error ? null : ((help.data ?? []) as HelpMessage[]),
  };
}

const th = "px-3 py-2 text-left font-medium text-muted-foreground";
const td = "px-3 py-2";

function AdminPage() {
  const admin = useQuery({ queryKey: ["is-admin"], queryFn: loadIsAdmin, staleTime: 5 * 60_000 });
  const data = useQuery({ queryKey: ["admin"], queryFn: loadAdmin, enabled: admin.data === true });
  const rows = data.data?.overview ?? [];
  const totals = rows.reduce((t, r) => ({ runs: t.runs + Number(r.runs ?? 0), failed: t.failed + Number(r.failed ?? 0), cost: t.cost + Number(r.cost_pkr ?? 0) }), { runs: 0, failed: 0, cost: 0 });

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <WorkspaceHeader />
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-5">
        <p className="text-sm font-medium text-primary">Admin</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">All accounts</h1>

        {admin.isPending ? (
          <div className="mt-6 h-48 animate-pulse rounded-2xl bg-muted" aria-label="Loading" />
        ) : !admin.data ? (
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-border bg-card p-6">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
            <p>Only admins can see this.</p>
          </div>
        ) : data.isPending ? (
          <div className="mt-6 h-48 animate-pulse rounded-2xl bg-muted" aria-label="Loading" />
        ) : data.isError ? (
          <p className="mt-6 rounded-xl border border-destructive p-5 text-destructive">We couldn't load the admin data: {(data.error as Error).message}</p>
        ) : (
          <>
            <div className="mt-6 grid gap-3 sm:grid-cols-4">
              <Stat label="Accounts" value={String(rows.length)} />
              <Stat label="AI runs" value={String(totals.runs)} />
              <Stat label="Failed runs" value={String(totals.failed)} />
              <Stat label="Total AI cost" value={formatPkr(totals.cost)} />
            </div>

            <section className="mt-8">
              <h2 className="text-lg font-semibold">Businesses</h2>
              <div className="mt-3 overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="bg-muted/50"><tr>
                    <th className={th}>Name</th><th className={th}>Type</th><th className={th}>Plan</th><th className={th}>Owner</th>
                    <th className={`${th} text-right`}>Reads this month</th><th className={`${th} text-right`}>AI runs</th>
                    <th className={`${th} text-right`}>Failed</th><th className={`${th} text-right`}>Cost</th>
                  </tr></thead>
                  <tbody className="divide-y divide-border">
                    {rows.map((r) => (
                      <tr key={r.biz_id}>
                        <td className={`${td} font-medium`}>{r.biz_name}</td>
                        <td className={td}>{r.account_type === "personal" ? "Student" : "Business"}</td>
                        <td className={td}>{r.plan}</td>
                        <td className={`${td} text-muted-foreground`}>{r.owner_email}</td>
                        <td className={`${td} text-right`}>{r.used_this_month}</td>
                        <td className={`${td} text-right`}>{r.runs}</td>
                        <td className={`${td} text-right ${Number(r.failed) > 0 ? "text-destructive" : ""}`}>{r.failed}</td>
                        <td className={`${td} text-right`}>{formatPkr(Number(r.cost_pkr ?? 0))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <HelpInbox messages={data.data.help} />

            <section className="mt-8">
              <h2 className="text-lg font-semibold">Failed AI runs</h2>
              {data.data.failed.length === 0 ? (
                <p className="mt-3 rounded-xl border border-border p-5 text-sm text-muted-foreground">No failed runs.</p>
              ) : (
                <div className="mt-3 overflow-x-auto rounded-xl border border-border">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead className="bg-muted/50"><tr>
                      <th className={th}>Time</th><th className={th}>Account</th><th className={th}>Workflow</th><th className={th}>Error</th>
                    </tr></thead>
                    <tbody className="divide-y divide-border">
                      {data.data.failed.map((f) => (
                        <tr key={f.run_id}>
                          <td className={`${td} whitespace-nowrap`}>{new Date(f.ran_at).toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" })}</td>
                          <td className={td}>{f.business_name ?? "—"}</td>
                          <td className={td}>{f.workflow}</td>
                          <td className={`${td} text-destructive`}>{f.error}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function HelpInbox({ messages }: { messages: HelpMessage[] | null }) {
  const qc = useQueryClient();
  const close = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("support_messages").update({ status: "done" }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Marked as done"); return qc.invalidateQueries({ queryKey: ["admin"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const open = (messages ?? []).filter((m) => m.status === "open");
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">Help messages {messages && <span className="text-muted-foreground">({open.length} open)</span>}</h2>
      {messages === null ? (
        <p className="mt-3 rounded-xl border border-border p-5 text-sm text-muted-foreground">Help messages aren't switched on yet (the support_messages table is missing).</p>
      ) : messages.length === 0 ? (
        <p className="mt-3 rounded-xl border border-border p-5 text-sm text-muted-foreground">No help messages yet.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {messages.map((m) => (
            <li key={m.id} className={`rounded-xl border border-border p-4 ${m.status === "done" ? "opacity-60" : ""}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-medium">{m.topic}</span>
                <span className="text-muted-foreground">{new Date(m.created_at).toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" })}</span>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm">{m.message}</p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                {m.email && <a href={`mailto:${m.email}?subject=${encodeURIComponent(`InvoiceIQ help: ${m.topic}`)}`} className="font-medium text-primary hover:underline">Reply to {m.email}</a>}
                {m.status === "open"
                  ? <button onClick={() => close.mutate(m.id)} disabled={close.isPending} className="rounded-md border border-border px-3 py-1.5 hover:bg-muted disabled:opacity-60">Mark as done</button>
                  : <span className="text-muted-foreground">Done</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
    </div>
  );
}
