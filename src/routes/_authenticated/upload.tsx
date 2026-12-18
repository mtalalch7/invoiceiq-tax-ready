import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { AlertTriangle, ArrowRight, Camera, Check, FileText, LoaderCircle, RotateCcw, Upload as UploadIcon } from "lucide-react";
import { pdfFirstPageToJpeg } from "@/lib/pdf-to-image";
import { WorkspaceHeader } from "@/components/workspace-header";
import { toast } from "sonner";
import { loadMembership, type Membership } from "@/lib/workspace";
import { supabase } from "@/lib/supabase";
import {
  BILL_FILE_ACCEPT,
  EXTRACTION_TIMEOUT_MS,
  FILE_READ_ERROR,
  billExtension,
  extractionOutcome,
  isSampleBill,
  readErrorFor,
  SAMPLE_BILL_PREFIX,
  validateBillFile,
  billSummary,
  type ReadBill,
} from "@/lib/uploads";
import { recordPartPayment, applyDocKind, DEFAULT_DOC_KIND, DOC_KINDS, kindWarning, localToday, nameNeedsCheck, rememberKind, reviewReasons, type DocKind, type FlowBill, type KindWarning } from "@/lib/money-flow";

export const Route = createFileRoute("/_authenticated/upload")({
  head: () => ({
    meta: [
      { title: "Upload bills — InvoiceIQ" },
      { name: "description", content: "Upload bill photos and PDFs for InvoiceIQ to read." },
      { property: "og:title", content: "Upload bills — InvoiceIQ" },
      { property: "og:description", content: "Upload bill photos and PDFs for InvoiceIQ to read." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: UploadPage,
});

const WEBHOOK_URL = "/api/extract-bill";

type UploadStatus = "uploading" | "reading" | "saved" | "needs_review" | "failed" | "limit" | "confirm" | "cancelled";
type UploadItem = {
  id: string;
  name: string;
  filePath: string | null;
  status: UploadStatus;
  message: string | null;
  /** False when retrying can't help, e.g. a scanned PDF or a used-up plan. */
  retry: boolean;
  /** What we read, once the bill is saved. */
  bill?: ReadBill | null;
  /** What the user said this document is. */
  kind: DocKind;
  /** Set when what we read doesn't fit the chosen section; the user decides. */
  warning?: KindWarning | null;
};

type SavedBill = ReadBill & FlowBill & { status: string; duplicate_of: string | null; confidence: number | null };

async function loadReadBill(filePath: string): Promise<SavedBill | null> {
  const { data } = await supabase.from("bills").select("id, business_id, vendor, total, due_date, bill_date, category, status, duplicate_of, confidence")
    .eq("file_path", filePath).order("created_at", { ascending: false }).limit(1);
  return (data?.[0] as SavedBill | undefined) ?? null;
}

async function getUploadContext(): Promise<{ membership: Membership; accountType: string; name: string | null } | null> {
  const membership = await loadMembership();
  if (!membership) return null;
  const { data, error } = await supabase
    .from("businesses")
    .select("account_type, name")
    .eq("id", membership.business_id)
    .single();
  if (error) throw error;
  return { membership, accountType: data.account_type, name: data.name };
}

function UploadPage() {
  const contextQuery = useQuery({ queryKey: ["upload-context"], queryFn: getUploadContext });
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<UploadItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [kind, setKind] = useState<DocKind>(DEFAULT_DOC_KIND);
  // Bills waiting for "is this the right section?". Leaving the page without answering cancels them.
  const pending = useRef(new Map<string, { id: string; business_id: string }>());
  useEffect(() => () => {
    for (const bill of pending.current.values()) void discardBill(bill);
    pending.current.clear();
  }, []);
  const businessId = contextQuery.data?.membership.business_id;

  function updateItem(id: string, patch: Partial<UploadItem>) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  async function extractBill(id: string, filePath: string, docKind: DocKind, pdf?: File) {
    updateItem(id, { status: "reading", message: null, retry: true });
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), EXTRACTION_TIMEOUT_MS);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error("Your session has expired. Please sign in again.");
      const response = await fetch(WEBHOOK_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ file_path: filePath, kind: "bill" }),
        signal: controller.signal,
      });
      const text = await response.text();
      let payload: unknown = text;
      if (text) {
        try { payload = JSON.parse(text); } catch { payload = text; }
      }
      if (!response.ok) {
        if (response.status === 422 && pdf && businessId) {
          // A scanned PDF has no text: turn its first page into a photo and read that instead.
          updateItem(id, { status: "reading", message: "This PDF is a scan, so we're reading it as a photo…" });
          try {
            const image = await pdfFirstPageToJpeg(pdf);
            const imagePath = `${businessId}/${crypto.randomUUID()}.jpg`;
            const up = await supabase.storage.from("bills").upload(imagePath, image, { contentType: "image/jpeg", upsert: false });
            if (up.error) throw up.error;
            await supabase.storage.from("bills").remove([filePath]);
            updateItem(id, { filePath: imagePath });
            window.clearTimeout(timeout);
            await extractBill(id, imagePath, docKind);
            return;
          } catch {
            updateItem(id, readErrorFor(response.status, payload));
            return;
          }
        }
        updateItem(id, readErrorFor(response.status, payload));
        return;
      }
      const outcome = extractionOutcome(payload);
      if (outcome === "failed") throw new Error("Extraction failed");
      if (isSampleBill(filePath)) {
        // A made-up bill must never reach the records: park it in Review, where it can only be rejected.
        await supabase.from("bills").update({ status: "needs_review" }).eq("file_path", filePath);
        updateItem(id, { status: "needs_review", message: "Sample bill: see what we read in Review, then reject it.", bill: await loadReadBill(filePath) });
        toast("Sample bill read — see it in Review");
        return;
      }
      const bill = await loadReadBill(filePath);
      if (outcome === "saved" && bill && nameNeedsCheck(bill.vendor, contextQuery.data?.name)) {
        // We couldn't tell who the other side is (or read the user's own shop name): don't guess, ask in Review.
        await supabase.from("bills").update({ status: "needs_review" }).eq("id", bill.id).eq("business_id", bill.business_id);
        rememberKind(filePath, docKind);
        updateItem(id, {
          status: "needs_review", bill,
          message: docKind === "received" ? "We couldn't tell who paid you. Please add the client's name in Review." : "We couldn't read the shop's name clearly. Please check it in Review.",
        });
        toast("Please check the name in Review");
        return;
      }
      const warning = bill ? kindWarning(docKind, bill, localToday()) : null;
      if (outcome === "saved" && bill && warning) {
        // Looks like the wrong section: ask first. Until answered it's parked (not in records, no reminders).
        await supabase.from("bills").update({ status: "needs_review" }).eq("id", bill.id).eq("business_id", bill.business_id);
        rememberKind(filePath, docKind);
        pending.current.set(id, bill);
        updateItem(id, { status: "confirm", message: null, bill, warning });
        return;
      }
      if (outcome === "saved" && bill && docKind !== "to_pay") {
        const problem = await applyDocKind(docKind, bill);
        if (problem) toast.error(`Saved, but we couldn't update it: ${problem}`);
      } else if (outcome === "needs_review") rememberKind(filePath, docKind);
      // Say why it went to Review right here, not only on the Review page.
      const why = outcome === "needs_review" && bill
        ? reviewReasons(bill, { ownName: contextQuery.data?.name, kind: docKind, todayIso: localToday() }).join(" ")
        : null;
      updateItem(id, { status: outcome, message: why, bill });
      if (outcome === "saved") toast.success(docKind === "received" ? "Money received saved" : docKind === "paid" ? "Paid receipt saved" : "Bill saved to your records");
      else toast("Read — please check it in Review");
    } catch {
      updateItem(id, { status: "failed", message: FILE_READ_ERROR, retry: true });
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async function uploadFile(id: string, file: File, docKind: DocKind, sample = false) {
    if (!businessId) return;
    const extension = billExtension(file.name);
    if (!extension) return;
    const filePath = `${businessId}/${sample ? SAMPLE_BILL_PREFIX : ""}${crypto.randomUUID()}.${extension}`;
    updateItem(id, { filePath, status: "uploading" });
    const { error } = await supabase.storage.from("bills").upload(filePath, file, {
      contentType: file.type || undefined,
      upsert: false,
    });
    if (error) {
      updateItem(id, { status: "failed", message: `This file could not be saved: ${error.message}`, retry: false });
      return;
    }
    await extractBill(id, filePath, docKind, extension === "pdf" && !sample ? file : undefined);
  }

  async function settleKind(item: UploadItem, docKind: DocKind) {
    if (!item.bill) return;
    const bill = item.bill as SavedBill;
    pending.current.delete(item.id);
    const { error: e } = await supabase.from("bills").update({ status: "unpaid" }).eq("id", bill.id).eq("business_id", bill.business_id);
    if (e) { toast.error(`We couldn't save it: ${e.message}`); return; }
    const problem = await applyDocKind(docKind, bill);
    if (problem) { toast.error(`We couldn't update it: ${problem}`); return; }
    updateItem(item.id, { status: "saved", kind: docKind, warning: null });
    toast.success(docKind === "received" ? "Money received saved" : docKind === "paid" ? "Paid receipt saved" : "Bill saved to your records");
  }

  async function cancelUpload(item: UploadItem) {
    if (!item.bill) return;
    pending.current.delete(item.id);
    await discardBill(item.bill as SavedBill);
    updateItem(item.id, { status: "cancelled", warning: null, message: "Nothing was saved." });
    toast("Upload cancelled");
  }

  function acceptFiles(files: File[], sample = false) {
    if (!businessId) return;
    const accepted: { item: UploadItem; file: File }[] = [];
    const rejected: UploadItem[] = [];
    for (const file of files) {
      const id = crypto.randomUUID();
      const validationError = validateBillFile(file);
      if (validationError) {
        rejected.push({ id, name: file.name, filePath: null, status: "failed", message: validationError, retry: false, kind });
      } else {
        accepted.push({
          item: { id, name: file.name, filePath: null, status: "uploading", message: null, retry: true, kind: sample ? "to_pay" : kind },
          file,
        });
      }
    }
    const additions = [...rejected, ...accepted.map(({ item }) => item)];
    if (additions.length) setItems((current) => [...additions, ...current]);
    for (const { item, file } of accepted) void uploadFile(item.id, file, item.kind, sample);
  }

  async function trySample() {
    const res = await fetch("/sample-bill.png");
    if (!res.ok) return;
    const blob = await res.blob();
    acceptFiles([new File([blob], "Sample bill - Al-Noor General Store.png", { type: "image/png" })], true);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    acceptFiles(Array.from(event.dataTransfer.files));
  }

  return (
    <div className="min-h-screen font-sans text-foreground">
      <WorkspaceHeader />
      <main className="mx-auto max-w-3xl px-4 pb-16 pt-8 sm:px-5 sm:pt-12">
        <p className="text-sm font-medium text-primary">Add to your records</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Upload bills and receipts</h1>
        <p className="mt-2 text-muted-foreground">Take a photo or choose JPG, PNG and PDF files, up to 10 MB each.</p>

        {contextQuery.isPending ? (
          <div className="mt-8 h-64 animate-pulse rounded-2xl bg-muted" aria-label="Loading upload" />
        ) : contextQuery.isError ? (
          <p className="mt-8 rounded-xl border border-destructive p-5 text-destructive">We couldn't load your account. Please refresh.</p>
        ) : !contextQuery.data ? (
          <div className="mt-8 rounded-xl border border-border p-6">
            <p>Set up your account before uploading a bill.</p>
            <Link to="/app" className="mt-4 inline-block rounded-md bg-primary px-4 py-2.5 font-medium text-primary-foreground">Finish setup</Link>
          </div>
        ) : (
          <>
            <fieldset className="mt-8" data-tour="kinds">
              <legend className="text-sm font-semibold">What are you uploading?</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-3" role="radiogroup">
                {DOC_KINDS.map((k) => (
                  <button
                    key={k.value}
                    type="button"
                    role="radio"
                    aria-checked={kind === k.value}
                    onClick={() => setKind(k.value)}
                    className={`rounded-xl border-2 px-4 py-3 text-left transition-colors ${kind === k.value ? "border-primary bg-accent" : "border-border bg-card hover:bg-muted"}`}
                  >
                    <span className="block text-sm font-semibold">{k.label}</span>
                    <span className="block text-xs text-muted-foreground">{k.hint}</span>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {kind === "paid" ? "Saved as paid, and taken off your cash balance." : kind === "received" ? "Saved as money in, and added to your cash balance." : "Saved as unpaid, and we'll remind you before it's due."}
              </p>
            </fieldset>

            <div
              data-tour="dropzone"
              className={`mt-5 rounded-2xl border-2 border-dashed p-6 text-center transition-colors sm:p-10 ${dragging ? "border-primary bg-accent" : "border-border bg-card"}`}
              onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={drop}
            >
              <UploadIcon className="mx-auto h-9 w-9 text-primary" aria-hidden />
              <h2 className="mt-4 text-lg font-semibold">Drop files here</h2>
              <p className="mt-1 text-sm text-muted-foreground">You can add several files at once.</p>
              <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                <button onClick={() => fileInput.current?.click()} className="rounded-md bg-primary px-5 py-3 font-medium text-primary-foreground hover:bg-primary/90">
                  Choose files
                </button>
                <button onClick={() => cameraInput.current?.click()} className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-5 py-3 font-medium hover:bg-muted">
                  <Camera className="h-4 w-4" aria-hidden /> Take a photo
                </button>
              </div>
              <input
                ref={fileInput}
                type="file"
                multiple
                accept={BILL_FILE_ACCEPT}
                className="hidden"
                onChange={(event) => { acceptFiles(Array.from(event.target.files ?? [])); event.target.value = ""; }}
              />
              <input
                ref={cameraInput}
                type="file"
                accept="image/jpeg,image/png"
                capture="environment"
                className="hidden"
                onChange={(event) => { acceptFiles(Array.from(event.target.files ?? [])); event.target.value = ""; }}
              />
            </div>

            {items.length === 0 && (
              <p className="mt-4 text-center text-sm text-muted-foreground">
                No bill handy?{" "}
                <button type="button" onClick={() => void trySample()} className="font-medium text-primary hover:underline">
                  Try a sample bill
                </button>{" "}
                to see how it works. It uses one read, goes to Review, and never enters your records.
              </p>
            )}

            {items.length > 0 && (
              <section className="mt-8" aria-live="polite">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-lg font-semibold">Your uploads</h2>
                  <span className="text-sm text-muted-foreground">{items.length} {items.length === 1 ? "file" : "files"}</span>
                </div>
                <ul className="mt-4 space-y-3">
                  {items.map((item) => (
                    <UploadRow
                      key={item.id}
                      item={item}
                      onRetry={() => item.filePath && void extractBill(item.id, item.filePath, item.kind)}
                      onSettle={(k) => void settleKind(item, k)}
                      onCancel={() => void cancelUpload(item)}
                    />
                  ))}
                </ul>
                {!items.some((i) => i.status === "uploading" || i.status === "reading") && (
                  <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                    <button
                      onClick={() => { window.scrollTo({ top: 0, behavior: "smooth" }); fileInput.current?.click(); }}
                      className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-5 py-2.5 font-medium hover:bg-muted"
                    >
                      <UploadIcon className="h-4 w-4" aria-hidden /> Upload another
                    </button>
                    <Link to="/records" search={{}} className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-5 py-2.5 font-medium text-primary-foreground hover:bg-primary/90">
                      Go to Records <ArrowRight className="h-4 w-4" aria-hidden />
                    </Link>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}

/** Remove a bill the user didn't keep. Only owners may delete; otherwise mark it rejected so it never counts. */
async function discardBill(bill: { id: string; business_id: string }) {
  const { data, error } = await supabase.from("bills").delete().eq("id", bill.id).eq("business_id", bill.business_id).select("id");
  if (error || !data?.length) {
    await supabase.from("bills").update({ status: "rejected" }).eq("id", bill.id).eq("business_id", bill.business_id);
  }
}

/** For a bill saved as "still need to pay": record an advance or part payment already made on it. */
function PartPayInline({ bill }: { bill: FlowBill }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (done) return <p className="basis-full rounded-md bg-accent px-3 py-1.5 text-sm text-accent-foreground">{done}</p>;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-muted">
        Paid some already (advance)?
      </button>
    );
  }
  async function save() {
    setBusy(true); setError(null);
    const n = Number(amount.replace(/,/g, ""));
    const r = await recordPartPayment(bill, n, localToday(), true);
    setBusy(false);
    if (r.error) { setError(r.error); return; }
    setDone(r.left > 0 ? `Advance of Rs ${n.toLocaleString("en-PK")} saved. Rs ${r.left.toLocaleString("en-PK")} still to pay.` : "Saved. This bill is now fully paid.");
    await qc.invalidateQueries();
  }
  return (
    <form className="flex basis-full flex-wrap items-end gap-2 rounded-lg border border-primary/40 p-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <label className="text-xs font-medium">How much did you already pay? (Rs)
        <input autoFocus inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={bill.total ? `Up to ${Number(bill.total).toLocaleString("en-PK")}` : ""}
          className="mt-1 block w-44 rounded-md border border-input bg-background px-3 py-1.5 text-sm" />
      </label>
      <button type="submit" disabled={busy} className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-60">Save</button>
      <button type="button" onClick={() => setOpen(false)} className="rounded-md px-3 py-1.5 text-sm">Cancel</button>
      {error && <p className="basis-full text-sm text-destructive">{error}</p>}
    </form>
  );
}

function UploadRow({ item, onRetry, onSettle, onCancel }: { item: UploadItem; onRetry: () => void; onSettle: (kind: DocKind) => void; onCancel: () => void }) {
  const working = item.status === "uploading" || item.status === "reading";
  const label = item.status === "uploading" ? "Uploading"
    : item.status === "reading" ? "Reading"
      : item.status === "saved" ? (item.kind === "received" ? "Saved as money received" : item.kind === "paid" ? "Saved as paid" : "Saved as a bill to pay")
        : item.status === "needs_review" ? "Needs a look before it's saved"
          : item.status === "limit" ? "Plan limit reached"
            : item.status === "confirm" ? "Please check: is this in the right section?"
              : item.status === "cancelled" ? "Upload cancelled" : "Failed";
  return (
    <li className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 shrink-0">
          {working ? <LoaderCircle className="h-5 w-5 animate-spin text-primary" aria-hidden />
            : item.status === "saved" ? <Check className="h-5 w-5 text-primary" aria-hidden />
              : item.status === "needs_review" || item.status === "limit" || item.status === "confirm" ? <AlertTriangle className="h-5 w-5 text-review" aria-hidden />
                : <FileText className="h-5 w-5 text-muted-foreground" aria-hidden />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium" title={item.name}>{item.name}</p>
          <p className={`mt-1 text-sm ${item.status === "needs_review" || item.status === "limit" || item.status === "confirm" ? "font-medium text-review" : item.status === "failed" ? "text-destructive" : "text-muted-foreground"}`}>
            {label}
          </p>
          {item.bill && (item.status === "saved" || item.status === "needs_review" || item.status === "confirm") && (
            <p className="mt-1.5 text-sm font-medium text-foreground">We read: {billSummary(item.kind === "to_pay" || item.status === "confirm" ? item.bill : { ...item.bill, due_date: null })}</p>
          )}
          {item.message && <p className="mt-2 text-sm text-foreground">{item.message}</p>}
          {item.status === "confirm" && item.warning && (
            <div className="mt-3 rounded-lg bg-review-soft p-3">
              <p className="text-sm text-foreground">{item.warning.message}</p>
              <p className="mt-1 text-xs text-muted-foreground">Nothing is saved until you choose. If you leave this page, the upload is cancelled.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => onSettle(item.warning!.suggest)} className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90">
                  {item.warning.suggestLabel}
                </button>
                <button onClick={() => onSettle(item.kind)} className="rounded-md border border-border bg-background px-3 py-1.5 text-sm font-medium hover:bg-muted">
                  {item.warning.keepLabel}
                </button>
                <button onClick={onCancel} className="rounded-md px-3 py-1.5 text-sm font-medium text-destructive hover:bg-muted">
                  Cancel upload
                </button>
              </div>
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {item.filePath && item.retry && item.status === "failed" && (
              <button onClick={onRetry} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-muted">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Retry
              </button>
            )}
            {item.status === "limit" && (
              <Link to="/settings/plan" className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90">Upgrade</Link>
            )}
            {item.status === "needs_review" && (
              <Link to="/review" className="rounded-md bg-review-soft px-3 py-1.5 text-sm font-medium text-review">Check it now</Link>
            )}
            {item.status === "saved" && item.kind === "to_pay" && item.bill && "id" in item.bill && (
              <PartPayInline bill={item.bill as unknown as FlowBill} />
            )}
            {item.status === "saved" && (
              <Link to="/records" search={item.kind === "received" ? { tab: "sales" } : item.bill?.vendor ? { vendor: item.bill.vendor } : {}} className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-foreground hover:bg-accent/80">
                View in Records
              </Link>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}
