import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { CornerDownLeft, Search } from "lucide-react";
import { commandsFor, filterCommands, type Command } from "@/lib/commands";
import type { Nav } from "@/lib/nav";

/** Ctrl/⌘ K "jump anywhere": type a few letters, press Enter. Also opened from the search button in the header. */
export function CommandPalette({ nav, business, canEdit }: { nav: Nav; business: boolean; canEdit: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const all = useMemo(() => commandsFor(nav, { business, canEdit }), [nav, business, canEdit]);
  const list = filterCommands(all, q);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((v) => !v); }
      else if (e.key === "/" && !open && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) { e.preventDefault(); setOpen(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  useEffect(() => { if (open) { setQ(""); setSel(0); setTimeout(() => inputRef.current?.focus(), 0); } }, [open]);
  useEffect(() => setSel(0), [q]);

  function go(c: Command | undefined) {
    if (!c) return;
    setOpen(false);
    void navigate({ to: c.to as "/app", search: (c.search ?? {}) as never });
    if (c.id === "a-explain" || c.id === "a-ask") setTimeout(() => document.querySelector<HTMLElement>(c.id === "a-explain" ? "[data-explain]" : "[data-tour='ask'] input")?.[c.id === "a-explain" ? "click" : "focus"](), 600);
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Jump anywhere (Ctrl K)" data-tour="jump"
        className="inline-flex items-center gap-2 rounded-full border border-border bg-background/60 px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Search className="h-4 w-4" aria-hidden /><span className="hidden xl:inline">Jump to…</span>
        <kbd className="hidden rounded border border-border px-1.5 text-[10px] font-medium xl:inline">Ctrl K</kbd>
      </button>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Jump anywhere">
          <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="absolute inset-0 bg-foreground/30 backdrop-blur-sm" />
          <div className="rise-in relative w-full max-w-lg overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl">
            <div className="flex items-center gap-2 border-b border-border px-4">
              <Search className="h-5 w-5 text-primary" aria-hidden />
              <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Where to? Try “invoice”, “tax”, “whatsapp”…"
                aria-label="Search pages and actions" aria-controls="cmd-list" aria-activedescendant={list[sel] ? `cmd-${list[sel]!.id}` : undefined}
                className="w-full bg-transparent py-4 text-base outline-hidden placeholder:text-muted-foreground"
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(list.length - 1, s + 1)); }
                  else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
                  else if (e.key === "Enter") { e.preventDefault(); go(list[sel]); }
                  else if (e.key === "Escape") setOpen(false);
                }} />
              <kbd className="rounded border border-border px-1.5 text-[10px] text-muted-foreground">Esc</kbd>
            </div>
            <ul id="cmd-list" role="listbox" className="max-h-80 overflow-y-auto p-2">
              {list.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Nothing matches “{q}”.</li>}
              {list.map((c, i) => (
                <li key={c.id} id={`cmd-${c.id}`} role="option" aria-selected={i === sel}>
                  <button type="button" onMouseEnter={() => setSel(i)} onClick={() => go(c)}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${i === sel ? "bg-accent text-accent-foreground" : ""}`}>
                    <span className="font-medium">{c.label}</span>
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">{c.hint}{i === sel && <CornerDownLeft className="h-3.5 w-3.5" aria-hidden />}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">↑ ↓ to move · Enter to open · Ctrl K or / any time</p>
          </div>
        </div>
      )}
    </>
  );
}
