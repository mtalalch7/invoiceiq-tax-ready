/**
 * Smart money helpers for Home: a 30-day cash forecast, "InvoiceIQ noticed" alerts and a business health score.
 * All pure, computed from the customer's own bills and transactions (nothing invented, nothing sent anywhere).
 */
import { addDays, isoDate, monthKey, monthSummary, owedBills, parseDate, prevMonthKey, spendByCategory, type HomeBill, type HomeTxn } from "@/lib/insights";
import { recurringBills, vendorKey } from "@/lib/recurring";

const confirmedIn = (t: HomeTxn) => t.status === "confirmed" && t.direction === "in";
const confirmedOut = (t: HomeTxn) => t.status === "confirmed" && t.direction === "out";
const round = (n: number) => Math.round(n);

export type ForecastPoint = { date: string; balance: number; events: { label: string; amount: number }[] };
export type Forecast = {
  points: ForecastPoint[];
  start: number;
  end: number;
  lowest: { date: string; balance: number };
  /** First day the balance goes below zero, if it does. */
  shortOn: string | null;
  dailyIn: number;
  dailyOut: number;
  billsOut: number;
};

/** Average per day over the last `days` days (today excluded), of confirmed money in or out not tied to a bill. */
function dailyAverage(txns: HomeTxn[], today: Date, days: number, pick: (t: HomeTxn) => boolean): number {
  const from = isoDate(addDays(today, -days));
  const to = isoDate(today);
  const total = txns.filter((t) => pick(t) && t.txn_date >= from && t.txn_date < to).reduce((s, t) => s + Number(t.amount), 0);
  return total / days;
}

/**
 * Day-by-day cash for the next `days` days, starting from the balance the owner entered:
 * minus unpaid bills on their due dates (overdue ones today), minus monthly bills we expect but don't have yet,
 * plus the usual daily sales and minus the usual daily spending (last 60 days, bills excluded).
 * Returns null when no cash balance has been entered.
 */
export function cashForecast(balance: number | null, bills: HomeBill[], txns: HomeTxn[], today: Date, days = 30): Forecast | null {
  if (balance == null) return null;
  const todayIso = isoDate(today);
  const end = isoDate(addDays(today, days));
  const outs = new Map<string, { label: string; amount: number }[]>();
  const add = (date: string, label: string, amount: number) => outs.set(date, [...(outs.get(date) ?? []), { label, amount }]);
  const unpaidVendors = new Set<string>();
  for (const b of owedBills(bills, txns)) {
    if (b.status !== "unpaid" || !b.due_date || !(Number(b.total) > 0) || b.due_date > end) continue;
    add(b.due_date < todayIso ? todayIso : b.due_date, b.vendor ?? "Bill", Number(b.total));
    if (b.vendor) unpaidVendors.add(vendorKey(b.vendor));
  }
  for (const r of recurringBills(bills, today)) {
    if (r.next < todayIso || r.next > end || unpaidVendors.has(vendorKey(r.vendor))) continue;
    add(r.next, `${r.vendor} (expected)`, r.amount);
  }
  const dailyIn = dailyAverage(txns, today, 60, confirmedIn);
  const dailyOut = dailyAverage(txns, today, 60, (t) => confirmedOut(t) && !t.bill_id);
  let bal = Number(balance);
  let billsOut = 0;
  const points: ForecastPoint[] = [];
  for (let i = 0; i <= days; i++) {
    const date = isoDate(addDays(today, i));
    const events = outs.get(date) ?? [];
    const due = events.reduce((s, e) => s + e.amount, 0);
    billsOut += due;
    if (i > 0) bal += dailyIn - dailyOut;
    bal -= due;
    points.push({ date, balance: round(bal), events });
  }
  const lowest = points.reduce((lo, p) => (p.balance < lo.balance ? p : lo), points[0]!);
  return {
    points, start: Number(balance), end: points[points.length - 1]!.balance,
    lowest: { date: lowest.date, balance: lowest.balance },
    shortOn: points.find((p) => p.balance < 0)?.date ?? null,
    dailyIn: round(dailyIn), dailyOut: round(dailyOut), billsOut: round(billsOut),
  };
}

export type Notice = { id: string; tone: "warn" | "info" | "good"; title: string; detail: string; to?: "/records" | "/review" | "/settings" };

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] ?? 0; };
const pk = (n: number) => `Rs ${Math.round(n).toLocaleString("en-PK")}`;

/** Things worth the owner's attention, most important first. At most `limit`. */
export function notices(bills: HomeBill[], txns: HomeTxn[], today: Date, forecast: Forecast | null, limit = 5): Notice[] {
  const out: Notice[] = [];
  const todayIso = isoDate(today);

  if (forecast?.shortOn) {
    out.push({ id: "short", tone: "warn", title: `Cash may run out on ${nice(forecast.shortOn)}`,
      detail: `With the bills due and your usual spending, your cash drops to ${pk(forecast.lowest.balance)}. Collect payments or move a bill date.` });
  }

  const overdue = owedBills(bills, txns).filter((b) => b.status === "unpaid" && b.due_date && b.due_date < todayIso);
  if (overdue.length) {
    const total = overdue.reduce((s, b) => s + Number(b.total ?? 0), 0);
    out.push({ id: "overdue", tone: "warn", title: `${overdue.length} ${overdue.length === 1 ? "bill is" : "bills are"} overdue`,
      detail: `${pk(total)} in total. Pay them or mark them paid if you already have.`, to: "/records" });
  }

  // Same shop, same amount, within 3 days: maybe paid twice.
  const seen = new Map<string, HomeBill>();
  for (const b of [...bills].filter((x) => (x.status === "paid" || x.status === "unpaid") && x.vendor && x.bill_date && Number(x.total) > 0)
    .sort((a, c) => a.bill_date!.localeCompare(c.bill_date!))) {
    const key = `${vendorKey(b.vendor!)}|${Number(b.total)}`;
    const prev = seen.get(key);
    if (prev && Math.abs(parseDate(b.bill_date!).getTime() - parseDate(prev.bill_date!).getTime()) <= 3 * 86_400_000) {
      out.push({ id: `dup-${b.id}`, tone: "warn", title: `Paid ${b.vendor} twice?`,
        detail: `Two bills of ${pk(Number(b.total))} from ${b.vendor} within 3 days (${nice(prev.bill_date!)} and ${nice(b.bill_date!)}). Check it isn't a double payment.`, to: "/records" });
      break;
    }
    seen.set(key, b);
  }

  // A monthly bill much higher than usual.
  const byVendor = new Map<string, HomeBill[]>();
  for (const b of bills) {
    if ((b.status !== "paid" && b.status !== "unpaid") || !b.vendor || !(Number(b.total) > 0) || !(b.due_date ?? b.bill_date)) continue;
    const k = vendorKey(b.vendor);
    byVendor.set(k, [...(byVendor.get(k) ?? []), b]);
  }
  for (const list of byVendor.values()) {
    if (list.length < 3) continue;
    const sorted = [...list].sort((a, c) => (a.due_date ?? a.bill_date)!.localeCompare((c.due_date ?? c.bill_date)!));
    const last = sorted[sorted.length - 1]!;
    const usual = median(sorted.slice(0, -1).map((b) => Number(b.total)));
    const jump = usual ? (Number(last.total) - usual) / usual : 0;
    if (jump >= 0.25 && Number(last.total) - usual >= 500) {
      out.push({ id: `jump-${last.id}`, tone: "warn", title: `${last.vendor} is ${Math.round(jump * 100)}% higher than usual`,
        detail: `Latest bill ${pk(Number(last.total))}, usually about ${pk(usual)}. Worth checking the meter reading or the charges.`, to: "/records" });
    }
  }

  // A category well above its usual monthly level.
  const month = todayIso.slice(0, 7);
  const prevs = [prevMonthKey(month)];
  prevs.push(prevMonthKey(prevs[0]!), prevMonthKey(prevMonthKey(prevs[0]!)));
  const now = spendByCategory(txns, bills, month);
  for (const c of now) {
    const usual = prevs.map((m) => spendByCategory(txns, bills, m).find((x) => x.category === c.category)?.total ?? 0);
    const months = usual.filter((u) => u > 0);
    if (months.length < 2) continue;
    const avg = months.reduce((s, u) => s + u, 0) / months.length;
    if (c.total >= avg * 1.5 && c.total - avg >= 2000) {
      out.push({ id: `cat-${c.category}`, tone: "info", title: `${c.category}: ${(c.total / avg).toFixed(1)}× your usual this month`,
        detail: `${pk(c.total)} so far, against about ${pk(avg)} in a normal month.`, to: "/records" });
      break;
    }
  }

  // Sales compared with the same point last month.
  const day = today.getDate();
  if (day >= 10) {
    const last = prevMonthKey(month);
    const lastSameDay = `${last}-${String(day).padStart(2, "0")}`;
    const salesNow = txns.filter((t) => confirmedIn(t) && monthKey(t.txn_date) === month).reduce((s, t) => s + Number(t.amount), 0);
    const salesThen = txns.filter((t) => confirmedIn(t) && monthKey(t.txn_date) === last && t.txn_date <= lastSameDay).reduce((s, t) => s + Number(t.amount), 0);
    if (salesThen > 0) {
      const change = (salesNow - salesThen) / salesThen;
      if (change <= -0.3) out.push({ id: "sales-down", tone: "info", title: `Sales are ${Math.round(-change * 100)}% lower than this time last month`, detail: `${pk(salesNow)} so far, against ${pk(salesThen)} by the ${day}th last month.`, to: "/records" });
      else if (change >= 0.2) out.push({ id: "sales-up", tone: "good", title: `Sales are up ${Math.round(change * 100)}% on this time last month`, detail: `${pk(salesNow)} so far, against ${pk(salesThen)}. Nice work.`, to: "/records" });
    }
  }

  const order = { warn: 0, info: 1, good: 2 } as const;
  return out.sort((a, b) => order[a.tone] - order[b.tone]).slice(0, limit);
}

function nice(iso: string) { return parseDate(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }); }

export type HealthPart = { key: string; label: string; score: number; max: number; tip: string };
export type Health = { score: number; band: "Excellent" | "Good" | "Needs attention" | "At risk"; parts: HealthPart[]; tip: string | null };

/** A 0–100 score from five things an accountant would look at first, with the one tip that helps most. */
export function businessHealth(bills: HomeBill[], txns: HomeTxn[], today: Date, forecast: Forecast | null, reviewCount: number): Health {
  const todayIso = isoDate(today);
  const m = monthSummary(txns, bills, todayIso.slice(0, 7));
  const p = monthSummary(txns, bills, prevMonthKey(todayIso.slice(0, 7)));
  const sales = m.sales + p.sales;
  const profit = m.profit + p.profit;
  const margin = sales > 0 ? profit / sales : null;
  const rawProfit = margin == null ? (m.expenses + p.expenses > 0 ? 8 : 15) : margin >= 0.2 ? 30 : margin >= 0 ? round(15 + (margin / 0.2) * 15) : margin >= -0.2 ? 8 : 3;
  // A loss this month caps the score, even if last month was good.
  const profitScore = m.profit < 0 ? Math.min(rawProfit, 10) : rawProfit;
  const cashScore = !forecast ? 10 : forecast.shortOn ? 4 : forecast.lowest.balance < forecast.start * 0.2 ? 16 : 25;
  const overdue = bills.filter((b) => b.status === "unpaid" && b.due_date && b.due_date < todayIso).length;
  const billsScore = overdue === 0 ? 20 : overdue === 1 ? 12 : 5;
  const reviewScore = reviewCount === 0 ? 15 : reviewCount <= 3 ? 10 : 4;
  const dates = [...txns.map((t) => t.txn_date), ...bills.map((b) => b.bill_date).filter(Boolean) as string[]];
  const latest = dates.reduce((a, b) => (b > a ? b : a), "");
  const fresh = latest >= isoDate(addDays(today, -7)) ? 10 : latest >= isoDate(addDays(today, -30)) ? 5 : 0;
  const parts: HealthPart[] = [
    { key: "profit", label: "Profit (last 2 months)", score: profitScore, max: 30, tip: margin == null ? "Record your sales (or forward bank alerts) so we can see your profit." : m.profit < 0 ? "This month is a loss so far. Check your biggest expenses and chase money customers owe you." : "Spending is close to or above sales. Check your biggest expense categories in Insights." },
    { key: "cash", label: "Cash for the next 30 days", score: cashScore, max: 25, tip: forecast ? "Cash gets tight in the next 30 days. Collect money owed to you, or spread out big bills." : "Enter the cash you have on Home to see whether it covers the next 30 days." },
    { key: "bills", label: "Bills paid on time", score: billsScore, max: 20, tip: "Pay overdue bills, or mark them paid if you already did." },
    { key: "review", label: "Records checked", score: reviewScore, max: 15, tip: "Clear the items waiting in Review so your totals are right." },
    { key: "fresh", label: "Records up to date", score: fresh, max: 10, tip: "Nothing added this week. Snap this week's bills or send them on WhatsApp." },
  ];
  const score = parts.reduce((s, x) => s + x.score, 0);
  const weakest = [...parts].sort((a, b) => a.score / a.max - b.score / b.max)[0]!;
  return {
    score, parts,
    band: score >= 80 ? "Excellent" : score >= 60 ? "Good" : score >= 40 ? "Needs attention" : "At risk",
    tip: weakest.score < weakest.max ? weakest.tip : null,
  };
}

export type MonthFacts = { lines: string[]; question: string };

/** "Explain my month": the figures worked out here from the user's own records, as short lines to show at once,
 * plus a question for the AI that hands it those figures (the AI's own tools only see bills, cash and goals). */
export function monthFacts(bills: HomeBill[], txns: HomeTxn[], today: Date, forecast: Forecast | null): MonthFacts {
  const todayIso = isoDate(today);
  const month = todayIso.slice(0, 7);
  const prev = prevMonthKey(month);
  const m = monthSummary(txns, bills, month);
  const p = monthSummary(txns, bills, prev);
  const name = (k: string) => parseDate(`${k}-01`).toLocaleDateString("en-GB", { month: "long" });
  const lines: string[] = [];

  lines.push(`Money in (sales) so far in ${name(month)}: ${pk(m.sales)}. Money out (expenses): ${pk(m.expenses)}.`);
  const result = m.profit >= 0 ? `a profit of ${pk(m.profit)}` : `a loss of ${pk(-m.profit)}`;
  const before = p.sales || p.expenses ? ` In ${name(prev)} you had ${p.profit >= 0 ? `a profit of ${pk(p.profit)}` : `a loss of ${pk(-p.profit)}`}.` : "";
  lines.push(`That is ${result} this month.${before}`);

  const cats = spendByCategory(txns, bills, month).slice(0, 2);
  if (cats.length) lines.push(`Most money went on ${cats.map((c) => `${c.category} (${pk(c.total)})`).join(" and ")}.`);

  const soon = isoDate(addDays(today, 14));
  const due = owedBills(bills, txns).filter((b) => b.status === "unpaid" && b.due_date && b.due_date <= soon && Number(b.total) > 0);
  if (due.length) {
    const total = due.reduce((s, b) => s + Number(b.total), 0);
    const late = due.filter((b) => b.due_date! < todayIso).length;
    const part = due.filter((b) => b.paid).length;
    lines.push(`${due.length} unpaid ${due.length === 1 ? "bill" : "bills"} due in the next 2 weeks (${pk(total)} still to pay)${late ? `, ${late} already overdue` : ""}${part ? `. ${part === 1 ? "One is" : `${part} are`} already part paid` : ""}.`);
  } else lines.push("No unpaid bills are due in the next 2 weeks.");

  if (forecast?.shortOn) lines.push(`At this pace your cash could run out on ${nice(forecast.shortOn)}.`);

  const question =
    "Here is a summary of my spending and income this month: " + lines.join(" ") +
    " Using these figures and my unpaid bills, give me one practical suggestion for my cash and spending this month.";
  return { lines, question: question.slice(0, 990) };
}
