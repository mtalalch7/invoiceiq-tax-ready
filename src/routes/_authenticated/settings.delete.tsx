import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { SettingsLayout } from "@/components/settings-layout";
import { supabase } from "@/lib/supabase";
import type { Workspace } from "@/lib/workspace";
import { accountDeleteError } from "@/lib/settings";

export const Route = createFileRoute("/_authenticated/settings/delete")({
  head: () => ({
    meta: [
      { title: "Delete my data — InvoiceIQ" },
      { name: "description", content: "Delete your InvoiceIQ account data." },
      { property: "og:title", content: "Delete my data — InvoiceIQ" },
      { property: "og:description", content: "Delete your InvoiceIQ account data." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DeletePage,
});

function DeletePage() {
  return (
    <SettingsLayout title="Delete my data or account" ownerOnly>
      {(w) => <DeleteData workspace={w} />}
    </SettingsLayout>
  );
}

/** Best effort: remove this business's uploaded files from a bucket before the rows go. */
async function removeFolder(bucket: string, folder: string) {
  const { data } = await supabase.storage.from(bucket).list(folder, { limit: 1000 });
  const paths = (data ?? []).filter((f) => f.name).map((f) => `${folder}/${f.name}`);
  if (paths.length) await supabase.storage.from(bucket).remove(paths);
}

function DeleteData({ workspace }: { workspace: Workspace }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { business } = workspace;
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const matches = typed.trim() === business.name.trim();
  const [whole, setWhole] = useState(false);

  async function remove() {
    if (!matches) return;
    setBusy(true);
    setError(null);
    await Promise.all([removeFolder("bills", business.id), removeFolder("statements", business.id)]).catch(() => undefined);
    const { data, error: e } = await supabase.from("businesses").delete().eq("id", business.id).select("id");
    if (e || !data?.length) {
      setBusy(false);
      setError(e?.message ?? "We couldn't delete your data. Please try again.");
      return;
    }
    if (whole) {
      const { error: e2 } = await supabase.rpc("delete_my_account");
      if (e2) {
        setBusy(false);
        setError(accountDeleteError(e2));
        return;
      }
      await qc.cancelQueries();
      qc.clear();
      await supabase.auth.signOut();
      navigate({ to: "/", replace: true });
      return;
    }
    await qc.cancelQueries();
    qc.clear();
    navigate({ to: "/app", replace: true });
  }

  return (
    <div className="rounded-2xl border border-destructive p-5">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden />
        <div>
          <h2 className="font-semibold">This deletes everything for {business.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            All bills, transactions, statements, uploaded files, goals and team members are removed for good.
          </p>
        </div>
      </div>
      <fieldset className="mt-5 space-y-2 text-sm">
        <legend className="font-medium">What should we delete?</legend>
        <label className="flex items-start gap-2">
          <input type="radio" name="what" className="mt-1" checked={!whole} onChange={() => setWhole(false)} />
          <span><span className="font-medium">Only my data.</span> Your login stays, so you can sign in and start again.</span>
        </label>
        <label className="flex items-start gap-2">
          <input type="radio" name="what" className="mt-1" checked={whole} onChange={() => setWhole(true)} />
          <span><span className="font-medium">My data and my account.</span> Your login is removed too and you are signed out. You would need to sign up again to use InvoiceIQ.</span>
        </label>
      </fieldset>
      <label className="mt-5 block text-sm font-medium">
        Type <span className="font-semibold">{business.name}</span> to confirm
        <input className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-ring" value={typed} onChange={(e) => setTyped(e.target.value)} />
      </label>
      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
      <button
        onClick={remove}
        disabled={!matches || busy}
        className="mt-4 rounded-md bg-destructive px-5 py-2.5 text-sm font-medium text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50"
      >
        {busy ? "Deleting…" : whole ? "Delete my data and account" : "Delete my data"}
      </button>
    </div>
  );
}
