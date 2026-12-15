import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Menu, X } from "lucide-react";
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

  const [menuOpen, setMenuOpen] = useState(false);
  const close = () => setMenuOpen(false);

  const links = (extra: string) => (
    <>
      <Link to="/upload" onClick={close} className={navClass + extra + hl("Upload")} activeProps={{ className: activeNavClass + extra }}>Upload</Link>
      <Link to="/review" onClick={close} className={navClass + extra + hl("Review")} activeProps={{ className: activeNavClass + extra }}>Review</Link>
      <Link to="/records" search={{}} onClick={close} className={navClass + extra + hl("Records")} activeProps={{ className: activeNavClass + extra }}>Records</Link>
      <Link to="/insights" onClick={close} className={navClass + extra + hl("Insights")} activeProps={{ className: activeNavClass + extra }}>Insights</Link>
      <Link to="/statements" onClick={close} className={navClass + extra + hl("Statements")} activeProps={{ className: activeNavClass + extra }}>Statements</Link>
      <Link to="/tax-pack" onClick={close} className={navClass + extra + hl("Tax pack")} activeProps={{ className: activeNavClass + extra }}>Tax pack</Link>
      <Link to="/settings" onClick={close} className={navClass + extra + hl("Settings")} activeProps={{ className: activeNavClass + extra }}>Settings</Link>
      <Link to="/help" onClick={close} className={navClass + extra} activeProps={{ className: activeNavClass + extra }}>Help</Link>
      {admin.data && <Link to="/admin" onClick={close} className={navClass + extra} activeProps={{ className: activeNavClass + extra }}>Admin</Link>}
    </>
  );

  return (
    <header className="border-b border-border bg-background">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-5">
        <Link to="/app" onClick={close} className="text-lg font-bold tracking-tight">
          Invoice<span className="text-primary">IQ</span>
        </Link>
        <div className="flex items-center gap-1 sm:gap-2">
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Workspace">{links("")}</nav>
          <button onClick={signOut} className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted">
            Sign out
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            className="rounded-md border border-border p-2 hover:bg-muted lg:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav id="mobile-menu" aria-label="Workspace" className="flex flex-col gap-1 border-t border-border px-4 py-3 lg:hidden">
          {links(" block py-3 text-base")}
        </nav>
      )}
    </header>
  );
}
