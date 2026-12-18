import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useWorkspace } from "@/lib/workspace";
import { WHATSAPP_NUMBER } from "@/lib/chat-channels";

/** Is a WhatsApp number linked to this account? Then we can open the InvoiceIQ chat straight away. */
export function useWhatsAppConnected(): boolean {
  const ws = useWorkspace();
  const id = ws.data?.business.id;
  const q = useQuery({
    queryKey: ["chat-links", id, "count"], enabled: Boolean(id), staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.from("chat_links" as never).select("chat_id").eq("business_id", id!).limit(1);
      return !error && (data ?? []).length > 0;
    },
  });
  return q.data === true;
}

/** The InvoiceIQ chat in WhatsApp, with nothing typed. */
export const whatsappChatUrl = () => `https://wa.me/${WHATSAPP_NUMBER}`;

/** "Or send them on WhatsApp": opens the chat if connected, otherwise the WhatsApp setup page. */
export function WhatsAppShortcut({ className = "" }: { className?: string }) {
  const connected = useWhatsAppConnected();
  const inner = <><MessageCircle className="h-4 w-4" aria-hidden /> Or send them on WhatsApp</>;
  const cls = `inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline ${className}`;
  return connected && WHATSAPP_NUMBER
    ? <a href={whatsappChatUrl()} target="_blank" rel="noreferrer" className={cls}>{inner}</a>
    : <Link to="/settings/chat-apps" className={cls}>{inner}</Link>;
}
