/** Pure helpers for the Home and Insights pages. Dates are "YYYY-MM-DD" strings in local time. */

export type HomeTxn = {
  id: string; txn_date: string; direction: string; amount: number; category: string | null;
  counterparty: string | null; description: string | null; status: string; bill_id: string | null;
};
export type HomeBill = {
  id: string; vendor: string | null; bill_date: string | null; due_date: string | null;
  total: number | null; category: string | null; status: string;
  /** Set by owedBills on a part-paid bill: what was paid so far, and the bill's full total. */
  paid?: number; full_total?: number;
};
export type Goal = { id: string; name: string; target: number; saved: number; target_date: string | null };

export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function parseDate(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}
export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}
export function monthKey(s: string): string {
  return s.slice(0, 7);
}
export function monthLabel(key: string): string {
  return parseDate(`${key}-01`).toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
}
export function niceDate(s: string): string {
  return parseDate(s).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

const confirmedOut = (t: HomeTxn) => t.status === "confirmed" && t.direction === "out";
const confirmedIn = (t: HomeTxn) => t.status === "confirmed" && t.direction === "in";
const billCounts = (b: HomeBill) => b.status === "unpaid" || b.status === "paid";

/** Confirmed payments made against each bill so far: advances, part payments and bank matches. */
export function paidByBill(txns: HomeTxn[]): Map<string, number> {
  const paid = new Map<string, number>();
  for (const t of txns) if (t.bill_id && confirmedOut(t)) paid.set(t.bill_id, (paid.get(t.bill_id) ?? 0) + Number(t.amount));
  return paid;
}

/** The part of a bill no payment covers yet. Payments count as spending on their own dates; this rest counts on the bill date. */
function billRest(paid: Map<string, number>) {
  return (b: HomeBill) => Math.max(0, Number(b.total ?? 0) - (paid.get(b.id) ?? 0));
}

/** How much is still owed on an unpaid bill after any advance or part payments. */
export function amountLeft(b: HomeBill, paid: Map<string, number>): number {
  return b.status === "unpaid" ? Math.max(0, Number(b.total ?? 0) - (paid.get(b.id) ?? 0)) : 0;
}

/**
 * Bills with each part-paid unpaid bill's total replaced by what is still owed (and the paid amount noted),
 * for "what's due" maths. An unpaid bill already covered by its payments drops out.
 */
export function owedBills(bills: HomeBill[], txns: HomeTxn[]): HomeBill[] {
  const paid = paidByBill(txns);
  const out: HomeBill[] = [];
  for (const b of bills) {
    const p = paid.get(b.id) ?? 0;
    if (b.status !== "unpaid" || p <= 0) { out.push(b); continue; }
    const left = amountLeft(b, paid);
    if (left > 0) out.push({ ...b, total: left, paid: p, full_total: Number(b.total ?? 0) });
  }
  return out;
}

/** Unpaid bills due within `days` (overdue ones included), soonest first. */
export function dueSoon(bills: HomeBill[], today: Date, days = 7): HomeBill[] {
  const limit = isoDate(addDays(today, days));
  return bills
    .filter((b) => b.status === "unpaid" && b.due_date && b.due_date <= limit)
    .sort((a, b) => a.due_date!.localeCompare(b.due_date!));
}

/** Money out in a month: confirmed outgoing payments, plus the part of each bill that no payment covers yet. */
export function spendInMonth(txns: HomeTxn[], bills: HomeBill[], month: string): number {
  const rest = billRest(paidByBill(txns));
  const t = txns.filter((x) => confirmedOut(x) && monthKey(x.txn_date) === month).reduce((s, x) => s + Number(x.amount), 0);
  const b = bills
    .filter((x) => billCounts(x) && x.bill_date && monthKey(x.bill_date) === month)
    .reduce((s, x) => s + rest(x), 0);
  return t + b;
}

export type Runway =
  | { kind: "no_balance" }
  | { kind: "covered"; due: number; count: number }
  | { kind: "short"; shortBy: number; date: string };

/** Business cash runway: does the entered balance cover unpaid bills due in the next `days`? */
export function cashRunway(balance: number | null, bills: HomeBill[], today: Date, days = 14): Runway {
  if (balance == null) return { kind: "no_balance" };
  const due = dueSoon(bills, today, days);
  let left = Number(balance);
  for (const b of due) {
    left -= Number(b.total ?? 0);
    if (left < 0) {
      const when = b.due_date! < isoDate(today) ? isoDate(today) : b.due_date!;
      const total = due.reduce((s, x) => s + Number(x.total ?? 0), 0);
      return { kind: "short", shortBy: total - Number(balance), date: when };
    }
  }
  return { kind: "covered", due: due.reduce((s, x) => s + Number(x.total ?? 0), 0), count: due.length };
}

/** Next date (today or later) that falls on the allowance day, clamped to the month's last day. */
export function nextAllowance(today: Date, day: number | null): Date | null {
  if (!day) return null;
  for (let i = 0; i < 2; i++) {
    const y = today.getFullYear();
    const m = today.getMonth() + i;
    const last = new Date(y, m + 1, 0).getDate();
    const d = new Date(y, m, Math.min(day, last));
    if (isoDate(d) >= isoDate(today)) return d;
  }
  return null;
}

export type StudentRunway =
  | { kind: "no_balance" }
  | { kind: "no_spend" }
  | { kind: "lasts"; until: string; perDay: number; beforeAllowance: boolean | null; allowance: string | null };

/** Student runway: balance ÷ average daily spend over the last 30 days. */
export function studentRunway(balance: number | null, txns: HomeTxn[], bills: HomeBill[], today: Date, allowanceDay: number | null): StudentRunway {
  if (balance == null) return { kind: "no_balance" };
  const from = isoDate(addDays(today, -30));
  const to = isoDate(today);
  const rest = billRest(paidByBill(txns));
  const spent =
    txns.filter((t) => confirmedOut(t) && t.txn_date > from && t.txn_date <= to).reduce((s, t) => s + Number(t.amount), 0) +
    bills.filter((b) => billCounts(b) && b.bill_date && b.bill_date > from && b.bill_date <= to).reduce((s, b) => s + rest(b), 0);
  if (spent <= 0) return { kind: "no_spend" };
  const perDay = spent / 30;
  const until = addDays(today, Math.floor(Number(balance) / perDay));
  const allowance = nextAllowance(today, allowanceDay);
  return {
    kind: "lasts",
    until: isoDate(until),
    perDay,
    allowance: allowance ? isoDate(allowance) : null,
    beforeAllowance: allowance ? until < allowance : null,
  };
}

/** Spend per category in a month, largest first. */
export function spendByCategory(txns: HomeTxn[], bills: HomeBill[], month: string) {
  const rest = billRest(paidByBill(txns));
  const totals = new Map<string, number>();
  const add = (cat: string | null, n: number) => { if (n > 0) totals.set(cat || "Other", (totals.get(cat || "Other") ?? 0) + n); };
  txns.filter((t) => confirmedOut(t) && monthKey(t.txn_date) === month).forEach((t) => add(t.category, Number(t.amount)));
  bills.filter((b) => billCounts(b) && b.bill_date && monthKey(b.bill_date) === month).forEach((b) => add(b.category, rest(b)));
  return [...totals.entries()].map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total);
}

/** Monthly amount still needed to reach a goal by its date (at least one month). */
export function goalMonthlyNeed(goal: Goal, today: Date): number | null {
  const left = Number(goal.target) - Number(goal.saved);
  if (left <= 0) return 0;
  if (!goal.target_date) return null;
  const end = parseDate(goal.target_date);
  const months = Math.max(1, (end.getFullYear() - today.getFullYear()) * 12 + end.getMonth() - today.getMonth());
  return Math.ceil(left / months);
}

/** Payments to the same payee in each of the last 3 months with similar amounts (within 20%). */
export function recurringPayments(txns: HomeTxn[], today: Date) {
  const months = [0, 1, 2].map((i) => isoDate(new Date(today.getFullYear(), today.getMonth() - i, 1)).slice(0, 7));
  const byPayee = new Map<string, HomeTxn[]>();
  for (const t of txns) {
    if (!confirmedOut(t) || !months.includes(monthKey(t.txn_date))) continue;
    const name = (t.counterparty || t.description || "").trim();
    if (!name) continue;
    const key = name.toLowerCase();
    byPayee.set(key, [...(byPayee.get(key) ?? []), t]);
  }
  const out: { name: string; amount: number }[] = [];
  for (const list of byPayee.values()) {
    if (new Set(list.map((t) => monthKey(t.txn_date))).size < 3) continue;
    const amounts = list.map((t) => Number(t.amount)).sort((a, b) => a - b);
    const mid = amounts[Math.floor(amounts.length / 2)]!;
    if (amounts.every((a) => Math.abs(a - mid) <= mid * 0.2)) {
      out.push({ name: (list[0]!.counterparty || list[0]!.description)!.trim(), amount: mid });
    }
  }
  return out.sort((a, b) => b.amount - a.amount);
}

/** Last `count` month keys, oldest first. */
export function lastMonths(today: Date, count: number): string[] {
  return Array.from({ length: count }, (_, i) => isoDate(new Date(today.getFullYear(), today.getMonth() - (count - 1 - i), 1)).slice(0, 7));
}

export function spendByMonth(txns: HomeTxn[], bills: HomeBill[], today: Date, count = 6, category?: string) {
  return lastMonths(today, count).map((m) => {
    const rows = spendByCategory(txns, bills, m);
    const total = category ? rows.find((r) => r.category === category)?.total ?? 0 : rows.reduce((s, r) => s + r.total, 0);
    return { month: m, label: monthLabel(m), total };
  });
}

export function topCounterparties(txns: HomeTxn[], bills: HomeBill[], limit = 5) {
  const rest = billRest(paidByBill(txns));
  const totals = new Map<string, number>();
  const add = (n: string | null, v: number) => { const k = (n || "").trim(); if (k && v > 0) totals.set(k, (totals.get(k) ?? 0) + v); };
  txns.filter(confirmedOut).forEach((t) => add(t.counterparty || t.description, Number(t.amount)));
  bills.filter((b) => billCounts(b)).forEach((b) => add(b.vendor, rest(b)));
  return [...totals.entries()].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total).slice(0, limit);
}

export function incomeBySource(txns: HomeTxn[]) {
  const totals = new Map<string, number>();
  txns.filter(confirmedIn).forEach((t) => {
    const k = t.category || t.counterparty || "Other";
    totals.set(k, (totals.get(k) ?? 0) + Number(t.amount));
  });
  return [...totals.entries()].map(([source, total]) => ({ source, total })).sort((a, b) => b.total - a.total);
}


/** Sales (money in) in a month: confirmed incoming transactions. */
export function salesInMonth(txns: HomeTxn[], month: string): number {
  return txns.filter((t) => confirmedIn(t) && monthKey(t.txn_date) === month).reduce((s, t) => s + Number(t.amount), 0);
}

/** Sales, expenses and profit for one month, kept apart so the owner sees both sides. */
export function monthSummary(txns: HomeTxn[], bills: HomeBill[], month: string) {
  const sales = salesInMonth(txns, month);
  const expenses = spendInMonth(txns, bills, month);
  return { sales, expenses, profit: sales - expenses };
}

/** Sales and expenses side by side for the last `count` months, oldest first. */
export function salesVsExpensesByMonth(txns: HomeTxn[], bills: HomeBill[], today: Date, count = 6) {
  return lastMonths(today, count).map((m) => ({ month: m, label: monthLabel(m), ...monthSummary(txns, bills, m) }));
}

/** The month before a "YYYY-MM" key. */
export function prevMonthKey(month: string): string {
  const d = parseDate(`${month}-01`);
  return isoDate(new Date(d.getFullYear(), d.getMonth() - 1, 1)).slice(0, 7);
}

/** Change from last month as a whole percent, or null when last month was zero. */
export function pctChange(now: number, before: number): number | null {
  if (!before) return null;
  return Math.round(((now - before) / Math.abs(before)) * 100);
}

/** Everything the monthly report shows, for one "YYYY-MM" month. */
export function monthlyReport(txns: HomeTxn[], bills: HomeBill[], month: string, limit = 5) {
  const rest = billRest(paidByBill(txns));
  const sum = monthSummary(txns, bills, month);
  const customers = new Map<string, number>();
  txns.filter((t) => confirmedIn(t) && monthKey(t.txn_date) === month).forEach((t) => {
    const k = (t.counterparty || "Not named").trim();
    customers.set(k, (customers.get(k) ?? 0) + Number(t.amount));
  });
  const vendors = new Map<string, number>();
  txns.filter((t) => confirmedOut(t) && monthKey(t.txn_date) === month).forEach((t) => {
    const k = (t.counterparty || t.description || "Not named").trim();
    vendors.set(k, (vendors.get(k) ?? 0) + Number(t.amount));
  });
  bills.filter((b) => billCounts(b) && b.bill_date && monthKey(b.bill_date) === month && rest(b) > 0).forEach((b) => {
    const k = (b.vendor || "Not named").trim();
    vendors.set(k, (vendors.get(k) ?? 0) + rest(b));
  });
  const top = (m: Map<string, number>) => [...m.entries()].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total).slice(0, limit);
  const due = owedBills(bills, txns).filter((b) => b.status === "unpaid" && b.due_date && monthKey(b.due_date) <= month)
    .sort((a, b) => a.due_date!.localeCompare(b.due_date!));
  return { ...sum, categories: spendByCategory(txns, bills, month).slice(0, limit), customers: top(customers), vendors: top(vendors), due };
}
