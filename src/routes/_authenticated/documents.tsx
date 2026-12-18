import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ExternalLink, FileText, ImageOff, Images, Upload, X } from "lucide-react";
import { WorkspaceHeader } from "@/components/workspace-header";
import { useWorkspace } from "@/lib/workspace";
import { supabase } from "@/lib/supabase";
import { formatPkr } from "@/lib/settings";
import { isSampleBill } from "@/lib/uploads";
import { byUploadMonth, DOC_TYPE_LABEL, docType, isPdf, type DocBill, type DocTxn, type DocType } from "@/lib/documents";

export const Route = createFileRoute("/_authenticated/documents")({
  head: () => ({
    meta: [
      { title: "Your uploads — InvoiceIQ" },
      { name: "description", content: "Every bill, receipt and PDF you uploaded, and what InvoiceIQ saved from it." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DocumentsPage,
});

type Doc = DocBill & { type: DocType };
const PAGE = 48;
const FILTERS: (DocType | "all")[] = ["all", "paid", "to_pay", "part_paid", "money_in", "review", "rejected"];
const TONE: Record<DocType, string> = {
  paid: "bg-accent text-accent-foreground", to_pay: "bg-muted text-foreground", part_paid: "bg-review-soft text-review",
  money_in: "bg-accent text-accent-foreground", review: "bg-review-soft text-review", rejected: "bg-muted text-muted-foreground",
};

async function loadDocs(businessId: string): Promise<Doc[]> {
  const [bills, txns] = await Promise.all([
    supabase.from("bills").select("id, vendor, total, bill_date, status, file_path, created_at")
      .eq("business_id", businessId).not("file_path", "is", null).order("created_at", { ascending: false }).limit(1000),
    supabase.from("transactions").select("bill_id, direction, amount, status").eq("business_id", businessId).not("bill_id", "is", null).limit(3000),
  ]);
  if (bills.error) throw bills.error;
  if (txns.error) throw txns.error;
  const t = (txns.data ?? []) as DocTxn[];
  return ((bills.data ?? []) as DocBill[]).filter((b) => !isSampleBill(b.file_path)).map((b) => ({ ...b, type: docType(b, t) }));
}

function DocumentsPage() {
  const ws = useWorkspace();
  const businessId = ws.data?.business.id;
  const docs = useQuery({ queryKey: ["documents", businessId], enabled: Boolean(businessId), queryFn: () => loadDocs(businessId!) });
  const [filter, setFilter] = useState<DocType | "all">("all");
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<Doc | null>(null);

  const filtered = useMemo(() => (docs.data ?? []).filter((d) =>
    (filter === "all" || d.type === filter) && (!search.trim() || (d.vendor ?? "").toLowerCase().includes(search.trim().toLowerCase()))), [docs.data, filter, search]);
  const visible = filtered.slice(0, shown);
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const d of docs.data ?? []) c.set(d.type, (c.get(d.type) ?? 0) + 1);
    return c;
  }, [docs.data]);

  // Short-lived links for the thumbnails on screen, fetched in one go.
  const paths = visible.map((d) => d.file_path!).filter(Boolean);
  const urls = useQuery({
    queryKey: ["doc-urls", paths.join("|")], enabled: paths.length > 0, staleTime: 45 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from("bills").createSignedUrls(paths, 3600);
      if (error) throw error;
      return Object.fromEntries((data ?? []).filter((x) => x.signedUrl && x.path).map((x) => [x.path!, x.signedUrl]));
    },
  });

  return (
    <div className="min-h-screen">
      <WorkspaceHeader />
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-primary">Everything you uploaded</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">Your uploads</h1>
            <p className="mt-2 text-muted-foreground">Every bill, receipt and PDF you sent to InvoiceIQ, and what it was saved as. Tap one to see it full size.</p>
          </div>
          <Link to="/upload" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90">
            <Upload className="h-4 w-4" aria-hidden /> Upload more
          </Link>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2" role="tablist" aria-label="Show">
          {FILTERS.map((f) => {
            const n = f === "all" ? docs.data?.length ?? 0 : counts.get(f) ?? 0;
            if (f !== "all" && n === 0) return null;
            return (
              <button key={f} type="button" role="tab" aria-selected={filter === f} onClick={() => { setFilter(f); setShown(PAGE); }}
                className={`rounded-full border px-3 py-1.5 text-sm font-medium ${filter === f ? "border-primary bg-accent text-accent-foreground" : "border-border hover:bg-muted"}`}>
                {f === "all" ? "All" : DOC_TYPE_LABEL[f]} <span className="text-muted-foreground">{n}</span>
              </button>
            );
          })}
          <input type="search" value={search} onChange={(e) => { setSearch(e.target.value); setShown(PAGE); }} placeholder="Search shop or client"
            className="ml-auto w-full rounded-md border border-input bg-background px-3 py-2 text-sm sm:w-56" aria-label="Search shop or client" />
        </div>

        {docs.isPending || ws.isPending ? (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-xl bg-muted" />)}
          </div>
        ) : docs.isError ? (
          <p className="mt-6 rounded-xl border border-destructive p-5 text-destructive">We couldn't load your uploads. Please refresh.</p>
        ) : !docs.data?.length ? (
          <div className="mt-6 rounded-2xl border border-border bg-card px-5 py-12 text-center">
            <Images className="mx-auto h-10 w-10 text-primary" aria-hidden />
            <p className="mt-3 font-medium">Nothing uploaded yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Photos and PDFs you upload or send on WhatsApp show up here.</p>
          </div>
        ) : filtered.length === 0 ? (
          <p className="mt-6 rounded-xl border border-border px-5 py-10 text-center text-muted-foreground">No uploads match.</p>
        ) : (
          <>
            {byUploadMonth(visible).map((g) => (
              <section key={g.month} className="mt-8">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{g.month}</h2>
                <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {g.docs.map((d) => (
                    <li key={d.id}>
                      <button type="button" onClick={() => setOpen(d)} className="group block w-full overflow-hidden rounded-xl border border-border bg-card text-left hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <Thumb doc={d} url={urls.data?.[d.file_path!] ?? undefined} />
                        <div className="p-3">
                          <p className="truncate text-sm font-medium">{d.vendor || "Name not read"}</p>
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <span className="text-xs text-muted-foreground">{d.total != null ? formatPkr(d.total) : "—"}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${TONE[d.type]}`}>{DOC_TYPE_LABEL[d.type]}</span>
                          </div>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {filtered.length > shown && (
              <div className="mt-6 text-center">
                <button type="button" onClick={() => setShown((n) => n + PAGE)} className="rounded-md border border-border px-5 py-2.5 text-sm font-medium hover:bg-muted">
                  Show more ({filtered.length - shown} left)
                </button>
              </div>
            )}
          </>
        )}
      </main>
      {open && <Viewer doc={open} url={urls.data?.[open.file_path!] ?? undefined} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Thumb({ doc, url }: { doc: Doc; url: string | undefined }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="relative aspect-[3/4] overflow-hidden bg-muted">
      {isPdf(doc.file_path) ? (
        <div className="flex h-full flex-col items-center justify-center gap-2 text-muted-foreground"><FileText className="h-10 w-10" aria-hidden /><span className="text-xs font-semibold">PDF</span></div>
      ) : url && !broken ? (
        <img src={url} alt={`Upload from ${doc.vendor || "unknown"}`} loading="lazy" onError={() => setBroken(true)}
          className="h-full w-full bg-white object-contain object-top transition-transform duration-300 group-hover:scale-105" />
      ) : broken ? (
        <div className="flex h-full items-center justify-center text-muted-foreground"><ImageOff className="h-8 w-8" aria-hidden /></div>
      ) : <div className="h-full w-full animate-pulse" />}
    </div>
  );
}

function Viewer({ doc, url, onClose }: { doc: Doc; url: string | undefined; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  const tab = doc.type === "money_in" ? "sales" : "expenses";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={doc.vendor || "Upload"} onClick={onClose}>
      <div className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-background" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-semibold">{doc.vendor || "Name not read"}</p>
            <p className="text-xs text-muted-foreground">
              {doc.total != null ? formatPkr(doc.total) : "No amount"} · {DOC_TYPE_LABEL[doc.type]} · uploaded {new Date(doc.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-2 hover:bg-muted"><X className="h-5 w-5" /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto bg-muted/50 p-3">
          {!url ? <div className="h-80 animate-pulse rounded-xl bg-muted" />
            : isPdf(doc.file_path) ? <iframe src={url} title="Uploaded PDF" className="h-[70vh] w-full rounded-xl border border-border bg-background" />
              : <img src={url} alt={`Upload from ${doc.vendor || "unknown"}`} className="mx-auto max-h-[70vh] rounded-xl object-contain" />}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-border px-4 py-3">
          {doc.type === "review" ? (
            <Link to="/review" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Check it in Review</Link>
          ) : doc.type !== "rejected" ? (
            <Link to="/records" search={{ tab, ...(doc.type !== "money_in" && doc.vendor ? { vendor: doc.vendor } : {}) }} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">See it in {tab === "sales" ? "Sales" : "Expenses"}</Link>
          ) : null}
          {url && <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-muted"><ExternalLink className="h-4 w-4" aria-hidden /> Open original</a>}
        </div>
      </div>
    </div>
  );
}
