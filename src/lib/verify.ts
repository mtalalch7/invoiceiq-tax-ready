import { useQuery } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

/** Providers that prove the email by themselves (signing in with them = verified). */
export const TRUSTED_PROVIDERS = ["google", "apple"];

export function isVerified(user: Pick<User, "app_metadata" | "user_metadata"> | null | undefined): boolean {
  if (!user) return false;
  const providers: string[] = (user.app_metadata?.["providers"] as string[] | undefined) ?? [user.app_metadata?.["provider"] as string].filter(Boolean);
  if (providers.some((p) => TRUSTED_PROVIDERS.includes(p))) return true;
  return user.user_metadata?.["email_verified_by_link"] === true;
}

/** Sign-in methods recorded in a Supabase access token (amr claim). */
export function tokenMethods(accessToken: string): { method: string; timestamp: number }[] {
  try {
    const part = accessToken.split(".")[1] ?? "";
    const json = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
    return Array.isArray(json.amr) ? json.amr : [];
  } catch {
    return [];
  }
}

/** True when this session was opened from an email link in the last 30 minutes. */
export function openedFromEmailLink(accessToken: string, nowSec = Date.now() / 1000): boolean {
  return tokenMethods(accessToken).some((a) => ["otp", "magiclink", "email/signup"].includes(a.method) && nowSec - a.timestamp < 30 * 60);
}

export function useAuthUser() {
  return useQuery({ queryKey: ["auth-user"], queryFn: async () => (await supabase.auth.getUser()).data.user ?? null });
}

/** Which social sign-ins are switched on in Supabase (public settings endpoint). */
export async function loadEnabledProviders(): Promise<{ google: boolean; apple: boolean }> {
  try {
    const url = import.meta.env["VITE_SUPABASE_URL"] as string;
    const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string;
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
    if (!res.ok) return { google: false, apple: false };
    const s = await res.json();
    return { google: s?.external?.google === true, apple: s?.external?.apple === true };
  } catch {
    return { google: false, apple: false };
  }
}
