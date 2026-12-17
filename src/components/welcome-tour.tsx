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
      <p className="text-sm text-muted-foreground" data-tour="tour-link">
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

type Box = { top: number; left: number; width: number; height: number };

/** Find the visible element for a step target: a data-tour value, or "nav:<Label>" for a menu item. */
function findTarget(target: string | null): HTMLElement | null {
  if (!target || typeof document === "undefined") return null;
  const visible = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  if (target.startsWith("nav:")) {
    const label = target.slice(4);
    const all = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour-nav="${label}"]`));
    // On phones the page links live in the ☰ menu, so point at the menu button instead.
    // Items under "More" on desktop point at the More button.
    return all.find(visible)
      ?? Array.from(document.querySelectorAll<HTMLElement>('[data-tour-nav="More"]')).find(visible)
      ?? Array.from(document.querySelectorAll<HTMLElement>('[data-tour-nav="Menu"]')).find(visible) ?? null;
  }
  return Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`)).find(visible) ?? null;
}

/** Keep the spotlight on the target as the page loads, scrolls or resizes. */
function useTargetBox(target: string | null, active: boolean): Box | null {
  const [box, setBox] = useState<Box | null>(null);
  useEffect(() => {
    if (!active) { setBox(null); return; }
    let scrolled = false;
    const tick = () => {
      const el = findTarget(target);
      if (!el) { setBox(null); return; }
      if (!scrolled) { scrolled = true; el.scrollIntoView({ block: "center", behavior: "smooth" }); }
      const r = el.getBoundingClientRect();
      setBox((b) => (b && b.top === r.top && b.left === r.left && b.width === r.width && b.height === r.height ? b : { top: r.top, left: r.left, width: r.width, height: r.height }));
    };
    tick();
    const id = window.setInterval(tick, 120);
    return () => window.clearInterval(id);
  }, [target, active]);
  return box;
}

const PAD = 8;
const CARD_W = 340;

/** A hand-drawn style curly arrow from the card to the highlighted element. */
function CurlyArrow({ from, to }: { from: { x: number; y: number }; to: { x: number; y: number } }) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len; const ny = dx / len; // perpendicular, for the curl
  const bend = Math.min(90, len * 0.45);
  const c1 = { x: from.x + dx * 0.15 + nx * bend, y: from.y + dy * 0.15 + ny * bend };
  const c2 = { x: from.x + dx * 0.85 - nx * bend * 0.6, y: from.y + dy * 0.85 - ny * bend * 0.6 };
  const d = `M ${from.x} ${from.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${to.x} ${to.y}`;
  return (
    <svg className="pointer-events-none fixed inset-0 z-[61] h-full w-full" aria-hidden>
      <defs>
        <marker id="tour-arrowhead" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" style={{ fill: "var(--background)" }} />
        </marker>
      </defs>
      <path d={d} fill="none" strokeWidth={3} strokeLinecap="round" strokeDasharray="1 7" style={{ stroke: "var(--background)" }} className="tour-arrow-draw" markerEnd="url(#tour-arrowhead)" />
    </svg>
  );
}

/** Spotlight tour: dims the page, lifts the element being explained, and points at it with a curly arrow. */
export function TourGuide() {
  const step = useTourStep();
  const ws = useWorkspace();
  const navigate = useNavigate();
  const pathname = useLocation({ select: (l) => l.pathname });
  const [finished, setFinished] = useState(false);
  const steps = ws.data ? tourSteps(ws.data.business.account_type === "personal" ? "personal" : "business", ws.data.membership.role) : [];
  const index = step === null ? -1 : Math.min(step, steps.length - 1);
  const current = index >= 0 ? steps[index] : undefined;
  const here = !!current && pathname === current.path;
  const box = useTargetBox(current?.target ?? null, here);
  const [vw, setVw] = useState(() => (typeof window === "undefined" ? 1024 : window.innerWidth));
  const [vh, setVh] = useState(() => (typeof window === "undefined" ? 768 : window.innerHeight));
  useEffect(() => {
    const on = () => { setVw(window.innerWidth); setVh(window.innerHeight); };
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);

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
  if (!current) return goodLuck;
  const last = index >= steps.length - 1;

  function go(i: number) {
    const target = steps[i];
    if (!target) return;
    setTourStep(i);
    if (target.path !== pathname) navigate({ to: target.path });
  }
  function finish() { markTourSeen(); setFinished(true); }

  // Place the card below the spotlight if there's room, otherwise above; centred when nothing is highlighted.
  const phone = vw < 640;
  const cardW = phone ? vw - 24 : CARD_W;
  const cardH = 230;
  let cardTop: number; let cardLeft: number;
  if (box && here) {
    const below = box.top + box.height + PAD + 70;
    cardTop = below + cardH < vh ? below : Math.max(12, box.top - PAD - 70 - cardH);
    cardLeft = phone ? 12 : Math.min(Math.max(12, box.left + box.width / 2 - cardW / 2), vw - cardW - 12);
  } else {
    cardTop = Math.max(12, vh / 2 - cardH / 2);
    cardLeft = (vw - cardW) / 2;
  }
  const cardBelow = box ? cardTop > box.top : false;
  const arrowFrom = { x: cardLeft + cardW / 2, y: cardBelow ? cardTop - 4 : cardTop + cardH - 30 };
  const arrowTo = box ? { x: box.left + box.width / 2, y: cardBelow ? box.top + box.height + PAD + 6 : box.top - PAD - 6 } : null;

  return (
    <>
      {here && box ? (
        <div
          aria-hidden
          className="tour-spotlight pointer-events-none fixed z-[60] rounded-xl ring-4 ring-primary transition-all duration-300"
          style={{ top: box.top - PAD, left: box.left - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2, boxShadow: "0 0 0 9999px color-mix(in oklab, var(--foreground) 62%, transparent)" }}
        />
      ) : here ? (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-[60]" style={{ background: "color-mix(in oklab, var(--foreground) 62%, transparent)" }} />
      ) : null}
      {here && box && arrowTo && <CurlyArrow from={arrowFrom} to={arrowTo} />}
      <div
        role="dialog"
        aria-label="Site tour"
        className="fixed z-[62] rounded-2xl border-2 border-primary bg-card p-5 shadow-xl transition-all duration-300"
        style={here ? { top: cardTop, left: cardLeft, width: cardW } : { bottom: 80, right: 12, width: Math.min(cardW, vw - 24) }}
      >
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs font-medium text-primary">Tour · {index + 1} of {steps.length}</p>
          <button type="button" onClick={() => markTourSeen()} aria-label="End tour" className="text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
        </div>
        <h2 className="mt-1 text-lg font-semibold">{current.title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{current.body}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <button type="button" onClick={() => markTourSeen()} className="text-sm text-muted-foreground hover:underline">End tour</button>
          <div className="flex gap-2">
            {!here ? (
              <button type="button" onClick={() => go(index)} className={`${btn} bg-primary text-primary-foreground hover:bg-primary/90`}>Back to the tour</button>
            ) : (
              <>
                {index > 0 && <button type="button" onClick={() => go(index - 1)} className={`${btn} border border-border hover:bg-muted`}>Back</button>}
                {last
                  ? <button type="button" onClick={finish} className={`${btn} bg-primary text-primary-foreground hover:bg-primary/90`}>Finish</button>
                  : <button type="button" onClick={() => go(index + 1)} className={`${btn} bg-primary text-primary-foreground hover:bg-primary/90`}>Next</button>}
              </>
            )}
          </div>
        </div>
      </div>
      {goodLuck}
    </>
  );
}

/** Kept for the menu components; the spotlight now does the highlighting. */
export function useTourHighlight() {
  return (_label: string) => "";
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
      className="group fixed bottom-20 right-4 z-40 flex h-12 print:hidden items-center gap-2 rounded-full bg-primary px-3.5 text-primary-foreground shadow-lg ring-4 ring-primary/15 transition-all hover:-translate-y-0.5 hover:shadow-xl lg:bottom-6 lg:left-6 lg:right-auto"
    >
      <CircleHelp className="h-5 w-5" aria-hidden />
      <span className="hidden text-sm font-medium sm:inline">Help</span>
    </Link>
  );
}
