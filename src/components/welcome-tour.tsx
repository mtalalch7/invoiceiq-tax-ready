import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { markTourSeen, shouldOfferTour, tourSteps } from "@/lib/tour";

type Props = { accountType: "business" | "personal"; owner: boolean };

/** Offers new accounts a short tour; "Take the tour" on Home opens it again any time. */
export function WelcomeTour({ accountType, owner }: Props) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(-1); // -1 = the "want a tour?" question
  const steps = tourSteps(accountType, owner);

  useEffect(() => {
    if (shouldOfferTour()) { setStep(-1); setOpen(true); }
  }, []);

  function close() { markTourSeen(); setOpen(false); }
  function start() { setStep(0); setOpen(true); }

  const current = step >= 0 ? steps[step] : null;
  const last = step === steps.length - 1;
  const btn = "rounded-md px-4 py-2 text-sm font-medium";

  return (
    <>
      <button type="button" onClick={start} className="text-sm font-medium text-primary hover:underline">
        Take the tour
      </button>
      <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
        <DialogContent className="sm:max-w-md">
          {!current ? (
            <>
              <DialogHeader>
                <DialogTitle>Welcome to InvoiceIQ</DialogTitle>
                <DialogDescription>Want a one-minute tour of where things are?</DialogDescription>
              </DialogHeader>
              <DialogFooter className="gap-2">
                <button type="button" onClick={close} className={`${btn} border border-border hover:bg-muted`}>Dive right in</button>
                <button type="button" onClick={() => setStep(0)} className={`${btn} bg-primary text-primary-foreground hover:bg-primary/90`}>Yes, show me</button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>{current.title}</DialogTitle>
                <DialogDescription>{current.body}</DialogDescription>
              </DialogHeader>
              <p className="text-sm">
                Find it here: <span className="font-medium">{current.where}</span>{" "}
                <Link to={current.to} onClick={close} className="text-primary hover:underline">(go there now)</Link>
              </p>
              <p className="text-xs text-muted-foreground">Step {step + 1} of {steps.length}</p>
              <DialogFooter className="gap-2">
                {step > 0 && <button type="button" onClick={() => setStep(step - 1)} className={`${btn} border border-border hover:bg-muted`}>Back</button>}
                {last ? (
                  owner
                    ? <Link to="/settings/plan" onClick={close} className={`${btn} bg-primary text-center text-primary-foreground hover:bg-primary/90`}>See plans</Link>
                    : <button type="button" onClick={close} className={`${btn} bg-primary text-primary-foreground hover:bg-primary/90`}>Done</button>
                ) : (
                  <button type="button" onClick={() => setStep(step + 1)} className={`${btn} bg-primary text-primary-foreground hover:bg-primary/90`}>Next</button>
                )}
              </DialogFooter>
              {last && owner && <button type="button" onClick={close} className="text-sm text-muted-foreground hover:underline">Maybe later</button>}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
