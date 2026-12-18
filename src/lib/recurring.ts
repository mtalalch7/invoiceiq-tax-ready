import { isoDate, parseDate, type HomeBill } from "@/lib/insights";

export type RecurringBill = {
  vendor: string;
  /** Typical amount (median of the past bills). */
  amount: number;
  /** "YYYY-MM-DD": when the next one is expected, one month after the last. */
  next: string;
  /** Days from today to `next` (negative = expected already, not uploaded yet). */
  daysAway: number;
  months: number;
  category: string | null;
};

/** Lower-case, drop punctuation and common suffixes so "LESCO Ltd." and "lesco" match. */
export function vendorKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\b(ltd|limited|pvt|private|co|company|inc)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function addMonth(iso: string): string {
  const d = parseDate(iso);
  const day = d.getDate();
  const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  const last = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  return isoDate(new Date(next.getFullYear(), next.getMonth(), Math.min(day, last)));
}

const daysBetween = (a: string, b: string) => Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86_400_000);

/**
 * Bills from the same shop that arrive about once a month (rent, internet, electricity…).
 * Needs bills in at least 2 different months, each 20–40 days apart, with amounts within 50% of each other.
 * Uses the due date when there is one, else the bill date. Rejected and in-review bills are ignored.
 * Only returns ones expected from 10 days ago up to 40 days ahead, soonest first.
 */
export function recurringBills(bills: HomeBill[], today: Date): RecurringBill[] {
  const groups = new Map<string, HomeBill[]>();
  for (const b of bills) {
    if (b.status !== "paid" && b.status !== "unpaid") continue;
    const date = b.due_date ?? b.bill_date;
    if (!b.vendor?.trim() || !date || !(Number(b.total) > 0)) continue;
    const key = vendorKey(b.vendor);
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }
  const todayIso = isoDate(today);
  const out: RecurringBill[] = [];
  for (const list of groups.values()) {
    // One bill per month (the latest in that month), oldest first.
    const byMonth = new Map<string, HomeBill>();
    for (const b of list) {
      const d = (b.due_date ?? b.bill_date)!;
      const prev = byMonth.get(d.slice(0, 7));
      if (!prev || d > (prev.due_date ?? prev.bill_date)!) byMonth.set(d.slice(0, 7), b);
    }
    const months = [...byMonth.values()].sort((a, b) => (a.due_date ?? a.bill_date)!.localeCompare((b.due_date ?? b.bill_date)!));
    if (months.length < 2) continue;
    const dates = months.map((b) => (b.due_date ?? b.bill_date)!);
    const gapsOk = dates.slice(1).every((d, i) => { const g = daysBetween(dates[i]!, d); return g >= 20 && g <= 40; });
    if (!gapsOk) continue;
    const amounts = months.map((b) => Number(b.total)).sort((a, b) => a - b);
    const mid = amounts[Math.floor(amounts.length / 2)]!;
    if (!amounts.every((a) => Math.abs(a - mid) <= mid * 0.5)) continue;
    const last = months[months.length - 1]!;
    const next = addMonth(dates[dates.length - 1]!);
    const daysAway = daysBetween(todayIso, next);
    if (daysAway < -10 || daysAway > 40) continue;
    out.push({ vendor: last.vendor!.trim(), amount: mid, next, daysAway, months: months.length, category: last.category });
  }
  return out.sort((a, b) => a.next.localeCompare(b.next));
}

/** "in 5 days", "tomorrow", "today", "3 days ago". */
export function whenLabel(daysAway: number): string {
  if (daysAway === 0) return "today";
  if (daysAway === 1) return "tomorrow";
  if (daysAway === -1) return "yesterday";
  return daysAway > 0 ? `in ${daysAway} days` : `${-daysAway} days ago`;
}
