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
