import { supabase } from "@/lib/supabase";

/**
 * Accountant referral codes. Every login has a code made from its user id ("IQ" + 6 hex letters),
 * worked out the same way in the database (referral_codes.sql), so no table of codes is needed.
 * A client enters their accountant's code at sign-up; it is saved on their business as referred_by.
 */
export const PENDING_REFERRAL_KEY = "invoiceiq-referral-code";
export const REFERRAL_DISCOUNT = "10% off the first 3 months";

export function referralCodeFor(userId: string): string {
  return `IQ${userId.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
}

/** Upper-case, drop spaces and dashes. Returns null unless it looks like IQ + 6 hex letters. */
export function normalizeReferralCode(raw: string | null | undefined): string | null {
  const code = (raw ?? "").toUpperCase().replace(/[\s-]+/g, "");
  return /^IQ[0-9A-F]{6}$/.test(code) ? code : null;
}

export function referralLink(origin: string, code: string): string {
  return `${origin}/auth?mode=signup&ref=${encodeURIComponent(code)}`;
}

export function rememberPendingReferral(code: string | null): void {
  try {
    if (code) localStorage.setItem(PENDING_REFERRAL_KEY, code);
    else localStorage.removeItem(PENDING_REFERRAL_KEY);
  } catch { /* private mode */ }
}

export function pendingReferral(): string | null {
  try { return normalizeReferralCode(localStorage.getItem(PENDING_REFERRAL_KEY)); } catch { return null; }
}

/** True when the database functions from referral_codes.sql haven't been added yet. */
export function referralNotSetUp(e: { code?: string; message?: string } | null | undefined): boolean {
  return !!e && (e.code === "PGRST202" || e.code === "42883" || /could not find the function/i.test(e.message ?? ""));
}

export function referralErrorText(e: { code?: string; message?: string }): string {
  if (referralNotSetUp(e)) return "Accountant codes aren't switched on yet. Your team needs to run referral_codes.sql.";
  const m = e.message ?? "";
  if (/own code/i.test(m)) return "That's your own code. Enter your accountant's code instead.";
  if (/invalid/i.test(m)) return "That code doesn't look right. It starts with IQ and has 8 letters and numbers.";
  if (/already/i.test(m)) return "This account already has an accountant's code.";
  if (/owner/i.test(m)) return "Only the owner can add an accountant's code.";
  return m || "We couldn't save the code. Please try again.";
}

export async function applyReferralCode(businessId: string, code: string): Promise<void> {
  const { error } = await supabase.rpc("set_referral_code" as never, { p_business: businessId, p_code: code } as never);
  if (error) throw error;
}

export type ReferredClient = { business_name: string; account_type: string; plan: string };

/** Accounts that signed up with the current user's code. null = the SQL hasn't been run yet. */
export async function loadReferredClients(): Promise<ReferredClient[] | null> {
  const { data, error } = await supabase.rpc("my_referred_clients" as never);
  if (error) { if (referralNotSetUp(error)) return null; throw error; }
  return (data ?? []) as ReferredClient[];
}

export async function loadMyReferredBy(businessId: string): Promise<string | null | undefined> {
  const { data, error } = await supabase.from("businesses").select("referred_by" as "id").eq("id", businessId).maybeSingle();
  if (error) return undefined; // column not added yet
  return ((data as unknown as { referred_by?: string | null } | null)?.referred_by) ?? null;
}
