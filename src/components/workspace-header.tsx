import { useUploadProgress } from "@/lib/upload-store";
import { Link, useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { TOUR_MENU_EVENT } from "@/lib/tour";
import {
  ArrowLeft, BarChart3, ChevronDown, ClipboardCheck, FileSpreadsheet, FileText, Home, Landmark, LogOut, Menu, MoreHorizontal,
  Settings, Shield, Target, TrendingDown, TrendingUp, Upload, X, type LucideIcon,
  ReceiptText,
  LoaderCircle, Images,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CommandPalette } from "@/components/command-palette";
import { supabase } from "@/lib/supabase";
import { loadIsAdmin, useWorkspace } from "@/lib/workspace";
import { isActive, navFor, type NavItem } from "@/lib/nav";
import { useTourHighlight } from "@/components/welcome-tour";
import { ThemeToggle } from "@/components/theme-toggle";

const ICONS: Record<NavItem["icon"], LucideIcon> = {
  home: Home, upload: Upload, review: ClipboardCheck, sales: TrendingUp, expenses: TrendingDown, tax: Landmark,
  insights: BarChart3, statements: FileSpreadsheet, settings: Settings, goals: Target, report: FileText, invoice: ReceiptText, documents: Images,
};

const navClass = "inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const activeNavClass = "inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold bg-accent text-accent-foreground ring-1 ring-primary/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function NavLink({ item, active, onClick, extra = "", hl = "", showIcon = false }: { item: NavItem; active: boolean; onClick?: () => void; extra?: string; hl?: string; showIcon?: boolean }) {
  const Icon = ICONS[item.icon];
  return (
    <Link
      to={item.to}
      search={item.to === "/records" && item.tab ? { tab: item.tab } : {}}
      onClick={onClick}
      data-tour-nav={item.label}
      aria-current={active ? "page" : undefined}
      className={(active ? activeNavClass : navClass) + extra + hl}
    >
      {showIcon && <Icon className="h-4 w-4" aria-hidden />} {item.label}
    </Link>
  );
}

export function WorkspaceHeader() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const hl = useTourHighlight();
  const admin = useQuery({ queryKey: ["is-admin"], queryFn: loadIsAdmin, staleTime: 5 * 60_000 });
  const w = useWorkspace();
  const ready = Boolean(w.data);
  const nav = navFor(w.data?.business.account_type, w.data?.membership.role);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", search: {}, replace: true });
  }

  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = useLocation({ select: (l) => l.pathname });
  const tab = useLocation({ select: (l) => (l.search as { tab?: string }).tab });
  const active = (i: NavItem) => isActive(i, pathname, tab);
  function goBack() {
    if (router.history.canGoBack()) router.history.back();
    else navigate({ to: "/app" });
  }
  const close = () => { setMenuOpen(false); setMoreOpen(false); };

  // The tour opens the ☰ menu or "More" when the item it's pointing at lives inside one.
  useEffect(() => {
    const on = (e: Event) => {
      const want = (e as CustomEvent).detail;
      if (want === "menu") setMenuOpen(true);
      else if (want === "more") setMoreOpen(true);
      else close();
    };
    window.addEventListener(TOUR_MENU_EVENT, on);
    return () => window.removeEventListener(TOUR_MENU_EVENT, on);
  }, []);

  useEffect(() => {
    if (!moreOpen) return;
    const onDown = (e: MouseEvent) => { if (!moreRef.current?.contains(e.target as Node)) setMoreOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMoreOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [moreOpen]);

  const moreItems = [...nav.more];
  const moreActive = moreItems.some(active) || pathname === "/admin";

  return (
    <>
    <header className="glass-header sticky top-0 z-40 border-b border-border print:hidden">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-5">
        <div className="flex items-center gap-2">
          {ready && (
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              aria-label="Open menu"
              data-tour-nav="Menu"
              className="-ml-1 inline-flex items-center rounded-md p-2 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
            >
              <Menu className="h-6 w-6" aria-hidden />
            </button>
          )}
          <Link to="/app" onClick={close} className="text-lg font-bold tracking-tight">
            Invoice<span className="text-gradient">IQ</span>
          </Link>
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          {ready && (
            <nav className="hidden items-center gap-1 lg:flex" aria-label="Workspace">
              {nav.main.map((i) => <NavLink key={i.label} item={i} active={active(i)} hl={hl(i.label)} />)}
              {(moreItems.length > 0 || admin.data) && (
                <div className="relative" ref={moreRef}>
                  <button type="button" onClick={() => setMoreOpen((v) => !v)} aria-expanded={moreOpen} aria-haspopup="menu" data-tour-nav="More"
                    className={moreActive ? activeNavClass : navClass}>
                    More <ChevronDown className="h-4 w-4" aria-hidden />
                  </button>
                  {moreOpen && (
                    <div role="menu" className="absolute right-0 z-50 mt-1 w-52 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg">
                      {moreItems.map((i) => <NavLink key={i.label} item={i} active={active(i)} onClick={close} extra=" flex w-full" showIcon />)}
                      {admin.data && <Link to="/admin" onClick={close} className={navClass + " flex w-full"}><Shield className="h-4 w-4" aria-hidden /> Admin</Link>}
                    </div>
                  )}
                </div>
              )}
            </nav>
          )}
          <UploadProgressPill />
          {ready && <CommandPalette nav={nav} business={w.data!.business.account_type !== "personal"} canEdit={w.data!.membership.role === "owner" || w.data!.membership.role === "accountant"} />}
          <ThemeToggle />
          <button onClick={signOut} className="hidden rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:inline-block">
            Sign out
          </button>
          {!ready && (
            <button onClick={signOut} className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted lg:hidden">Sign out</button>
          )}
        </div>
      </div>
    </header>
      {ready && menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" onClick={close} className="absolute inset-0 bg-foreground/40" />
          <nav id="mobile-menu" aria-label="Workspace" className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col gap-1 overflow-y-auto bg-background p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <Link to="/app" onClick={close} className="text-lg font-bold tracking-tight">Invoice<span className="text-gradient">IQ</span></Link>
              <button type="button" onClick={close} aria-label="Close menu" className="rounded-md p-2 hover:bg-muted"><X className="h-5 w-5" aria-hidden /></button>
            </div>
            {nav.main.map((i) => <NavLink key={i.label} item={i} active={active(i)} onClick={close} extra=" flex py-3 text-base" hl={hl(i.label)} showIcon />)}
            {moreItems.length > 0 && <p className="mt-3 px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">More</p>}
            {moreItems.map((i) => <NavLink key={i.label} item={i} active={active(i)} onClick={close} extra=" flex py-3 text-base" hl={hl(i.label)} showIcon />)}
            {admin.data && <Link to="/admin" onClick={close} className={navClass + " flex py-3 text-base"}><Shield className="h-4 w-4" aria-hidden /> Admin</Link>}
            <button onClick={signOut} className="mt-auto inline-flex items-center gap-2 rounded-md border border-border px-3 py-3 text-base font-medium hover:bg-muted">
              <LogOut className="h-4 w-4" aria-hidden /> Sign out
            </button>
          </nav>
        </div>
      )}
      {ready && (
        <nav id="bottom-tabs" aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 grid print:hidden border-t border-border bg-background pb-[env(safe-area-inset-bottom)] lg:hidden"
          style={{ gridTemplateColumns: `repeat(${nav.bottom.length + (nav.main.length > nav.bottom.length || nav.more.length ? 1 : 0)}, minmax(0, 1fr))` }}>
          {nav.bottom.map((i) => {
            const Icon = ICONS[i.icon];
            const on = active(i);
            return (
              <Link key={i.label} to={i.to} search={i.to === "/records" && i.tab ? { tab: i.tab } : {}} data-tour-nav={i.label} onClick={close}
                className={`flex flex-col items-center gap-0.5 py-2 text-xs font-medium ${on ? "text-primary" : "text-muted-foreground"}`}
                aria-current={on ? "page" : undefined}>
                <Icon className="h-5 w-5" aria-hidden /> {i.label}
              </Link>
            );
          })}
          {(nav.main.length > nav.bottom.length || nav.more.length > 0) && (
            <button type="button" onClick={() => setMenuOpen(true)} className="flex flex-col items-center gap-0.5 py-2 text-xs font-medium text-muted-foreground">
              <MoreHorizontal className="h-5 w-5" aria-hidden /> More
            </button>
          )}
        </nav>
      )}
      {pathname !== "/app" && (
        <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-5 print:hidden">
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

/** While bills are read in the background, a small "Reading 3 of 50" pill that leads back to Upload. */
function UploadProgressPill() {
  const p = useUploadProgress();
  if (!p.working) return null;
  return (
    <Link to="/upload" className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground" title="Bills being read">
      <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden />
      <span className="hidden sm:inline">Reading bills</span> {p.total - p.working}/{p.total}
    </Link>
  );
}
