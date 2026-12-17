import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { MessageCircle, Send, Trash2 } from "lucide-react";
import { SettingsLayout } from "@/components/settings-layout";
import { supabase } from "@/lib/supabase";
import type { Workspace } from "@/lib/workspace";
import { TELEGRAM_BOT, WHATSAPP_NUMBER, telegramLink, whatsappLink } from "@/lib/chat-channels";

export const Route = createFileRoute("/_authenticated/settings/chat-apps")({
  head: () => ({
    meta: [
      { title: "Chat apps — InvoiceIQ" },
      { name: "description", content: "Send bills to InvoiceIQ on Telegram or WhatsApp." },
      { property: "og:title", content: "Chat apps — InvoiceIQ" },
      { property: "og:description", content: "Send bills to InvoiceIQ on Telegram or WhatsApp." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ChatAppsPage,
});

const card = "rounded-2xl border border-border bg-card p-5";
type Link = { channel: string; chat_id: string; display_name: string | null; created_at: string };

function ChatAppsPage() {
  return (
    <SettingsLayout title="Chat apps" intro="Send a photo of a bill on Telegram or WhatsApp, and it lands in your records like an upload.">
      {(w) => (w.membership.role === "tax_filer" ? <p className={card}>Only the owner or accountant can see this.</p> : <ChatApps workspace={w} />)}
    </SettingsLayout>
  );
}

async function loadLinks(businessId: string): Promise<Link[] | null> {
  const { data, error } = await supabase.from("chat_links" as never).select("channel, chat_id, display_name, created_at").eq("business_id", businessId);
  if (error) return null;
  return (data ?? []) as Link[];
}

function ChatApps({ workspace }: { workspace: Workspace }) {
  const { business } = workspace;
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["chat-links", business.id], queryFn: () => loadLinks(business.id) });
  const remove = useMutation({
    mutationFn: async (l: Link) => {
      const { error } = await supabase.from("chat_links" as never).delete().eq("channel", l.channel).eq("chat_id", l.chat_id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Chat disconnected"); return qc.invalidateQueries({ queryKey: ["chat-links", business.id] }); },
    onError: (e: Error) => { toast.error(e.message); },
  });
  const tg = telegramLink(TELEGRAM_BOT, business.inbox_token);
  const wa = whatsappLink(WHATSAPP_NUMBER, business.inbox_token);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <section className={card}>
          <div className="flex items-center gap-2"><Send className="h-5 w-5 text-primary" aria-hidden /><h2 className="text-lg font-semibold">Telegram</h2></div>
          {tg ? (
            <>
              <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
                <li>Press Connect. Telegram opens our bot.</li>
                <li>Press <b>Start</b>. The bot says which account it's linked to.</li>
                <li>Send a photo of any bill or receipt. The bot replies with what it read.</li>
              </ol>
              <a href={tg} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90">Connect Telegram</a>
            </>
          ) : <p className="mt-3 text-sm text-muted-foreground">Coming soon.</p>}
        </section>
        <section className={card}>
          <div className="flex items-center gap-2"><MessageCircle className="h-5 w-5 text-primary" aria-hidden /><h2 className="text-lg font-semibold">WhatsApp</h2></div>
          {wa ? (
            <>
              <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
                <li>Press Connect. WhatsApp opens with a message ready.</li>
                <li>Send that message as it is. We reply when you're linked.</li>
                <li>Send a photo of any bill or receipt.</li>
              </ol>
              <p className="mt-2 text-xs text-muted-foreground">Test mode: only phone numbers we have added can use WhatsApp for now.</p>
              <a href={wa} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90">Connect WhatsApp</a>
            </>
          ) : <p className="mt-3 text-sm text-muted-foreground">Coming soon.</p>}
        </section>
      </div>
      <section className={card}>
        <h2 className="text-lg font-semibold">Connected chats</h2>
        {q.isPending ? <div className="mt-3 h-16 animate-pulse rounded-xl bg-muted" aria-label="Loading" />
          : q.data === null ? <p className="mt-2 text-sm text-muted-foreground">Chat apps aren't switched on yet.</p>
          : q.data!.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No chats connected yet.</p>
          : (
            <ul className="mt-3 divide-y divide-border">
              {q.data!.map((l) => (
                <li key={l.channel + l.chat_id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span><span className="font-medium capitalize">{l.channel}</span> · {l.display_name || "Chat"} <span className="text-muted-foreground">· since {new Date(l.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span></span>
                  <button onClick={() => remove.mutate(l)} disabled={remove.isPending} aria-label={`Disconnect ${l.channel} chat`} className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"><Trash2 className="h-4 w-4" aria-hidden /></button>
                </li>
              ))}
            </ul>
          )}
        <p className="mt-3 text-xs text-muted-foreground">Anyone with your Connect link can send bills into this account, so don't share it. Disconnect a chat here at any time.</p>
      </section>
    </div>
  );
}
