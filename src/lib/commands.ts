/** "Jump anywhere" (Ctrl/⌘ K): the list of places and actions, and a forgiving search over them. */
import type { Nav } from "@/lib/nav";

export type Command = { id: string; label: string; hint: string; to: string; search?: Record<string, string>; keywords?: string };

export function commandsFor(nav: Nav, opts: { business: boolean; canEdit: boolean }): Command[] {
  const places: Command[] = [...nav.main, ...nav.more].map((i) => ({
    id: `go-${i.label}`, label: i.label, hint: "Go to", to: i.to, ...(i.tab ? { search: { tab: i.tab } } : {}),
  }));
  const actions: Command[] = opts.canEdit ? [
    { id: "a-upload", label: "Upload a bill or receipt", hint: "Action", to: "/upload", keywords: "photo scan add receipt pdf" },
    ...(opts.business ? [{ id: "a-invoice", label: "Make a new invoice", hint: "Action", to: "/invoice", keywords: "bill customer whatsapp send" }] : []),
    { id: "a-uploads", label: "See all uploaded bills and photos", hint: "Go to", to: "/documents", keywords: "gallery images files receipts pictures documents" },
    { id: "a-explain", label: "Explain my month (AI)", hint: "Action", to: "/app", keywords: "summary ai ask month" },
    { id: "a-ask", label: "Ask about my money (AI)", hint: "Action", to: "/app", keywords: "question chat agent" },
    { id: "a-whatsapp", label: "Connect WhatsApp", hint: "Settings", to: "/settings/chat-apps", keywords: "bot phone link" },
    { id: "a-plan", label: "Plan and usage", hint: "Settings", to: "/settings/plan", keywords: "upgrade pro price pass" },
    { id: "a-team", label: "Invite accountant or tax filer", hint: "Settings", to: "/settings/team", keywords: "team role invite" },
    { id: "a-account", label: "Account, theme and referral code", hint: "Settings", to: "/settings/account", keywords: "dark light referral code" },
  ] : [];
  const help: Command[] = [{ id: "a-help", label: "Help", hint: "Support", to: "/help", keywords: "contact message problem" }];
  const seen = new Set<string>();
  return [...actions, ...places, ...help].filter((c) => { const k = c.to + JSON.stringify(c.search ?? {}) + c.label; if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Every word typed must appear in the label, hint or keywords. Labels starting with the query come first. */
export function filterCommands(list: Command[], query: string): Command[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  const hits = list.filter((c) => { const hay = `${c.label} ${c.hint} ${c.keywords ?? ""}`.toLowerCase(); return words.every((w) => hay.includes(w)); });
  const q = query.toLowerCase().trim();
  return hits.sort((a, b) => Number(b.label.toLowerCase().startsWith(q)) - Number(a.label.toLowerCase().startsWith(q)));
}
