/** Student progress, earned only from real records: logging streak, budget wins, goal milestones, no-spend days. */
import { addDays, isoDate, lastMonths, monthKey, parseDate, spendInMonth, type Goal, type HomeBill, type HomeTxn } from "@/lib/insights";

/** Monday of the week that holds `d`. */
export function weekStart(d: Date): Date {
  const day = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
}

/** Dates of every record (bills and transactions), as YYYY-MM-DD. */
function recordDates(txns: HomeTxn[], bills: HomeBill[]): string[] {
  return [...txns.map((t) => t.txn_date), ...bills.map((b) => b.bill_date).filter((x): x is string => Boolean(x))];
}

/**
 * Weeks in a row with at least one record, counting back from this week.
 * This week only counts once it has a record, so a quiet Monday doesn't break the streak yet.
 */
export function loggingStreak(txns: HomeTxn[], bills: HomeBill[], today: Date): { weeks: number; broken: boolean } {
  const weeks = new Set(recordDates(txns, bills).map((d) => isoDate(weekStart(parseDate(d)))));
  let start = weekStart(today);
  let count = 0;
  if (!weeks.has(isoDate(start))) start = addDays(start, -7);
  while (weeks.has(isoDate(start))) { count++; start = addDays(start, -7); }
  const lastWeek = isoDate(addDays(weekStart(today), -7));
  const broken = count === 0 && weeks.size > 0 && !weeks.has(lastWeek);
  return { weeks: count, broken };
}

/** Past months (up to 6) whose spending stayed under the monthly budget. */
export function budgetWins(txns: HomeTxn[], bills: HomeBill[], budget: number | null, today: Date): string[] {
  if (!budget) return [];
  const months = lastMonths(today, 7).slice(0, -1);
  const active = new Set(recordDates(txns, bills).map(monthKey));
  return months.filter((m) => active.has(m) && spendInMonth(txns, bills, m) <= budget);
}

export const MILESTONES = [25, 50, 75, 100] as const;

/** Highest milestone reached and the next one, for a goal. */
export function goalMilestone(g: Goal): { reached: number; next: number | null; pct: number } {
  const pct = Number(g.target) > 0 ? Math.min(100, Math.floor((Number(g.saved) / Number(g.target)) * 100)) : 0;
  const reached = [...MILESTONES].reverse().find((m) => pct >= m) ?? 0;
  const next = MILESTONES.find((m) => m > reached) ?? null;
  return { reached, next, pct };
}

/** Days so far this month with no money out. */
export function noSpendDays(txns: HomeTxn[], bills: HomeBill[], today: Date): number {
  const month = isoDate(today).slice(0, 7);
  const linked = new Set(txns.map((t) => t.bill_id).filter(Boolean));
  const spent = new Set([
    ...txns.filter((t) => t.status === "confirmed" && t.direction === "out" && monthKey(t.txn_date) === month).map((t) => t.txn_date),
    ...bills.filter((b) => (b.status === "paid" || b.status === "unpaid") && b.bill_date && monthKey(b.bill_date) === month && !linked.has(b.id)).map((b) => b.bill_date!),
  ]);
  return today.getDate() - [...spent].filter((d) => d <= isoDate(today)).length;
}
