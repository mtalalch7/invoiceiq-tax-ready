import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  import.meta.env["VITE_SUPABASE_URL"] as string,
  import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string,
  { auth: { persistSession: true, autoRefreshToken: true, storage: typeof window !== "undefined" ? window.localStorage : undefined } },
);
