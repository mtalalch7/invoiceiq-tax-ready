import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { AlertTriangle, ArrowRight, Camera, Check, FileText, Images, LoaderCircle, RotateCcw, Scissors, Sparkles, Upload as UploadIcon, Zap } from "lucide-react";
import { pdfFirstPageToJpeg } from "@/lib/pdf-to-image";
import { createLimiter, createListStore, setUploadProgress, useListStore } from "@/lib/upload-store";
import { CameraBatch } from "@/components/camera-batch";
import { TourPractice } from "@/components/tour-practice";
import { WhatsAppShortcut } from "@/components/whatsapp-shortcut";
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
import { decideKind, readAiHints, recalledAdvance, rememberAdvance, splitAdvance, recordPartPayment, applyDocKind, DEFAULT_DOC_KIND, DOC_KINDS, kindWarning, localToday, nameNeedsCheck, rememberKind, reviewReasons, type DocKind, type FlowBill, type KindWarning } from "@/lib/money-flow";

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

type UploadStatus = "queued" | "uploading" | "reading" | "saved" | "needs_review" | "failed" | "limit" | "confirm" | "cancelled";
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
  /** "Upload straight to InvoiceIQ": the AI decided the section. */
  auto?: boolean;
  /** Why the AI sorted it this way, in plain words. */
  reason?: string | null;
  /** A bill with an advance, split into what was paid and what is still owed. */
  split?: { paid: number; left: number } | null;
};

/** Every file is uploaded first (4 at a time), then read (3 at a time) in the background. */
const PARALLEL_UPLOADS = 4;
const PARALLEL_READS = 3;
// Shared with the rest of the app: the list and the reading carry on while the user goes to other pages.
const uploadsStore = createListStore<UploadItem>();
const uploadLine = createLimiter(PARALLEL_UPLOADS);
const readLine = createLimiter(PARALLEL_READS);
const isWorking = (i: UploadItem) => i.status === "queued" || i.status === "uploading" || i.status === "reading";
const rs = (n: number) => `Rs ${n.toLocaleString("en-PK")}`;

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
  const quickFiles = useRef<HTMLInputElement>(null);
  const quickCamera = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const items = useListStore(uploadsStore);
  const setItems = uploadsStore.set;
  // "tray": camera adds to the Upload-straight-to-InvoiceIQ pile; "section": camera photos go to the chosen section.
  const [cameraOpen, setCameraOpen] = useState<"tray" | "section" | null>(null);
  // Files picked for "Upload straight to InvoiceIQ", waiting for the user to tap Read.
  const [tray, setTray] = useState<File[]>([]);
  function addToTray(files: File[]) {
    if (files.length) setTray((c) => [...c, ...files]);
  }
  function readTray() {
    const files = tray;
    setTray([]);
    acceptFiles(files, false, true);
  }
  useEffect(() => {
    setUploadProgress({ working: items.filter(isWorking).length, total: items.length });
  }, [items]);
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

  async function extractBill(id: string, filePath: string, docKind: DocKind, pdf?: File, auto = false) {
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
            await extractBill(id, imagePath, docKind, undefined, auto);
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
      // The AI says what the document is and whether it shows an advance with a balance still due.
      const decision = bill ? decideKind(readAiHints(payload), bill, localToday(), auto ? undefined : docKind) : null;
      if (auto && decision && bill?.vendor?.trim() && nameNeedsCheck(bill.vendor, contextQuery.data?.name)) {
        // The user's own shop is at the top: it's a receipt they gave a client, so money came in.
        decision.kind = "received"; decision.advance = null; decision.reason = "Your own shop issued it, so it's money you received.";
      }
      if (auto && decision) {
        docKind = decision.kind;
        updateItem(id, { kind: docKind, reason: decision.reason });
      }
      if (bill && decision?.fixTotal) {
        // The reader gave the balance as the total: the bill is really advance + balance.
        await supabase.from("bills").update({ total: decision.fixTotal }).eq("id", bill.id).eq("business_id", bill.business_id);
        bill.total = decision.fixTotal;
      }
      const advance = docKind === "to_pay" ? decision?.advance ?? null : null;
      rememberAdvance(filePath, advance);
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
      // When InvoiceIQ sorted it, don't ask "right section?": it chose the section from what it read.
      const warning = bill && !auto ? kindWarning(docKind, bill, localToday()) : null;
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
      let split: UploadItem["split"] = null;
      if (outcome === "saved" && bill && docKind === "to_pay" && advance) {
        const r = await splitAdvance(bill, advance);
        if (!r.error) { split = { paid: advance, left: r.left }; rememberAdvance(filePath, null); }
      }
      updateItem(id, { status: outcome, message: why, bill, split, kind: docKind });
      if (split) {
        toast.success(`Split: ${rs(split.paid)} paid · ${rs(split.left)} to pay`, {
          description: bill?.vendor ?? undefined,
          action: { label: "Review", onClick: () => void navigate({ to: "/records", search: { tab: "expenses", vendor: bill?.vendor ?? undefined } }) },
        });
      } else if (outcome === "saved") toast.success(docKind === "received" ? "Money received saved" : docKind === "paid" ? "Paid receipt saved" : "Bill saved to your records");
      else toast("Read — please check it in Review");
    } catch {
      updateItem(id, { status: "failed", message: FILE_READ_ERROR, retry: true });
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async function uploadFile(id: string, file: File, docKind: DocKind, sample = false, auto = false) {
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
    // Uploaded: now wait in the reading line, so every photo gets saved first and nothing blocks the next one.
    updateItem(id, { status: "queued", message: null });
    readLine.add(() => extractBill(id, filePath, docKind, extension === "pdf" && !sample ? file : undefined, auto));
  }

  async function settleKind(item: UploadItem, docKind: DocKind) {
    if (!item.bill) return;
    const bill = item.bill as SavedBill;
    pending.current.delete(item.id);
    const { error: e } = await supabase.from("bills").update({ status: "unpaid" }).eq("id", bill.id).eq("business_id", bill.business_id);
    if (e) { toast.error(`We couldn't save it: ${e.message}`); return; }
    const problem = await applyDocKind(docKind, bill);
    if (problem) { toast.error(`We couldn't update it: ${problem}`); return; }
    const advance = docKind === "to_pay" ? recalledAdvance(item.filePath) : null;
    if (advance) {
      const r = await splitAdvance(bill, advance);
      if (!r.error) { rememberAdvance(item.filePath!, null); updateItem(item.id, { split: { paid: advance, left: r.left } }); }
    }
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

  function acceptFiles(files: File[], sample = false, auto = false) {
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
          item: { id, name: file.name, filePath: null, status: "uploading", message: null, retry: true, kind: sample ? "to_pay" : auto ? DEFAULT_DOC_KIND : kind, auto: auto && !sample },
          file,
        });
      }
    }
    const additions = [...rejected, ...accepted.map(({ item }) => item)];
    if (additions.length) setItems((current) => [...additions, ...current]);
    for (const { item, file } of accepted) uploadLine.add(() => uploadFile(item.id, file, item.kind, sample, item.auto ?? false));
    if (auto && accepted.length > 1) toast(`Reading ${accepted.length} files`);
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
        <p className="mt-2 text-muted-foreground">
          Take a photo or choose JPG, PNG and PDF files, up to 10 MB each.{" "}
          <Link to="/documents" className="font-medium text-primary hover:underline">See everything you've uploaded</Link>
        </p>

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
            <section className="accent-top mt-8 rounded-2xl border border-primary/30 bg-card p-5 sm:p-6" data-tour="quick-upload" aria-labelledby="quick-title">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: "var(--brand-gradient)" }}><Sparkles className="h-5 w-5" aria-hidden /></span>
                <div>
                  <h2 id="quick-title" className="text-lg font-semibold">Upload straight to InvoiceIQ</h2>
                  <p className="text-sm text-muted-foreground">Add everything, then tap Read. We sort it.</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <button type="button" onClick={() => quickFiles.current?.click()} className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-4 py-3 font-medium hover:bg-muted">
                  <Images className="h-4 w-4" aria-hidden /> Photos or files
                </button>
                <button type="button" onClick={() => setCameraOpen("tray")} className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-4 py-3 font-medium hover:bg-muted">
                  <Camera className="h-4 w-4" aria-hidden /> Take photos
                </button>
              </div>
              <input ref={quickFiles} type="file" multiple accept={BILL_FILE_ACCEPT} className="hidden" aria-label="Add photos or files"
                onChange={(event) => { addToTray(Array.from(event.target.files ?? [])); event.target.value = ""; }} />
              <input ref={quickCamera} type="file" accept="image/jpeg,image/png" capture="environment" className="hidden" aria-label="Take a photo"
                onChange={(event) => { addToTray(Array.from(event.target.files ?? [])); event.target.value = ""; }} />
              {tray.length > 0 && (
                <>
                  <Tray files={tray} onRemove={(f) => setTray((c) => c.filter((x) => x !== f))} />
                  <div className="mt-3 flex gap-2">
                    <button type="button" onClick={readTray} className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-primary px-5 py-3 font-semibold text-primary-foreground hover:bg-primary/90">
                      <Zap className="h-4 w-4" aria-hidden /> Read {tray.length}
                    </button>
                    <button type="button" onClick={() => setTray([])} className="rounded-md px-4 py-3 text-sm font-medium text-muted-foreground hover:bg-muted">Clear</button>
                  </div>
                </>
              )}
              <TourPractice />
              <QuickSummary items={items.filter((i) => i.auto)} />
              <WhatsAppShortcut className="mt-4" />
            </section>
            <CameraBatch open={cameraOpen !== null} doneLabel={cameraOpen === "tray" ? "Add" : "Read"} onClose={() => setCameraOpen(null)}
              onDone={(files) => { const mode = cameraOpen; setCameraOpen(null); if (mode === "tray") addToTray(files); else acceptFiles(files); }}
              onFallback={() => { const mode = cameraOpen; setCameraOpen(null); (mode === "tray" ? quickCamera : cameraInput).current?.click(); }} />

            <div className="mt-8 flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <span className="h-px flex-1 bg-border" /> or choose the section yourself <span className="h-px flex-1 bg-border" />
            </div>

            <fieldset className="mt-5" data-tour="kinds">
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
                <button onClick={() => setCameraOpen("section")} className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-5 py-3 font-medium hover:bg-muted">
                  <Camera className="h-4 w-4" aria-hidden /> Take photos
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
                  <span className="flex items-center gap-3 text-sm text-muted-foreground">
                    {items.length} {items.length === 1 ? "file" : "files"}
                    {!items.some(isWorking) && (
                      <button type="button" onClick={() => setItems((c) => c.filter((i) => i.status === "confirm"))} className="font-medium text-primary hover:underline">Clear list</button>
                    )}
                  </span>
                </div>
                <ul className="mt-4 space-y-3">
                  {items.map((item) => (
                    <UploadRow
                      key={item.id}
                      item={item}
                      onRetry={() => item.filePath && void extractBill(item.id, item.filePath, item.kind, undefined, item.auto ?? false)}
                      onSettle={(k) => void settleKind(item, k)}
                      onCancel={() => void cancelUpload(item)}
                    />
                  ))}
                </ul>
                {!items.some(isWorking) && (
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

/** The pile waiting for "Read": small previews, each removable. */
function Tray({ files, onRemove }: { files: File[]; onRemove: (f: File) => void }) {
  const [urls, setUrls] = useState<Map<File, string>>(new Map());
  useEffect(() => {
    const next = new Map<File, string>();
    for (const f of files) if (f.type.startsWith("image/")) next.set(f, URL.createObjectURL(f));
    setUrls(next);
    return () => next.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);
  return (
    <ul className="mt-4 flex flex-wrap gap-2" aria-label={`${files.length} files ready to read`}>
      {files.map((f, i) => (
        <li key={`${f.name}-${i}`} className="relative">
          {urls.get(f)
            ? <img src={urls.get(f)} alt={f.name} className="h-20 w-16 rounded-md border border-border bg-white object-cover" />
            : <span className="grid h-20 w-16 place-items-center rounded-md border border-border bg-muted text-[10px] font-semibold text-muted-foreground"><FileText className="h-5 w-5" aria-hidden />PDF</span>}
          <button type="button" onClick={() => onRemove(f)} aria-label={`Remove ${f.name}`}
            className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-foreground text-background"><span aria-hidden className="text-xs leading-none">×</span></button>
        </li>
      ))}
    </ul>
  );
}

/** Running count for "Upload straight to InvoiceIQ": how InvoiceIQ sorted the pile so far. */
function QuickSummary({ items }: { items: UploadItem[] }) {
  if (!items.length) return null;
  const working = items.filter((i) => i.status === "queued" || i.status === "uploading" || i.status === "reading").length;
  const uploading = items.filter((i) => i.status === "uploading").length;
  const reading = items.filter((i) => i.status === "reading").length;
  const waitingRead = items.filter((i) => i.status === "queued").length;
  const saved = items.filter((i) => i.status === "saved");
  const chips: [string, number, string][] = [
    ["Paid", saved.filter((i) => i.kind === "paid").length, "bg-accent text-accent-foreground"],
    ["To pay", saved.filter((i) => i.kind === "to_pay" && !i.split).length, "bg-muted text-foreground"],
    ["Split", saved.filter((i) => i.split).length, "bg-review-soft text-review"],
    ["Money in", saved.filter((i) => i.kind === "received").length, "bg-accent text-accent-foreground"],
    ["Needs a look", items.filter((i) => i.status === "needs_review" || i.status === "confirm").length, "bg-review-soft text-review"],
    ["Failed", items.filter((i) => i.status === "failed" || i.status === "limit").length, "bg-destructive/10 text-destructive"],
  ];
  return (
    <div className="mt-4 rounded-xl bg-muted/60 p-3" aria-live="polite">
      <p className="text-sm font-medium">
        {working ? <><LoaderCircle className="mr-1.5 inline h-4 w-4 animate-spin text-primary" aria-hidden />{items.length - working} of {items.length} done{uploading ? ` · ${uploading} uploading` : ""}{reading ? ` · ${reading} being read` : ""}{waitingRead ? ` · ${waitingRead} waiting` : ""}</> : <>All {items.length} read and sorted.</>}
      </p>
      {working > 0 && <p className="mt-0.5 text-xs text-muted-foreground">You can use other pages meanwhile.</p>}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {chips.filter(([, n]) => n > 0).map(([label, n, cls]) => <span key={label} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${cls}`}>{n} {label}</span>)}
      </div>
    </div>
  );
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
        Paid some?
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
  const working = item.status === "queued" || item.status === "uploading" || item.status === "reading";
  const sorted = item.auto && item.status === "saved" ? "Sorted: " : "";
  const label = item.status === "queued" ? "Uploaded · waiting to be read" : item.status === "uploading" ? "Uploading"
    : item.status === "reading" ? "Reading"
      : item.status === "saved" ? (item.auto ? sorted + (item.split ? "split" : item.kind === "received" ? "money received" : item.kind === "paid" ? "paid receipt" : "bill to pay") : item.split ? "Saved and split" : item.kind === "received" ? "Saved as money received" : item.kind === "paid" ? "Saved as paid" : "Saved as a bill to pay")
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
          {item.split && (
            <div className="mt-2 rounded-lg border border-primary/30 bg-accent/60 p-3 text-sm">
              <p className="flex items-center gap-1.5"><Scissors className="h-4 w-4 text-primary" aria-hidden /><span className="font-semibold">Split:</span> {rs(item.split.paid)} paid · <span className="font-semibold text-review">{rs(item.split.left)} to pay</span></p>
              <Link to="/records" search={{ tab: "expenses", vendor: item.bill?.vendor ?? undefined }} className="mt-2 inline-block rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">Review</Link>
            </div>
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
            {item.status === "saved" && item.kind === "to_pay" && !item.split && item.bill && "id" in item.bill && (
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
