import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export type Membership = {
  business_id: string;
  role: string;
};

export async function loadMembership(): Promise<Membership | null> {
  await supabase.rpc("accept_invites");
  const { data: userData } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("members")
    .select("business_id, role")
    .eq("user_id", userData.user?.id ?? "")
    .limit(1);
  if (error) throw error;
  return data?.[0] ?? null;
}

export type Business = {
  id: string;
  name: string;
  account_type: string;
  business_type?: string | null;
  plan: string;
  month_usage: number;
  usage_month: string | null;
  inbox_token: string;
  forwarding_code: string | null;
  cash_balance: number | null;
  allowance_day: number | null;
  monthly_budget: number | null;
};

export type Workspace = { membership: Membership; business: Business };

/** The signed-in user's membership plus their business row, or null before onboarding. */
export async function loadWorkspace(): Promise<Workspace | null> {
  const membership = await loadMembership();
  if (!membership) return null;
  const { data, error } = await supabase
    .from("businesses")
    .select("id, name, account_type, business_type, plan, month_usage, usage_month, inbox_token, forwarding_code, cash_balance, allowance_day, monthly_budget")
    .eq("id", membership.business_id)
    .single();
  if (error) throw error;
  return { membership, business: data as Business };
}

export async function loadIsAdmin(): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_admin");
  if (error) return false;
  return data === true;
}

export function useWorkspace() {
  return useQuery({ queryKey: ["workspace"], queryFn: loadWorkspace });
}
