import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { CircleHelp, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useWorkspace } from "@/lib/workspace";
import { markTourSeen, setTourStep, shouldOfferTour, tourSteps, useTourStep } from "@/lib/tour";

const btn = "rounded-md px-4 py-2 text-sm font-medium";

/** Home: the "want a tour?" question after sign-up, plus a link to start the tour again. */
export function WelcomeTour() {
  const [offer, setOffer] = useState(false);
  useEffect(() => { if (shouldOfferTour()) setOffer(true); }, []);

  function decline() { markTourSeen(); setOffer(false); }
  function start() { setOffer(false); setTourStep(0); }

  return (
    <>
      <p className="text-sm text-muted-foreground">
        Stuck?{" "}
        <button type="button" onClick={start} className="font-medium text-primary hover:underline">Take the tour</button>
      </p>
      <Dialog open={offer} onOpenChange={(o) => { if (!o) decline(); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Welcome to InvoiceIQ</DialogTitle>
            <DialogDescription>Want us to walk you through the site? It takes about a minute, page by page.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <button type="button" onClick={decline} className={`${btn} border border-border hover:bg-muted`}>Dive right in</button>
            <button type="button" onClick={start} className={`${btn} bg-primary text-primary-foreground hover:bg-primary/90`}>Yes, show me around</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Floating guide shown on every signed-in page while the tour runs; Next moves to the next page. */
export function TourGuide() {
  const step = useTourStep();
  const ws = useWorkspace();
  const navigate = useNavigate();
  const pathname = useLocation({ select: (l) => l.pathname });
  const [finished, setFinished] = useState(false);
  const goodLuck = (
    <Dialog open={finished} onOpenChange={(o) => { if (!o) setFinished(false); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>You're all set. Good luck! 🎉</DialogTitle>
          <DialogDescription>
            That's the whole tour. A great first step is to upload one bill or receipt. If you ever get stuck, press the Help button or take the tour again from Home. We're glad you're here.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <button type="button" onClick={() => setFinished(false)} className={`${btn} border border-border hover:bg-muted`}>Close</button>
          <button type="button" onClick={() => { setFinished(false); navigate({ to: "/upload" }); }} className={`${btn} bg-primary text-primary-foreground hover:bg-primary/90`}>Upload my first bill</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
  if (step === null || !ws.data) return goodLuck;

  const steps = tourSteps(ws.data.business.account_type === "personal" ? "personal" : "business", ws.data.membership.role);
  const current = steps[Math.min(step, steps.length - 1)];
  if (!current) return null;
  const last = step >= steps.length - 1;
  const here = pathname === current.path;

  function go(i: number) {
    const target = steps[i];
    if (!target) return;
    setTourStep(i);
    navigate({ to: target.path });
  }

  return (
    <div role="dialog" aria-label="Site tour" className="fixed inset-x-3 bottom-20 z-50 rounded-2xl border-2 border-primary bg-card p-5 shadow-xl sm:inset-x-auto sm:right-6 lg:bottom-6 sm:w-96">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-primary">Tour · step {Math.min(step, steps.length - 1) + 1} of {steps.length}</p>
        <button type="button" onClick={() => markTourSeen()} aria-label="End tour" className="text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
      </div>
      <h2 className="mt-1 text-lg font-semibold">{current.title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{current.body}</p>
      <div className="mt-4 flex items-center justify-between gap-2">
        <button type="button" onClick={() => markTourSeen()} className="text-sm text-muted-foreground hover:underline">End tour</button>
        <div className="flex gap-2">
          {!here ? (
            <button type="button" onClick={() => go(step)} className={`${btn} bg-primary text-primary-foreground hover:bg-primary/90`}>Back to the tour</button>
          ) : (
            <>
              {step > 0 && <button type="button" onClick={() => go(step - 1)} className={`${btn} border border-border hover:bg-muted`}>Back</button>}
              {last
                ? <button type="button" onClick={() => { markTourSeen(); setFinished(true); }} className={`${btn} bg-primary text-primary-foreground hover:bg-primary/90`}>Finish</button>
                : <button type="button" onClick={() => go(step + 1)} className={`${btn} bg-primary text-primary-foreground hover:bg-primary/90`}>Next: {steps[step + 1]?.nav ?? "Home"}</button>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Extra classes for a menu item the tour is pointing at. */
export function useTourHighlight() {
  const step = useTourStep();
  const ws = useWorkspace();
  if (step === null || !ws.data) return (_label: string) => "";
  const steps = tourSteps(ws.data.business.account_type === "personal" ? "personal" : "business", ws.data.membership.role);
  const cur = steps[Math.min(step, steps.length - 1)];
  return (label: string) =>
    label === cur?.nav || (label === "Settings" && cur?.path.startsWith("/settings")) ? " ring-2 ring-primary ring-offset-2" : "";
}

/** Round "?" button in the bottom-left corner of every signed-in page; opens the Help page. Hidden while the tour runs. */
export function HelpButton() {
  const step = useTourStep();
  const pathname = useLocation({ select: (l) => l.pathname });
  if (step !== null || pathname === "/help") return null;
  return (
    <Link
      to="/help"
      aria-label="Help"
      title="Need help? Message the InvoiceIQ team"
      className="group fixed bottom-20 right-4 z-40 flex h-12 items-center gap-2 rounded-full bg-primary px-3.5 text-primary-foreground shadow-lg ring-4 ring-primary/15 transition-all hover:-translate-y-0.5 hover:shadow-xl lg:bottom-6 lg:left-6 lg:right-auto"
    >
      <CircleHelp className="h-5 w-5" aria-hidden />
      <span className="hidden text-sm font-medium sm:inline">Help</span>
    </Link>
  );
}
