import { createFileRoute, Navigate } from "@tanstack/react-router";
import { SettingsLayout } from "@/components/settings-layout";
import { isOwner } from "@/lib/settings";

export const Route = createFileRoute("/_authenticated/settings/")({
  head: () => ({
    meta: [
      { title: "Settings — InvoiceIQ" },
      { name: "description", content: "Your InvoiceIQ settings." },
      { property: "og:title", content: "Settings — InvoiceIQ" },
      { property: "og:description", content: "Your InvoiceIQ settings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SettingsHome,
});

function SettingsHome() {
  return (
    <SettingsLayout title="Settings">
      {(w) => (isOwner(w.membership.role) ? <Navigate to="/settings/plan" replace />
        : w.membership.role !== "tax_filer" ? <Navigate to="/settings/bank-emails" replace /> : <Navigate to="/settings/account" replace />)}
    </SettingsLayout>
  );
}
