import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { CircleHelp, Hand, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useWorkspace } from "@/lib/workspace";
import { markTourSeen, setTourStep, shouldOfferTour, TOUR_ACTION_EVENT, TOUR_MENU_EVENT, tourSteps, useTourStep } from "@/lib/tour";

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
            <DialogDescription>Want a hands-on tour? You'll tap through each section and try a practice upload with example bills. It takes a few minutes, and you can stop any time.</DialogDescription>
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

/** True for things that don't move when the page scrolls, like the header or the bottom menu. */
function pinned(el: HTMLElement): boolean {
  for (let n: HTMLElement | null = el; n; n = n.parentElement) {
    const p = getComputedStyle(n).position;
    if (p === "fixed" || p === "sticky") return true;
  }
  return false;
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
      if (!scrolled) {
        scrolled = true;
        // Bring it near the top, so the card (and its example picture) has room underneath.
        const r0 = el.getBoundingClientRect();
        if (!pinned(el)) window.scrollBy({ top: r0.top - 96, behavior: "smooth" });
      }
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
  // Menu items: the menu opens to show where it is ("show"), then closes so the page can be seen ("page").
  const [menuPhase, setMenuPhase] = useState<{ index: number; phase: "show" | "page" } | null>(null);
  const [replay, setReplay] = useState(0);
  const pagePhase = menuPhase?.index === index && menuPhase.phase === "page";
  const box = useTargetBox(pagePhase ? null : current?.target ?? null, here);
  const [measuredH, setMeasuredH] = useState(0);
  const cardRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = cardRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setMeasuredH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  });
  const [vw, setVw] = useState(() => (typeof window === "undefined" ? 1024 : window.innerWidth));
  const [vh, setVh] = useState(() => (typeof window === "undefined" ? 768 : window.innerHeight));
  useEffect(() => {
    const on = () => { setVw(window.innerWidth); setVh(window.innerHeight); };
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);

  // "Your turn" steps move on by themselves once the user does the thing.
  const doIt = here ? current?.doIt : undefined;
  const nextPath = steps[index + 1]?.path;
  useEffect(() => {
    if (current?.doIt?.until === "path" && nextPath && pathname === nextPath && current.path !== nextPath) setTourStep(index + 1);
  }, [current, nextPath, pathname, index]);
  useEffect(() => {
    if (!doIt || doIt.until !== "click") return;
    const onClick = (e: MouseEvent) => {
      const el = findTarget(current?.target ?? null);
      if (el && e.target instanceof Node && el.contains(e.target)) window.setTimeout(() => setTourStep(index + 1), 250);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [doIt, current, index]);
  useEffect(() => {
    if (!current?.id || current.doIt?.until !== "event") return;
    const on = (e: Event) => { if ((e as CustomEvent).detail === current.id) setTourStep(index + 1); };
    window.addEventListener(TOUR_ACTION_EVENT, on);
    return () => window.removeEventListener(TOUR_ACTION_EVENT, on);
  }, [current, index]);
  // A menu item hidden inside the ☰ menu (phones) or "More" (computers): open it for them.
  const menuTarget = here && current?.target?.startsWith("nav:") ? current.target : null;
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!menuTarget) {
      if (opened.current) { opened.current = null; window.dispatchEvent(new CustomEvent(TOUR_MENU_EVENT, { detail: "close" })); }
      return;
    }
    const timers: number[] = [];
    timers.push(window.setTimeout(() => {
      const el = findTarget(menuTarget);
      const holder = el?.dataset["tourNav"];
      if (holder === "Menu" || holder === "More") {
        opened.current = menuTarget;
        setMenuPhase({ index, phase: "show" });
        window.dispatchEvent(new CustomEvent(TOUR_MENU_EVENT, { detail: holder === "Menu" ? "menu" : "more" }));
        // "Your turn" steps keep it open so they can tap; the rest close it after a moment to show the page.
        if (!steps[index]?.doIt) {
          timers.push(window.setTimeout(() => {
            opened.current = null;
            window.dispatchEvent(new CustomEvent(TOUR_MENU_EVENT, { detail: "close" }));
            setMenuPhase({ index, phase: "page" });
          }, 2200));
        }
      }
    }, 450));
    return () => timers.forEach((t) => window.clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuTarget, index, replay]);
  // On phones a menu item may sit inside the ☰ menu.
  const inMenu = !!box && !!current?.target?.startsWith("nav:") && findTarget(current.target)?.dataset["tourNav"] === "Menu";

  const goodLuck = (
    <Dialog open={finished} onOpenChange={(o) => { if (!o) setFinished(false); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>You're set to go! 🎉</DialogTitle>
          <DialogDescription>
            That's the whole tour. Now try it for real: upload a few of your own bills and tap Read. If you ever get stuck, press Help or take the tour again from Home.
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
  const cardW = phone ? vw - 24 : current.image ? CARD_W + 60 : CARD_W;
  const cardH = Math.min(measuredH || (current.image ? 420 : 230), vh - 24);
  let cardTop: number; let cardLeft: number;
  if (box && here) {
    const below = box.top + box.height + PAD + 70;
    const above = box.top - PAD - 70 - cardH;
    // No room either side (tall card on a phone): sit at the bottom of the screen.
    cardTop = below + cardH < vh ? below : above >= 12 ? above : Math.max(12, vh - cardH - 12);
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
          className={`tour-spotlight pointer-events-none fixed z-[60] rounded-xl ring-4 ring-primary transition-all duration-300 ${doIt ? "tour-doit" : ""}`}
          style={{ top: box.top - PAD, left: box.left - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2, boxShadow: "0 0 0 9999px color-mix(in oklab, var(--foreground) 62%, transparent)" }}
        />
      ) : here && !pagePhase ? (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-[60]" style={{ background: "color-mix(in oklab, var(--foreground) 62%, transparent)" }} />
      ) : null}
      {here && box && arrowTo && <CurlyArrow from={arrowFrom} to={arrowTo} />}
      <div
        ref={cardRef}
        role="dialog"
        aria-label="Site tour"
        className="fixed z-[62] overflow-y-auto rounded-2xl border-2 border-primary bg-card p-5 shadow-xl transition-all duration-300"
        style={here && pagePhase ? { bottom: phone ? 84 : 24, left: phone ? 12 : vw - cardW - 24, width: cardW, maxHeight: vh - 120 } : here ? { top: cardTop, left: cardLeft, width: cardW, maxHeight: vh - 24 } : { bottom: 80, right: 12, width: Math.min(cardW, vw - 24), maxHeight: vh - 104 }}
      >
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs font-medium text-primary">Tour · {index + 1} of {steps.length}</p>
          <button type="button" onClick={() => markTourSeen()} aria-label="End tour" className="text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
        </div>
        <h2 className="mt-1 text-lg font-semibold">{current.title}</h2>
        {pagePhase && (
          <button type="button" onClick={() => { setMenuPhase(null); setReplay((r) => r + 1); }} className="mt-1 text-xs font-medium text-primary hover:underline">
            Show me where it is in the {phone ? "☰ menu" : "More list"} again
          </button>
        )}
        {doIt && (
          <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-primary px-3 py-1 text-sm font-semibold text-primary-foreground">
            <Hand className="h-4 w-4" aria-hidden /> Your turn: {doIt.label}{inMenu ? " (in the ☰ menu)" : ""}
          </p>
        )}
        <p className="mt-1 text-sm text-muted-foreground">{current.body}</p>
        {current.image && (
          <figure className="mt-3">
            <img key={current.image.src} src={current.image.src} alt={current.image.alt} loading="eager"
              className="tour-example h-auto max-h-40 w-full rounded-lg border border-border bg-background object-contain object-top" />
            <figcaption className="mt-1 text-xs text-muted-foreground">{current.image.caption}</figcaption>
          </figure>
        )}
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
                  : doIt && box
                    ? <button type="button" onClick={() => go(index + 1)} className={`${btn} text-muted-foreground hover:bg-muted`}>Skip</button>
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
