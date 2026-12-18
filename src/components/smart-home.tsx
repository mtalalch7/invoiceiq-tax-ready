import { useCountUp } from "@/hooks/use-count-up";
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Info, LoaderCircle, PartyPopper, Sparkles, TrendingUp } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { askAgent } from "@/lib/ask";
import { businessHealth, cashForecast, monthFacts, notices, type Forecast, type MonthFacts } from "@/lib/forecast";
import { niceDate, type HomeBill, type HomeTxn } from "@/lib/insights";
import { formatPkr } from "@/lib/settings";

const card = "rounded-2xl border border-border bg-card p-5";

/** Health score, "InvoiceIQ noticed" and the 30-day cash forecast, for business Home. */
export function SmartHome({ bills, txns, balance, reviewCount }: { bills: HomeBill[]; txns: HomeTxn[]; balance: number | null; reviewCount: number }) {
  const today = useMemo(() => new Date(), []);
  const forecast = useMemo(() => cashForecast(balance, bills, txns, today), [balance, bills, txns, today]);
  const list = useMemo(() => notices(bills, txns, today, forecast), [bills, txns, today, forecast]);
  const health = useMemo(() => businessHealth(bills, txns, today, forecast, reviewCount), [bills, txns, today, forecast, reviewCount]);
  const color = health.score >= 80 ? "var(--color-primary)" : health.score >= 60 ? "var(--color-primary)" : health.score >= 40 ? "var(--color-review)" : "var(--color-destructive)";
  const facts = useMemo(() => monthFacts(bills, txns, today, forecast), [bills, txns, today, forecast]);
  const score = useCountUp(health.score, 1100);
  const deg = Math.round((score / 100) * 360);

  return (
    <>
      <div className="grid gap-4 md:grid-cols-3">
        <section className={card} aria-labelledby="health-title" data-tour="health">
          <h2 id="health-title" className="text-lg font-semibold">Business health</h2>
          <div className="mt-3 flex items-center gap-4">
            <div className="relative grid h-24 w-24 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(${color} ${deg}deg, var(--color-muted) 0deg)` }}
              role="img" aria-label={`Health score ${health.score} out of 100`}>
              <div className="grid h-[76px] w-[76px] place-items-center rounded-full bg-card">
                <span className="text-2xl font-bold">{score}</span>
              </div>
            </div>
            <div>
              <p className="font-semibold">{health.band}</p>
              <p className="text-xs text-muted-foreground">out of 100, from your own records</p>
            </div>
          </div>
          <ul className="mt-4 space-y-1.5 text-xs">
            {health.parts.map((p) => (
              <li key={p.key}>
                <div className="flex justify-between gap-2"><span className="text-muted-foreground">{p.label}</span><span className="font-medium">{p.score}/{p.max}</span></div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-muted"><div className={`h-full rounded-full ${p.score / p.max >= 0.6 ? "bg-primary" : "bg-review"}`} style={{ width: `${(p.score / p.max) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
          {health.tip && <p className="mt-3 rounded-lg bg-accent p-2.5 text-xs text-accent-foreground"><span className="font-semibold">To improve: </span>{health.tip}</p>}
        </section>

        <section className={`${card} md:col-span-2`} aria-labelledby="noticed-title">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-primary" aria-hidden /><h2 id="noticed-title" className="text-lg font-semibold">InvoiceIQ noticed</h2></div>
          </div>
          {list.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Nothing needs your attention right now. We watch for overdue bills, bills higher than usual, possible double payments, unusual spending and cash running short.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {list.map((n) => {
                const Icon = n.tone === "warn" ? AlertTriangle : n.tone === "good" ? PartyPopper : Info;
                const body = (
                  <div className={`flex gap-3 rounded-xl border p-3 text-sm ${n.tone === "warn" ? "border-review/40 bg-review-soft" : n.tone === "good" ? "border-primary/30 bg-accent" : "border-border"}`}>
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${n.tone === "warn" ? "text-review" : "text-primary"}`} aria-hidden />
                    <div><p className="font-medium">{n.title}</p><p className="mt-0.5 text-muted-foreground">{n.detail}</p></div>
                  </div>
                );
                return <li key={n.id}>{n.to ? <Link to={n.to} className="block rounded-xl hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{body}</Link> : body}</li>;
              })}
            </ul>
          )}
          <ExplainMonth facts={facts} />
        </section>
      </div>

      <ForecastCard forecast={forecast} />
    </>
  );
}

/** One tap: this month in plain words, worked out from the user's records, plus one AI suggestion. */
function ExplainMonth({ facts }: { facts: MonthFacts }) {
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(false);
  const [tip, setTip] = useState<string | null>(null);
  async function run() {
    setBusy(true); setShown(true); setTip(null);
    const r = await askAgent(facts.question, async () => (await supabase.auth.getSession()).data.session?.access_token);
    // The AI only adds a suggestion; if it can't (no plan, offline, or it declines) the figures still stand.
    if ("answer" in r && !/only help with/i.test(r.answer)) setTip(r.answer.trim());
    setBusy(false);
  }
  return (
    <div className="mt-4 border-t border-border pt-4">
      <button type="button" data-explain onClick={() => void run()} disabled={busy}
        className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}
        {busy ? "Reading your month…" : shown ? "Explain again" : "Explain my month"}
      </button>
      <span className="ml-2 text-xs text-muted-foreground">From your own records, with an AI suggestion</span>
      <div aria-live="polite">
        {shown && (
          <div className="mt-3 rounded-xl bg-muted p-4 text-sm">
            <ul className="list-disc space-y-1.5 pl-5">
              {facts.lines.map((l) => <li key={l}>{l}</li>)}
            </ul>
            {busy && <p className="mt-3 text-xs text-muted-foreground">Asking the AI for a suggestion…</p>}
            {tip && (
              <p className="mt-3 flex gap-2 rounded-lg border border-primary/30 bg-card p-3">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                <span><span className="font-semibold">Suggestion: </span>{tip}</span>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** 30-day cash line with the short day marked, a hover read-out and a table view. */
function ForecastCard({ forecast }: { forecast: Forecast | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e!.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [forecast == null]);
  if (!forecast) {
    return (
      <section className={card}>
        <div className="flex items-center gap-2"><TrendingUp className="h-5 w-5 text-primary" aria-hidden /><h2 className="text-lg font-semibold">Cash forecast, next 30 days</h2></div>
        <p className="mt-3 text-sm text-muted-foreground">Enter the cash you have now (in "Cash for the next 14 days" above) and we'll draw where it's heading, using your bills due, monthly bills and usual sales.</p>
      </section>
    );
  }
  const W = width, H = 200, P = { l: 8, r: 8, t: 14, b: 26 };
  const vals = forecast.points.map((p) => p.balance);
  const min = Math.min(0, ...vals), max = Math.max(1, ...vals);
  const x = (i: number) => P.l + (i / (forecast.points.length - 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - min) / (max - min || 1)) * (H - P.t - P.b);
  const line = forecast.points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.balance).toFixed(1)}`).join(" ");
  const area = `${line} L${x(forecast.points.length - 1)},${y(min)} L${x(0)},${y(min)} Z`;
  const shortIdx = forecast.shortOn ? forecast.points.findIndex((p) => p.date === forecast.shortOn) : -1;
  const h = hover != null ? forecast.points[hover] : null;
  const ticks = [0, 10, 20, 30];

  return (
    <section className={card} aria-labelledby="forecast-title">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2"><TrendingUp className="h-5 w-5 text-primary" aria-hidden /><h2 id="forecast-title" className="text-lg font-semibold">Cash forecast, next 30 days</h2></div>
        <p className={`text-sm font-medium ${forecast.shortOn ? "text-destructive" : "text-primary"}`}>
          {forecast.shortOn ? `Runs short on ${niceDate(forecast.shortOn)}` : `Lowest point ${formatPkr(forecast.lowest.balance)} on ${niceDate(forecast.lowest.date)}`}
        </p>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Starts at {formatPkr(forecast.start)}. Bills due {formatPkr(forecast.billsOut)}. Usual sales about {formatPkr(forecast.dailyIn)} a day, other spending about {formatPkr(forecast.dailyOut)} a day (last 60 days). An estimate, not a promise.
      </p>
      <div className="relative mt-3" ref={box}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block w-full" role="img" aria-label={`Cash forecast from ${formatPkr(forecast.start)} to ${formatPkr(forecast.end)} in 30 days`}
          onPointerLeave={() => setHover(null)}
          onPointerMove={(e) => {
            const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
            const i = Math.round(((e.clientX - r.left) / r.width * W - P.l) / (W - P.l - P.r) * (forecast.points.length - 1));
            setHover(Math.max(0, Math.min(forecast.points.length - 1, i)));
          }}>
          <path d={area} fill="var(--color-primary)" opacity="0.08" />
          {min < 0 && <rect x={P.l} y={y(0)} width={W - P.l - P.r} height={y(min) - y(0)} fill="var(--color-destructive)" opacity="0.06" />}
          <line x1={P.l} x2={W - P.r} y1={y(0)} y2={y(0)} stroke="var(--color-border)" strokeDasharray="4 4" />
          <path d={line} fill="none" stroke="var(--color-primary)" strokeWidth="2" strokeLinejoin="round" />
          {forecast.points.map((p, i) => p.events.length > 0 && <circle key={p.date} cx={x(i)} cy={y(p.balance)} r="4" fill="var(--color-review)" stroke="var(--color-card)" strokeWidth="2" />)}
          {shortIdx >= 0 && <circle cx={x(shortIdx)} cy={y(forecast.points[shortIdx]!.balance)} r="6" fill="var(--color-destructive)" stroke="var(--color-card)" strokeWidth="2" />}
          {hover != null && <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke="var(--color-muted-foreground)" strokeWidth="1" />}
          {ticks.map((t) => <text key={t} x={x(t)} y={H - 6} fontSize="11" textAnchor={t === 0 ? "start" : t === 30 ? "end" : "middle"} fill="var(--color-muted-foreground)">{niceDate(forecast.points[t]!.date)}</text>)}
        </svg>
        {h && (
          <div className="pointer-events-none absolute top-0 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs shadow-md"
            style={{ left: `${Math.min(75, (hover! / 30) * 100)}%` }}>
            <p className="font-medium">{niceDate(h.date)}: {formatPkr(h.balance)}</p>
            {h.events.map((e, i) => <p key={i} className="text-muted-foreground">− {formatPkr(e.amount)} {e.label}</p>)}
          </div>
        )}
      </div>
      <p className="mt-1 text-xs text-muted-foreground"><span className="mr-1 inline-block h-2 w-2 rounded-full bg-review" aria-hidden />a bill is due that day{forecast.shortOn && <><span className="ml-3 mr-1 inline-block h-2 w-2 rounded-full bg-destructive" aria-hidden />cash goes below zero</>}</p>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-xs font-medium text-primary">See bills in the forecast as a table</summary>
        <table className="mt-2 w-full text-left text-xs">
          <thead><tr className="text-muted-foreground"><th className="py-1 font-medium">Date</th><th className="font-medium">Bill</th><th className="text-right font-medium">Amount</th><th className="text-right font-medium">Cash after</th></tr></thead>
          <tbody>
            {forecast.points.flatMap((p) => p.events.map((e, i) => (
              <tr key={`${p.date}-${i}`} className="border-t border-border"><td className="py-1">{niceDate(p.date)}</td><td>{e.label}</td><td className="text-right">{formatPkr(e.amount)}</td><td className={`text-right ${p.balance < 0 ? "text-destructive" : ""}`}>{formatPkr(p.balance)}</td></tr>
            )))}
            {forecast.points.every((p) => !p.events.length) && <tr><td colSpan={4} className="py-1 text-muted-foreground">No bills due in the next 30 days.</td></tr>}
          </tbody>
        </table>
      </details>
    </section>
  );
}
