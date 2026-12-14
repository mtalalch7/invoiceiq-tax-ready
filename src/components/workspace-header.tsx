import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { loadIsAdmin } from "@/lib/workspace";
import { useTourHighlight } from "@/components/welcome-tour";

const navClass = "rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground";
const activeNavClass = "rounded-md px-3 py-2 text-sm font-medium bg-accent text-accent-foreground";

export function WorkspaceHeader() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const hl = useTourHighlight();
  const admin = useQuery({ queryKey: ["is-admin"], queryFn: loadIsAdmin, staleTime: 5 * 60_000 });

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", search: {}, replace: true });
  }

  return (
    <header className="border-b border-border bg-background">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
        <Link to="/app" className="text-lg font-bold tracking-tight">
          Invoice<span className="text-primary">IQ</span>
        </Link>
        <div className="flex items-center gap-1 sm:gap-2">
          <nav className="flex flex-wrap items-center gap-1" aria-label="Workspace">
            <Link to="/upload" className={navClass + hl("Upload")} activeProps={{ className: activeNavClass }}>Upload</Link>
            <Link to="/review" className={navClass + hl("Review")} activeProps={{ className: activeNavClass }}>Review</Link>
            <Link to="/records" search={{}} className={navClass + hl("Records")} activeProps={{ className: activeNavClass }}>Records</Link>
            <Link to="/insights" className={navClass + hl("Insights")} activeProps={{ className: activeNavClass }}>Insights</Link>
            <Link to="/statements" className={navClass + hl("Statements")} activeProps={{ className: activeNavClass }}>Statements</Link>
            <Link to="/tax-pack" className={navClass + hl("Tax pack")} activeProps={{ className: activeNavClass }}>Tax pack</Link>
            <Link to="/settings" className={navClass + hl("Settings")} activeProps={{ className: activeNavClass }}>Settings</Link>
            {admin.data && <Link to="/admin" className={navClass} activeProps={{ className: activeNavClass }}>Admin</Link>}
          </nav>
          <button onClick={signOut} className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted">
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
