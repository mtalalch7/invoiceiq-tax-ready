import { Link, useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, BarChart3, Home, List, LogOut, Menu, Upload, X } from "lucide-react";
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
  const router = useRouter();
  const pathname = useLocation({ select: (l) => l.pathname });
  // Go to the previous page; if the user landed here directly (no history in this site), go Home.
  function goBack() {
    if (router.history.canGoBack()) router.history.back();
    else navigate({ to: "/app" });
  }
  const close = () => setMenuOpen(false);

  const links = (extra: string) => (
    <>
      <Link to="/app" onClick={close} aria-label="Home" className={navClass + extra + " inline-flex items-center gap-1.5"} activeOptions={{ exact: true }} activeProps={{ className: activeNavClass + extra + " inline-flex items-center gap-1.5" }}>
        <Home className="h-4 w-4" aria-hidden /> Home
      </Link>
      <Link to="/upload" onClick={close} data-tour-nav="Upload" className={navClass + extra + hl("Upload")} activeProps={{ className: activeNavClass + extra }}>Upload</Link>
      <Link to="/review" onClick={close} data-tour-nav="Review" className={navClass + extra + hl("Review")} activeProps={{ className: activeNavClass + extra }}>Review</Link>
      <Link to="/records" search={{}} onClick={close} data-tour-nav="Records" className={navClass + extra + hl("Records")} activeProps={{ className: activeNavClass + extra }}>Records</Link>
      <Link to="/insights" onClick={close} data-tour-nav="Insights" className={navClass + extra + hl("Insights")} activeProps={{ className: activeNavClass + extra }}>Insights</Link>
      <Link to="/statements" onClick={close} data-tour-nav="Statements" className={navClass + extra + hl("Statements")} activeProps={{ className: activeNavClass + extra }}>Statements</Link>
      <Link to="/tax-pack" onClick={close} data-tour-nav="Tax pack" className={navClass + extra + hl("Tax pack")} activeProps={{ className: activeNavClass + extra }}>Tax pack</Link>
      <Link to="/settings" onClick={close} data-tour-nav="Settings" className={navClass + extra + hl("Settings")} activeProps={{ className: activeNavClass + extra }}>Settings</Link>
      {admin.data && <Link to="/admin" onClick={close} className={navClass + extra} activeProps={{ className: activeNavClass + extra }}>Admin</Link>}
    </>
  );

  const tabs = [
    { to: "/app", label: "Home", icon: Home },
    { to: "/upload", label: "Upload", icon: Upload },
    { to: "/records", label: "Records", icon: List },
    { to: "/insights", label: "Insights", icon: BarChart3 },
  ] as const;

  return (
    <>
    <header className="border-b border-border bg-background">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label="Open menu"
            data-tour-nav="Menu"
            className="-ml-1 inline-flex items-center rounded-md p-2 hover:bg-muted lg:hidden"
          >
            <Menu className="h-6 w-6" aria-hidden />
          </button>
          <Link to="/app" onClick={close} className="text-lg font-bold tracking-tight">
            Invoice<span className="text-primary">IQ</span>
          </Link>
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Workspace">{links("")}</nav>
          <button onClick={signOut} className="hidden rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted lg:inline-block">
            Sign out
          </button>
        </div>
      </div>
    </header>
      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" onClick={close} className="absolute inset-0 bg-foreground/40" />
          <nav id="mobile-menu" aria-label="Workspace" className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col gap-1 overflow-y-auto bg-background p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <Link to="/app" onClick={close} className="text-lg font-bold tracking-tight">Invoice<span className="text-primary">IQ</span></Link>
              <button type="button" onClick={close} aria-label="Close menu" className="rounded-md p-2 hover:bg-muted"><X className="h-5 w-5" aria-hidden /></button>
            </div>
            {links(" block py-3 text-base")}
            <button onClick={signOut} className="mt-auto inline-flex items-center gap-2 rounded-md border border-border px-3 py-3 text-base font-medium hover:bg-muted">
              <LogOut className="h-4 w-4" aria-hidden /> Sign out
            </button>
          </nav>
        </div>
      )}
      <nav id="bottom-tabs" aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] lg:hidden">
        {tabs.map(({ to, label, icon: Icon }) => {
          const active = to === "/app" ? pathname === "/app" : pathname.startsWith(to);
          return (
            <Link key={to} to={to} data-tour-nav={label} {...(to === "/records" ? { search: {} } : {})} onClick={close}
              className={`flex flex-col items-center gap-0.5 py-2 text-xs font-medium ${active ? "text-primary" : "text-muted-foreground"}`}
              aria-current={active ? "page" : undefined}>
              <Icon className="h-5 w-5" aria-hidden /> {label}
            </Link>
          );
        })}
      </nav>
      {pathname !== "/app" && (
        <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-5">
          <button
            type="button"
            onClick={goBack}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back
          </button>
        </div>
      )}
    </>
  );
}
