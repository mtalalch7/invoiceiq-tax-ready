import { useEffect, useState } from "react";
import { Check, LoaderCircle, Scissors, Sparkles, Trash2, Zap } from "lucide-react";
import { finishTourAction, tourSteps, useTourStep } from "@/lib/tour";
import { useWorkspace } from "@/lib/workspace";

/** The four example bills for the practice upload. Nothing here touches the server. */
const EXAMPLES = [
  { img: "/tour/samples/1.webp", name: "AL-MADINA FABRICS", total: "Rs 80,000", kind: "Split", note: "Rs 30,000 paid · Rs 50,000 to pay" },
  { img: "/tour/samples/2.webp", name: "HAMID PACKAGING CO.", total: "Rs 35,400", kind: "To pay", note: "Due 31 Dec" },
  { img: "/tour/samples/3.webp", name: "Rehman Stationers", total: "Rs 9,971", kind: "Paid", note: "Paid in cash" },
  { img: "/tour/samples/4.webp", name: "Hassan Traders", total: "Rs 42,000", kind: "Money in", note: "A client paid you" },
] as const;

/** Which practice step the tour is on, if any. */
type Phase = "practice-add" | "practice-read" | "practice-result" | "practice-delete" | "practice-confirm";
const PHASES: string[] = ["practice-add", "practice-read", "practice-result", "practice-delete", "practice-confirm"];

function usePracticeStep(): Phase | null {
  const step = useTourStep();
  const ws = useWorkspace();
  if (step === null || !ws.data) return null;
  const steps = tourSteps(ws.data.business.account_type === "personal" ? "personal" : "business", ws.data.membership.role);
  const id = steps[Math.min(step, steps.length - 1)]?.id;
  return id && PHASES.includes(id) ? (id as Phase) : null;
}

/** Practice upload shown inside "Upload straight to InvoiceIQ" while the tour is on it. */
export function TourPractice() {
  const phase = usePracticeStep();
  const [read, setRead] = useState(0); // how many example bills have been "read" so far
  const [reading, setReading] = useState(false);
  const [deleted, setDeleted] = useState(false);

  useEffect(() => {
    if (!reading) return;
    if (read >= EXAMPLES.length) { setReading(false); window.setTimeout(() => finishTourAction("practice-read"), 500); return; }
    const t = window.setTimeout(() => setRead((n) => n + 1), 650);
    return () => window.clearTimeout(t);
  }, [reading, read]);

  if (!phase) return null;
  const done = phase !== "practice-add" && phase !== "practice-read";
  const asking = phase === "practice-confirm" && !deleted;
  return (
    <div className="mt-4 rounded-xl border border-dashed border-primary/50 bg-accent/40 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary">Practice · example bills, nothing is saved</p>
      {phase === "practice-add" ? (
        <button type="button" data-tour="practice-add" onClick={() => { setRead(0); setReading(false); }}
          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-md border border-primary bg-background px-4 py-3 font-medium text-primary hover:bg-accent">
          <Sparkles className="h-4 w-4" aria-hidden /> Add 4 example bills
        </button>
      ) : !done ? (
        <>
          <ul className="mt-3 grid grid-cols-4 gap-2" aria-label="Example bills in the tray">
            {EXAMPLES.map((e, i) => (
              <li key={e.img} className="relative overflow-hidden rounded-md border border-border bg-white">
                <img src={e.img} alt={`Example bill from ${e.name}`} className="h-20 w-full object-cover object-top" />
                <span className={`absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 py-0.5 text-[10px] font-semibold ${i < read ? "bg-primary text-primary-foreground" : reading ? "bg-muted text-muted-foreground" : "hidden"}`}>
                  {i < read ? <><Check className="h-3 w-3" aria-hidden /> {e.kind}</> : <><LoaderCircle className="h-3 w-3 animate-spin" aria-hidden /> Reading</>}
                </span>
              </li>
            ))}
          </ul>
          <button type="button" data-tour="practice-read" disabled={reading} onClick={() => { setRead(0); setReading(true); }}
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-5 py-3 font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-80">
            {reading ? <><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> Reading {Math.min(read + 1, 4)} of 4…</> : <><Zap className="h-4 w-4" aria-hidden /> Read 4</>}
          </button>
        </>
      ) : (
        <div data-tour="practice-result" className="mt-3">
          <p className="text-sm font-medium">{deleted ? "3 left. The example was deleted." : "All 4 read and sorted."}</p>
          <ul className="mt-2 space-y-2">
            {EXAMPLES.filter((e) => !(deleted && e.kind === "Money in")).map((e) => (
              <li key={e.img} className="rounded-lg border border-border bg-background p-2">
               <div className="flex items-center gap-3">
                <img src={e.img} alt="" className="h-10 w-8 shrink-0 rounded border border-border bg-white object-cover object-top" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{e.name} · {e.total}</p>
                  <p className="truncate text-xs text-muted-foreground">{e.kind === "Split" && <Scissors className="mr-1 inline h-3 w-3" aria-hidden />}{e.note}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${e.kind === "Split" || e.kind === "To pay" ? "bg-review-soft text-review" : "bg-accent text-accent-foreground"}`}>{e.kind}</span>
                {phase !== "practice-result" && (
                  <button type="button" aria-label={`Delete ${e.name}`} data-tour={e.kind === "Money in" ? "practice-delete" : undefined}
                    className="shrink-0 rounded-md border border-destructive/40 p-1.5 text-destructive hover:bg-destructive/10">
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                )}
               </div>
                {asking && e.kind === "Money in" && (
                  <div data-tour="practice-confirm" className="mt-2 rounded-lg border border-destructive/40 bg-destructive/5 p-2" role="alertdialog" aria-label="Are you sure?">
                    <p className="text-sm font-medium">Are you sure?</p>
                    <p className="text-xs text-muted-foreground">It comes out of your records. This can't be undone.</p>
                    <div className="mt-2 flex gap-2">
                      <button type="button" onClick={() => setDeleted(true)} className="rounded-md bg-destructive px-3 py-1.5 text-xs font-medium text-destructive-foreground">Yes, delete</button>
                      <span className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground">Cancel</span>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
