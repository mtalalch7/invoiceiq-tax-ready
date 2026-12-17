import { createFileRoute, Navigate, Outlet, redirect, useLocation } from "@tanstack/react-router";
import { supabase } from "@/lib/supabase";
import { HelpButton, TourGuide } from "@/components/welcome-tour";
import { useWorkspace } from "@/lib/workspace";
import { needsSetupRedirect } from "@/lib/nav";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
  },
  component: AuthenticatedLayout,
});

/** Until setup is finished, every app page sends the user to the setup steps on /app. */
function AuthenticatedLayout() {
  const pathname = useLocation({ select: (l) => l.pathname });
  const w = useWorkspace();
  if (w.isSuccess && needsSetupRedirect(pathname, Boolean(w.data))) return <Navigate to="/app" replace />;
  return (
    <>
      <Outlet />
      {w.data && <TourGuide />}
      <HelpButton />
    </>
  );
}
