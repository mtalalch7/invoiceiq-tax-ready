import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { LifeBuoy, Send } from "lucide-react";
import { toast } from "sonner";
import { WorkspaceHeader } from "@/components/workspace-header";
import { supabase } from "@/lib/supabase";
import { useWorkspace } from "@/lib/workspace";
import { HELP_MAX, HELP_TOPICS, helpSendError, validateHelpMessage } from "@/lib/help";

export const Route = createFileRoute("/_authenticated/help")({
  head: () => ({
    meta: [
      { title: "Help — InvoiceIQ" },
      { name: "description", content: "Ask the InvoiceIQ team for help." },
      { property: "og:title", content: "Help — InvoiceIQ" },
      { property: "og:description", content: "Ask the InvoiceIQ team for help." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: HelpPage,
});

const input = "w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-ring";

function HelpPage() {
  const ws = useWorkspace();
  const user = useQuery({ queryKey: ["auth-user"], queryFn: async () => (await supabase.auth.getUser()).data.user });
  const [topic, setTopic] = useState<string>(HELP_TOPICS[0]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const invalid = validateHelpMessage(message);
    if (invalid) { setError(invalid); return; }
    setBusy(true); setError(null);
    const { error: e2 } = await supabase.from("support_messages").insert({
      user_id: user.data?.id, email: user.data?.email ?? null, business_id: ws.data?.business.id ?? null, topic, message: message.trim(),
    });
    setBusy(false);
    if (e2) { setError(helpSendError(e2)); return; }
    setSent(true); setMessage("");
    toast.success("Message sent to the InvoiceIQ team");
  }

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <WorkspaceHeader />
      <main className="mx-auto max-w-2xl px-4 pb-16 pt-8 sm:px-5">
        <p className="text-sm font-medium text-primary">Help</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">How can we help?</h1>
        <p className="mt-2 text-muted-foreground">Send a message to the InvoiceIQ team. We reply by email{user.data?.email ? ` to ${user.data.email}` : ""}.</p>

        {sent ? (
          <div className="mt-8 rounded-2xl border border-border bg-card p-6">
            <LifeBuoy className="h-6 w-6 text-primary" aria-hidden />
            <h2 className="mt-3 text-lg font-semibold">Thanks, we've got your message</h2>
            <p className="mt-1 text-sm text-muted-foreground">Someone from the team will get back to you by email.</p>
            <button onClick={() => setSent(false)} className="mt-4 text-sm font-medium text-primary hover:underline">Send another message</button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-4 rounded-2xl border border-border bg-card p-6">
            <label className="block text-sm font-medium">What is it about?
              <select className={`mt-1 ${input}`} value={topic} onChange={(e) => setTopic(e.target.value)}>
                {HELP_TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium">Your message
              <textarea rows={6} maxLength={HELP_MAX} className={`mt-1 ${input}`} value={message} onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us what happened and what you expected. If it's about a bill, add the shop name and date." />
            </label>
            <p className="text-xs text-muted-foreground">{message.length}/{HELP_MAX}</p>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <button disabled={busy} className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
              <Send className="h-4 w-4" aria-hidden /> {busy ? "Sending…" : "Send message"}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
