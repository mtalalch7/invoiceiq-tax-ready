import { createFileRoute, Link } from "@tanstack/react-router";
import { EmailInput } from "@/components/email-input";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { SettingsLayout } from "@/components/settings-layout";
import { supabase } from "@/lib/supabase";
import type { Workspace } from "@/lib/workspace";
import { INVITE_ROLES, ROLE_LABEL, invitableRoles, validInviteEmail, type Plan } from "@/lib/settings";

export const Route = createFileRoute("/_authenticated/settings/team")({
  head: () => ({
    meta: [
      { title: "Team — InvoiceIQ" },
      { name: "description", content: "Invite your accountant or tax filer to InvoiceIQ." },
      { property: "og:title", content: "Team — InvoiceIQ" },
      { property: "og:description", content: "Invite your accountant or tax filer to InvoiceIQ." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: TeamPage,
});

type Member = { user_id: string; email: string | null; role: string };
type Invite = { id: string; email: string; role: string; created_at: string };

async function loadTeam(businessId: string, planId: string) {
  const [members, invites, plan, me] = await Promise.all([
    supabase.from("members").select("user_id, email, role").eq("business_id", businessId),
    supabase.from("invites").select("id, email, role, created_at").eq("business_id", businessId).order("created_at", { ascending: false }),
    supabase.from("plans").select("id, label, price_pkr, monthly_reads, bank_emails, export_excel, invite_roles").eq("id", planId).maybeSingle(),
    supabase.auth.getUser(),
  ]);
  if (members.error) throw members.error;
  if (invites.error) throw invites.error;
  return {
    members: (members.data ?? []) as Member[],
    invites: (invites.data ?? []) as Invite[],
    plan: (plan.data ?? null) as Plan | null,
    myId: me.data.user?.id ?? null,
  };
}

function TeamPage() {
  return (
    <SettingsLayout title="Team" intro="Give your accountant or tax filer their own login. They see your records, not your settings." ownerOnly>
      {(w) => <Team workspace={w} />}
    </SettingsLayout>
  );
}

const inputClass = "mt-1 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-ring";

function Team({ workspace }: { workspace: Workspace }) {
  const qc = useQueryClient();
  const businessId = workspace.business.id;
  const key = ["team", businessId];
  const q = useQuery({ queryKey: key, queryFn: () => loadTeam(businessId, workspace.business.plan) });
  const roles = invitableRoles(q.data?.plan);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>(INVITE_ROLES[0].value);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const invite = useMutation({
    mutationFn: async () => {
      const clean = email.trim().toLowerCase();
      if (!validInviteEmail(clean)) throw new Error("Enter a valid email address.");
      if (q.data?.members.some((m) => m.email?.toLowerCase() === clean)) throw new Error("This person is already on your team.");
      if (q.data?.invites.some((i) => i.email.toLowerCase() === clean)) throw new Error("This person is already invited.");
      const chosen = roles.some((r) => r.value === role) ? role : roles[0]?.value;
      if (!chosen) throw new Error("Your plan doesn't include team members.");
      const { error: e } = await supabase.from("invites").insert({ business_id: businessId, email: clean, role: chosen });
      if (e) throw e;
      return clean;
    },
    onMutate: () => { setError(null); setNotice(null); },
    onError: (e: Error) => setError(e.message),
    onSuccess: (clean) => {
      setEmail("");
      toast.success("Invite saved");
      setNotice(`Invite saved. Ask ${clean} to sign up on InvoiceIQ with this email; they join your team automatically.`);
      return qc.invalidateQueries({ queryKey: key });
    },
  });

  const removeMember = useMutation({
    mutationFn: async (userId: string) => {
      const { data, error: e } = await supabase.from("members").delete().eq("business_id", businessId).eq("user_id", userId).select("user_id");
      if (e) throw e;
      if (!data?.length) throw new Error("We couldn't remove this member.");
    },
    onMutate: () => { setError(null); setNotice(null); },
    onError: (e: Error) => setError(e.message),
    onSuccess: () => { toast.success("Member removed"); return qc.invalidateQueries({ queryKey: key }); },
  });

  const cancelInvite = useMutation({
    mutationFn: async (id: string) => {
      const { data, error: e } = await supabase.from("invites").delete().eq("id", id).select("id");
      if (e) throw e;
      if (!data?.length) throw new Error("We couldn't cancel this invite.");
    },
    onMutate: () => { setError(null); setNotice(null); },
    onError: (e: Error) => setError(e.message),
    onSuccess: () => { toast.success("Invite cancelled"); return qc.invalidateQueries({ queryKey: key }); },
  });

  if (q.isPending) return <div className="h-48 animate-pulse rounded-2xl bg-muted" aria-label="Loading team" />;
  if (q.isError) return <p className="rounded-xl border border-destructive p-5 text-destructive">We couldn't load your team. Please refresh.</p>;

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">Invite someone</h2>
        {roles.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Your plan doesn't include team members. <Link to="/settings/plan" className="font-medium text-primary underline">See plans</Link>
          </p>
        ) : (
          <form className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); invite.mutate(); }}>
            <label className="block text-sm font-medium">Email
              <EmailInput className={inputClass} value={email} onValueChange={setEmail} placeholder="name@example.com" maxLength={200} />
            </label>
            <label className="block text-sm font-medium">Role
              <select className={inputClass} value={role} onChange={(e) => setRole(e.target.value)}>
                {roles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </label>
            <button disabled={invite.isPending} className="rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
              {invite.isPending ? "Inviting…" : "Invite"}
            </button>
          </form>
        )}
        <p className="mt-3 text-xs text-muted-foreground">Accountants can review and export records. Tax filers can view records and the tax pack.</p>
      </section>

      {error && <p className="rounded-md border border-destructive p-3 text-sm text-destructive">{error}</p>}
      {notice && <p className="rounded-md border border-primary bg-accent p-3 text-sm">{notice}</p>}

      <section>
        <h2 className="text-lg font-semibold">Members</h2>
        <ul className="mt-3 divide-y divide-border rounded-xl border border-border">
          {q.data.members.map((m) => (
            <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{m.email ?? "Member"}{m.user_id === q.data.myId && <span className="text-muted-foreground"> (you)</span>}</p>
                <p className="text-sm text-muted-foreground">{ROLE_LABEL[m.role] ?? m.role}</p>
              </div>
              {m.role !== "owner" && m.user_id !== q.data.myId && (
                <button
                  onClick={() => { if (window.confirm(`Remove ${m.email ?? "this member"} from your team?`)) removeMember.mutate(m.user_id); }}
                  disabled={removeMember.isPending}
                  className="rounded-md border border-border px-3 py-1.5 text-sm font-medium text-destructive hover:bg-muted disabled:opacity-60"
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {q.data.invites.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold">Waiting to sign up</h2>
          <ul className="mt-3 divide-y divide-border rounded-xl border border-border">
            {q.data.invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{i.email}</p>
                  <p className="text-sm text-muted-foreground">{ROLE_LABEL[i.role] ?? i.role} · invited {i.created_at.slice(0, 10)}</p>
                </div>
                <button onClick={() => cancelInvite.mutate(i.id)} disabled={cancelInvite.isPending} className="rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-muted disabled:opacity-60">
                  Cancel invite
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
