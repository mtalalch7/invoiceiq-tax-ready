import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Lock } from "lucide-react";
import type { Workspace } from "@/lib/workspace";
import { exportLocked } from "@/lib/records";
import { currentTaxYear, taxYearLabel } from "@/lib/statements";
import { DownloadButton, FilerDocuments, ReadinessCard, StatementMonths, loadTaxYear } from "@/components/tax-file";

/** The tax filer's Home: a clean, read-only view of the client's tax year. */
export function ClientFile({ workspace }: { workspace: Workspace }) {
  const today = new Date();
  const thisYear = currentTaxYear(today);
  const [ty, setTy] = useState(thisYear);
  const { business } = workspace;
  const q = useQuery({ queryKey: ["tax-year", business.id, ty], queryFn: () => loadTaxYear(business.id, ty) });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-primary">Client file · read only</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">{business.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Everything your client has shared with you for the tax year.</p>
        </div>
        <label className="text-sm font-medium">Tax year
          <select className="mt-1 block rounded-md border border-input bg-background px-3 py-2 text-sm" value={ty} onChange={(e) => setTy(Number(e.target.value))}>
            {[thisYear, thisYear - 1, thisYear - 2].map((y) => <option key={y} value={y}>{taxYearLabel(y)}</option>)}
          </select>
        </label>
      </div>
      {q.isPending ? (
        <div className="space-y-4"><div className="h-48 animate-pulse rounded-2xl bg-muted" aria-label="Loading" /><div className="h-32 animate-pulse rounded-2xl bg-muted" /></div>
      ) : q.isError ? (
        <p className="rounded-xl border border-destructive p-5 text-destructive">We couldn't load this client's file. Please refresh.</p>
      ) : (
        <>
          <ReadinessCard workspace={workspace} ty={ty} data={q.data} today={today} fix={false} />
          <StatementMonths ty={ty} data={q.data} today={today} />
          <FilerDocuments workspace={workspace} ty={ty} readOnly />
          <section className="rounded-2xl border border-border bg-card p-5">
            <h2 className="text-lg font-semibold">Records as Excel</h2>
            <p className="mt-1 text-sm text-muted-foreground">All confirmed bills and bank transactions for {taxYearLabel(ty)}, with tax categories.</p>
            <div className="mt-3">
              {exportLocked(business.plan)
                ? <p className="flex items-center gap-2 text-sm"><Lock className="h-4 w-4 text-muted-foreground" aria-hidden />Your client's plan doesn't include the Excel download yet.</p>
                : <DownloadButton ty={ty} bills={q.data.bills} txns={q.data.txns} />}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
