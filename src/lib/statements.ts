/** Tax years and the per-bank-account statement month grid (Pakistan tax year: 1 Jul – 30 Jun). */

export type StatementRow = {
  id: string; bank_name: string | null; account_last4: string | null; period_start: string | null;
  period_end: string | null; received_at: string; status: string; file_path: string | null;
};
export type BankAccountRow = { id: string; bank_name: string; account_last4: string | null; nickname: string | null };
export type MonthState = "received" | "locked" | "missing" | "future";

const MONTHS = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun"];

/** Tax year 2027 runs 1 Jul 2026 – 30 Jun 2027. */
export function currentTaxYear(today: Date): number {
  return today.getMonth() >= 6 ? today.getFullYear() + 1 : today.getFullYear();
}
export function taxYearRange(ty: number) {
  return { start: `${ty - 1}-07-01`, end: `${ty}-06-30` };
}
export function taxYearLabel(ty: number): string {
  return `Tax year ${ty} (1 Jul ${ty - 1} - 30 Jun ${ty})`;
}
export function taxYearMonths(ty: number): { key: string; label: string }[] {
  return MONTHS.map((label, i) => {
    const year = i < 6 ? ty - 1 : ty;
    const month = ((i + 6) % 12) + 1;
    return { key: `${year}-${String(month).padStart(2, "0")}`, label };
  });
}
export function inTaxYear(date: string | null, ty: number): boolean {
  if (!date) return false;
  const { start, end } = taxYearRange(ty);
  const d = date.slice(0, 10);
  return d >= start && d <= end;
}

/** Month keys ("YYYY-MM") a statement covers, from its period, or the month it arrived. */
export function statementMonths(s: Pick<StatementRow, "period_start" | "period_end" | "received_at">): string[] {
  const start = (s.period_start ?? s.period_end ?? s.received_at).slice(0, 7);
  const end = (s.period_end ?? s.period_start ?? s.received_at).slice(0, 7);
  const out: string[] = [];
  let [y, m] = start.split("-").map(Number) as [number, number];
  for (let guard = 0; guard < 24; guard++) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    out.push(key);
    if (key >= end) break;
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out;
}

export function accountKey(bank: string | null, last4: string | null): string {
  return `${(bank ?? "").trim().toLowerCase()}|${(last4 ?? "").trim()}`;
}
export function accountLabel(bank: string | null, last4: string | null, nickname?: string | null): string {
  const base = [bank?.trim() || "Bank", last4 ? `••${last4}` : ""].filter(Boolean).join(" ");
  return nickname ? `${nickname} (${base})` : base;
}

export type GridRow = {
  key: string; label: string; bank_name: string | null; account_last4: string | null;
  months: { key: string; label: string; state: MonthState; statement: StatementRow | null }[];
};

/** One row per bank account (from statements and saved bank accounts), 12 months each. */
export function statementGrid(statements: StatementRow[], accounts: BankAccountRow[], ty: number, today: Date): GridRow[] {
  const rows = new Map<string, GridRow>();
  const months = taxYearMonths(ty);
  const thisMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const ensure = (bank: string | null, last4: string | null, nickname?: string | null) => {
    const key = accountKey(bank, last4);
    if (!rows.has(key)) {
      rows.set(key, {
        key, label: accountLabel(bank, last4, nickname), bank_name: bank, account_last4: last4,
        months: months.map((m) => ({ ...m, state: m.key > thisMonth ? "future" : "missing", statement: null })),
      });
    }
    return rows.get(key)!;
  };
  for (const a of accounts) ensure(a.bank_name, a.account_last4, a.nickname);
  const rank: Record<MonthState, number> = { future: 0, missing: 1, locked: 2, received: 3 };
  for (const s of statements) {
    const state: MonthState | null = s.status === "locked" ? "locked" : s.status === "read" ? "received" : null;
    if (!state) continue;
    const row = ensure(s.bank_name, s.account_last4);
    const covered = new Set(statementMonths(s));
    for (const cell of row.months) {
      if (covered.has(cell.key) && rank[state] > rank[cell.state]) {
        cell.state = state;
        cell.statement = s;
      }
    }
  }
  return [...rows.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/** Months still missing per account, for the tax pack checklist. */
export function missingMonths(grid: GridRow[]) {
  return grid.map((r) => ({ label: r.label, missing: r.months.filter((m) => m.state === "missing").map((m) => m.label), locked: r.months.filter((m) => m.state === "locked").map((m) => m.label) }));
}
