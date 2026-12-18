export type Plan = {
  id: string;
  label: string;
  price_pkr: number | null;
  monthly_reads: number;
  bank_emails: boolean;
  export_excel: boolean;
  invite_roles: string[];
};

export const OWNER_ONLY_MESSAGE = "Only the owner can see this.";

export const INVITE_ROLES = [
  { value: "accountant", label: "Accountant" },
  { value: "tax_filer", label: "Tax filer" },
] as const;

export const ROLE_LABEL: Record<string, string> = {
  owner: "Owner",
  accountant: "Accountant",
  tax_filer: "Tax filer",
};

export function isOwner(role: string | null | undefined): boolean {
  return role === "owner";
}

/** Cheapest plan first, so the cards read Free, Student, Business Pro. */
export function sortPlans<T extends Pick<Plan, "price_pkr" | "monthly_reads">>(plans: T[]): T[] {
  return [...plans].sort((a, b) => (a.price_pkr ?? 0) - (b.price_pkr ?? 0) || a.monthly_reads - b.monthly_reads);
}

/** month_usage only counts for the month in usage_month; an older month means nothing used yet. */
export function readsUsedThisMonth(monthUsage: number | null | undefined, usageMonth: string | null | undefined, today = new Date()): number {
  if (!monthUsage) return 0;
  if (!usageMonth) return monthUsage;
  const current = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  return usageMonth.startsWith(current) ? monthUsage : 0;
}

/** Roles the current plan lets the owner invite. */
export function invitableRoles(plan: Pick<Plan, "invite_roles"> | null | undefined) {
  const allowed = plan?.invite_roles ?? [];
  return INVITE_ROLES.filter((r) => allowed.includes(r.value));
}

export function validInviteEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function formatPkr(n: number | null | undefined): string {
  if (n == null) return "—";
  return `Rs ${Number(n).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

/**
 * Plans an account can switch to: set_plan refuses Business Pro for personal (Student)
 * accounts and the Student plan for business accounts, so we don't offer them.
 */
export function plansForAccount<T extends Pick<Plan, "id">>(plans: T[], accountType: string | null | undefined): T[] {
  const personal = accountType === "personal";
  return plans.filter((p) => {
    const id = p.id.toLowerCase();
    return personal ? !id.includes("pro") : !id.includes("student") && !isSeasonPass(id);
  });
}

export function accountTypeLabel(accountType: string | null | undefined): string {
  return accountType === "personal" ? "Student / freelancer account" : "Business account";
}

/** Message when the login could not be removed (the data is already gone by then). */
export function accountDeleteError(e: { code?: string; message?: string }): string {
  if (e.code === "PGRST202" || /could not find the function/i.test(e.message ?? ""))
    return "Your data was deleted, but removing the login isn't switched on yet. Please contact us to remove your login.";
  return `Your data was deleted, but we couldn't remove your login: ${e.message ?? "unknown error"}. Please try again.`;
}

/** The one-time "Tax season pass" (tax_season_pass.sql) for students and freelancers, June to September. */
export function isSeasonPass(planId: string | null | undefined): boolean {
  return (planId ?? "").toLowerCase() === "tax_season";
}
