import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Lock, MailWarning } from "lucide-react";
import { WorkspaceHeader } from "@/components/workspace-header";
import { useWorkspace, type Workspace } from "@/lib/workspace";
import { isVerified, useAuthUser } from "@/lib/verify";
import { useTourHighlight } from "@/components/welcome-tour";
import { OWNER_ONLY_MESSAGE, isOwner } from "@/lib/settings";

const tabClass = "rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground";
const activeTabClass = "rounded-md px-3 py-2 text-sm font-medium bg-accent text-accent-foreground";

/**
 * Shell for every Settings page: header, tabs, loading/error/no-account states and,
 * for owner-only pages, the "Only the owner can see this" message for other roles.
 */
export function SettingsLayout({
  title,
  intro,
  ownerOnly = false,
  children,
}: {
  title: string;
  intro?: string;
  ownerOnly?: boolean;
  children: (workspace: Workspace) => ReactNode;
}) {
  const q = useWorkspace();
  const owner = isOwner(q.data?.membership.role);
  const hl = useTourHighlight();
  const user = useAuthUser();
  const verified = user.isPending || isVerified(user.data);

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <WorkspaceHeader />
      <main className="mx-auto max-w-4xl px-4 pb-16 pt-8 sm:px-5">
        <p className="text-sm font-medium text-primary">Settings</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">{title}</h1>
        {!verified && (
          <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-review bg-review-soft px-4 py-3 text-sm text-review">
            <span className="flex items-center gap-2 font-medium"><MailWarning className="h-4 w-4 shrink-0" aria-hidden /> Your email isn't verified yet. Verify it so you can always get back into your account.</span>
            <Link to="/settings/account" className="rounded-md bg-background px-3 py-1.5 font-medium text-foreground hover:bg-muted">Verify now</Link>
          </div>
        )}
        {intro && <p className="mt-2 text-muted-foreground">{intro}</p>}

        {q.data && (
          <nav className="mt-6 flex flex-wrap gap-1 border-b border-border pb-3" aria-label="Settings">
            {owner && <Link to="/settings/plan" data-tour-nav="Plan" className={tabClass + hl("Plan")} activeProps={{ className: activeTabClass }}>Plan</Link>}
            {q.data.membership.role !== "tax_filer" && <Link to="/settings/bank-emails" data-tour-nav="Bank emails" className={tabClass + hl("Bank emails")} activeProps={{ className: activeTabClass }}>Bank emails</Link>}
            {q.data.membership.role !== "tax_filer" && <Link to="/settings/chat-apps" data-tour-nav="Chat apps" className={tabClass + hl("Chat apps")} activeProps={{ className: activeTabClass }}>Chat apps</Link>}
            {owner && <Link to="/settings/team" data-tour-nav="Team" className={tabClass + hl("Team")} activeProps={{ className: activeTabClass }}>Team</Link>}
            <Link to="/settings/account" className={tabClass} activeProps={{ className: activeTabClass }}>
              Account{!verified && <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-review align-middle" aria-label="(not verified)" />}
            </Link>
            {owner && <Link to="/settings/delete" className={tabClass} activeProps={{ className: activeTabClass }}>Delete account</Link>}
          </nav>
        )}

        <div className="mt-6">
          {q.isPending ? (
            <div className="h-48 animate-pulse rounded-2xl bg-muted" aria-label="Loading" />
          ) : q.isError ? (
            <p className="rounded-xl border border-destructive p-5 text-destructive">We couldn't load your account. Please refresh.</p>
          ) : !q.data ? (
            <div className="rounded-xl border border-border p-6">
              <p>Set up your account first.</p>
              <Link to="/app" className="mt-4 inline-block rounded-md bg-primary px-4 py-2.5 font-medium text-primary-foreground">Finish setup</Link>
            </div>
          ) : ownerOnly && !owner ? (
            <OwnerOnly />
          ) : (
            children(q.data)
          )}
        </div>
      </main>
    </div>
  );
}

export function OwnerOnly() {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-border bg-card p-6">
      <Lock className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
      <p>{OWNER_ONLY_MESSAGE}</p>
    </div>
  );
}
