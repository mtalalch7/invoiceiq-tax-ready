import { supabase } from "@/lib/supabase";
import { addDays, isoDate, type Goal, type HomeBill, type HomeTxn } from "@/lib/insights";

export type HomeData = { bills: HomeBill[]; txns: HomeTxn[]; goals: Goal[]; reviewCount: number; monthlyReads: number | null };

/** Bills, last year of transactions, goals, review count and plan limit for one business. */
export async function loadHomeData(businessId: string, planId: string): Promise<HomeData> {
  const since = isoDate(addDays(new Date(), -400));
  const [bills, txns, goals, billReview, txnReview, plan] = await Promise.all([
    supabase.from("bills").select("id, vendor, bill_date, due_date, total, category, status").eq("business_id", businessId).limit(2000),
    supabase.from("transactions").select("id, txn_date, direction, amount, category, counterparty, description, status, bill_id")
      .eq("business_id", businessId).gte("txn_date", since).limit(5000),
    supabase.from("goals").select("id, name, target, saved, target_date").eq("business_id", businessId),
    supabase.from("bills").select("id", { count: "exact", head: true }).eq("business_id", businessId).eq("status", "needs_review"),
    supabase.from("transactions").select("id", { count: "exact", head: true }).eq("business_id", businessId).eq("status", "needs_review"),
    supabase.from("plans").select("monthly_reads").eq("id", planId).maybeSingle(),
  ]);
  if (bills.error) throw bills.error;
  if (txns.error) throw txns.error;
  return {
    bills: (bills.data ?? []) as HomeBill[],
    txns: (txns.data ?? []) as HomeTxn[],
    goals: goals.error ? [] : ((goals.data ?? []) as Goal[]),
    reviewCount: (billReview.count ?? 0) + (txnReview.count ?? 0),
    monthlyReads: plan.data?.monthly_reads ?? null,
  };
}
