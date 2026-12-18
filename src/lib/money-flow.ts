import { supabase } from "@/lib/supabase";

/** What the user says an uploaded document is. */
export type DocKind = "paid" | "to_pay" | "received";

export const DOC_KINDS: { value: DocKind; label: string; hint: string }[] = [
  { value: "paid", label: "I already paid", hint: "A receipt or a bill you've paid" },
  { value: "to_pay", label: "I still need to pay", hint: "A bill with a due date" },
  { value: "received", label: "Money I received", hint: "A client paid you" },
];

export const DEFAULT_DOC_KIND: DocKind = "paid";

/** How much the cash balance moves: money received adds, a payment subtracts. */
export function cashDelta(kind: DocKind, amount: number | null | undefined): number {
  const n = Number(amount ?? 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (kind === "received") return n;
  if (kind === "paid") return -n;
  return 0;
}

const KIND_STORE = "invoiceiq-doc-kinds";

/** Remember the user's choice for a file that went to Review, so Approve can finish the job. */
export function rememberKind(filePath: string, kind: DocKind) {
  try {
    const all = JSON.parse(localStorage.getItem(KIND_STORE) || "{}") as Record<string, DocKind>;
    all[filePath] = kind;
    localStorage.setItem(KIND_STORE, JSON.stringify(all));
  } catch { /* storage unavailable */ }
}

export function recalledKind(filePath: string | null | undefined): DocKind | null {
  if (!filePath) return null;
  try {
    const all = JSON.parse(localStorage.getItem(KIND_STORE) || "{}") as Record<string, DocKind>;
    return all[filePath] ?? null;
  } catch { return null; }
}

/** Add delta to the cash balance the user entered. Does nothing if no balance was entered yet. */
export async function adjustCash(businessId: string, delta: number): Promise<number | null> {
  if (!delta) return null;
  const { data } = await supabase.from("businesses").select("cash_balance").eq("id", businessId).single();
  if (data?.cash_balance == null) return null;
  const next = Math.round((Number(data.cash_balance) + delta) * 100) / 100;
  const { error } = await supabase.from("businesses").update({ cash_balance: next }).eq("id", businessId);
  return error ? null : next;
}

export type FlowBill = {
  id: string; business_id: string; vendor: string | null; total: number | null;
  bill_date: string | null; category: string | null;
};

/** Today's date in the user's own time zone, as YYYY-MM-DD. */
export const localToday = () => new Date().toLocaleDateString("en-CA");
const today = localToday;

/** What has been paid on a bill so far (advances and part payments included). */
async function paidSoFar(billId: string): Promise<number> {
  const { data } = await supabase.from("transactions").select("amount")
    .eq("bill_id", billId).eq("direction", "out").eq("status", "confirmed");
  return (data ?? []).reduce((s, t) => s + Number(t.amount), 0);
}

/** Mark a bill paid, record what was still owed as money out, and lower the cash balance. */
export async function markBillPaid(bill: FlowBill): Promise<string | null> {
  const { error } = await supabase.from("bills").update({ status: "paid" }).eq("id", bill.id).eq("business_id", bill.business_id);
  if (error) return error.message;
  const total = Number(bill.total ?? 0);
  if (total > 0) {
    const already = await paidSoFar(bill.id);
    const rest = Math.round((total - already) * 100) / 100;
    if (rest > 0) {
      await supabase.from("transactions").insert({
        business_id: bill.business_id, bill_id: bill.id, amount: rest, direction: "out",
        source: "bill", status: "confirmed", txn_date: already > 0 ? today() : bill.bill_date || today(),
        counterparty: bill.vendor, description: already > 0 ? `Final payment to ${bill.vendor || "bill"}` : `Paid ${bill.vendor || "bill"}`, category: bill.category,
      });
      await adjustCash(bill.business_id, cashDelta("paid", rest));
    }
  }
  return null;
}

/** Check a part payment or advance before saving it. Returns a message to show, or null when it's fine. */
export function partPaymentError(amount: number, total: number | null, paid: number): string | null {
  if (!Number.isFinite(amount) || amount <= 0) return "Type how much you paid.";
  const left = Math.round((Number(total ?? 0) - paid) * 100) / 100;
  if (total != null && Number(total) > 0 && amount > left + 0.001) {
    return `That's more than the Rs ${left.toLocaleString("en-PK")} still owed on this bill.`;
  }
  return null;
}

/**
 * Record an advance or part payment on a bill: saved as money out linked to the bill, taken off the cash balance.
 * The bill stays unpaid with the rest still owed, and becomes paid once payments reach its total.
 */
export async function recordPartPayment(bill: FlowBill, amount: number, date = today(), advance = false): Promise<{ error: string | null; left: number }> {
  const total = Number(bill.total ?? 0);
  const already = await paidSoFar(bill.id);
  const problem = partPaymentError(amount, bill.total, already);
  if (problem) return { error: problem, left: Math.max(0, total - already) };
  const { error } = await supabase.from("transactions").insert({
    business_id: bill.business_id, bill_id: bill.id, amount, direction: "out",
    source: "bill", status: "confirmed", txn_date: date,
    counterparty: bill.vendor, description: `${advance ? "Advance" : "Part payment"} to ${bill.vendor || "bill"}`,
    category: bill.category, note: advance ? "Advance paid" : "Part payment",
  });
  if (error) return { error: error.message, left: Math.max(0, total - already) };
  await adjustCash(bill.business_id, cashDelta("paid", amount));
  const left = Math.max(0, Math.round((total - already - amount) * 100) / 100);
  await supabase.from("bills").update({ status: left <= 0 ? "paid" : "unpaid" }).eq("id", bill.id).eq("business_id", bill.business_id);
  return { error: null, left };
}

/** Undo "paid": the bill is unpaid again, the payment is cancelled and the cash comes back. */
export async function markBillUnpaid(bill: FlowBill): Promise<string | null> {
  const { error } = await supabase.from("bills").update({ status: "unpaid" }).eq("id", bill.id).eq("business_id", bill.business_id);
  if (error) return error.message;
  const { data: payments } = await supabase.from("transactions").select("id, amount")
    .eq("bill_id", bill.id).eq("source", "bill").eq("status", "confirmed");
  for (const p of payments ?? []) {
    await supabase.from("transactions").update({ status: "rejected", note: "Bill marked unpaid" }).eq("id", p.id);
    await adjustCash(bill.business_id, Number(p.amount));
  }
  return null;
}

/** The upload was money coming in: record it as income, take it out of bills, raise the cash balance. */
export async function markMoneyReceived(bill: FlowBill): Promise<string | null> {
  const amount = Number(bill.total ?? 0);
  // On a payment receipt the AI often reads the user's own shop ("Paid to") as the name; that's not the payer.
  const { data: biz } = await supabase.from("businesses").select("name").eq("id", bill.business_id).single();
  const payer = payerName(bill.vendor, biz?.name);
  if (amount > 0) {
    const { error } = await supabase.from("transactions").insert({
      business_id: bill.business_id, bill_id: bill.id, amount, direction: "in",
      source: "manual", status: "confirmed", txn_date: bill.bill_date || today(),
      counterparty: payer, description: `Received from ${payer || "a client"}`,
      category: "Income", note: "Uploaded as money received",
    });
    if (error) return error.message;
  }
  // Not a bill we owe: keep the file but take it out of bills and spending.
  const { error } = await supabase.from("bills").update({ status: "rejected" }).eq("id", bill.id).eq("business_id", bill.business_id);
  if (error) return error.message;
  await adjustCash(bill.business_id, cashDelta("received", amount));
  return null;
}

/** The payer's name, unless the AI picked up the user's own business name instead. */
export function payerName(vendor: string | null, ownName: string | null | undefined): string | null {
  const v = vendor?.trim();
  if (!v) return null;
  const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
  return ownName && norm(v) === norm(ownName) ? null : v;
}

/**
 * True when the name we read can't be trusted: nothing was read, or it's the user's own shop
 * (the AI picked up "Paid to" / "Customer" instead of the other side). Such uploads go to Review.
 */
export function nameNeedsCheck(vendor: string | null | undefined, ownName: string | null | undefined): boolean {
  return payerName(vendor ?? null, ownName) === null;
}

/** Apply the user's choice to a bill that W1 saved. */
export async function applyDocKind(kind: DocKind, bill: FlowBill): Promise<string | null> {
  if (kind === "paid") return markBillPaid(bill);
  if (kind === "received") return markMoneyReceived(bill);
  return null;
}

export type KindWarning = { message: string; suggest: DocKind; suggestLabel: string; keepLabel: string };

const niceDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/**
 * Gently catch a document put in the wrong section, using what was read from it.
 * Returns null when the choice looks right.
 */
export function kindWarning(
  kind: DocKind,
  bill: { due_date: string | null; bill_date: string | null; total?: number | null },
  todayIso: string,
): KindWarning | null {
  const due = bill.due_date;
  if (kind === "to_pay" && due && due < todayIso) {
    return {
      message: `The due date (${niceDate(due)}) has already passed. Are you sure you still need to pay it? If you've paid it, save it under "I already paid" instead.`,
      suggest: "paid", suggestLabel: "I already paid it", keepLabel: "Still need to pay",
    };
  }
  if (kind === "to_pay" && !due && bill.bill_date && bill.bill_date <= todayIso) {
    return {
      message: `This looks like a receipt with no due date. If you've already paid it, save it under "I already paid".`,
      suggest: "paid", suggestLabel: "I already paid it", keepLabel: "Still need to pay",
    };
  }
  if (kind === "paid" && due && due >= todayIso) {
    return {
      message: `This bill is due on ${niceDate(due)}, which hasn't come yet. Have you already paid it? If not, save it under "I still need to pay" so we can remind you.`,
      suggest: "to_pay", suggestLabel: "Not paid yet", keepLabel: "Yes, I paid it",
    };
  }
  if (kind === "received" && due) {
    return {
      message: `This looks like a bill (it has a due date, ${niceDate(due)}), not money someone paid you. Is it really money you received?`,
      suggest: due < todayIso ? "paid" : "to_pay",
      suggestLabel: due < todayIso ? "It's a bill I paid" : "It's a bill I need to pay",
      keepLabel: "Yes, money I received",
    };
  }
  return null;
}

/** Plain-language reasons a bill is waiting in Review, most important first. */
export function reviewReasons(
  bill: { vendor: string | null; total: number | null; bill_date: string | null; due_date: string | null; duplicate_of: string | null; confidence?: number | null },
  opts: { ownName?: string | null | undefined; kind?: DocKind | null; sample?: boolean; todayIso: string },
): string[] {
  if (opts.sample) return ["This is a made-up sample bill. It can only be rejected."];
  const out: string[] = [];
  if (bill.duplicate_of) out.push("It looks like a bill you've already uploaded (same shop, amount and date).");
  if (!bill.vendor?.trim()) out.push(opts.kind === "received" ? "We couldn't read who paid you." : "We couldn't read the shop or company name.");
  else if (nameNeedsCheck(bill.vendor, opts.ownName)) out.push(`We read your own shop's name ("${bill.vendor}") instead of ${opts.kind === "received" ? "the client who paid you" : "the shop that billed you"}.`);
  if (bill.total == null) out.push("We couldn't read the total amount.");
  if (!bill.bill_date) out.push("We couldn't read the date.");
  if (opts.kind) {
    const w = kindWarning(opts.kind, bill, opts.todayIso);
    if (w) out.push(w.message);
  }
  if (bill.confidence != null && Number(bill.confidence) < 0.7) {
    out.push(`Our AI wasn't fully sure it read this correctly (${Math.round(Number(bill.confidence) * 100)}% sure). Please compare it with the photo.`);
  }
  if (!out.length) out.push("Our AI wasn't fully sure it read this correctly. Please compare it with the photo.");
  return out;
}

/* ---------- Auto-sorting: the AI decides what each upload is ---------- */

export type AiHints = { doc_type: "paid_receipt" | "bill_to_pay" | "money_received" | null; amount_paid: number | null; balance_due: number | null };

const posNum = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v.replace(/[^0-9.-]/g, "")) : NaN;
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
};

/** What the bill reader said about the document type and any advance, from its reply. Missing parts are null. */
export function readAiHints(payload: unknown): AiHints {
  const p = (payload && typeof payload === "object" ? payload : {}) as Record<string, unknown>;
  const t = p["doc_type"];
  return {
    doc_type: t === "paid_receipt" || t === "bill_to_pay" || t === "money_received" ? t : null,
    amount_paid: posNum(p["amount_paid"]),
    balance_due: posNum(p["balance_due"]),
  };
}

export type AutoDecision = {
  kind: DocKind;
  /** Advance already paid on a bill that still has a balance: record it as a part payment. */
  advance: number | null;
  /** When the reader gave the balance as the total, the bill's real total (advance + balance). */
  fixTotal: number | null;
  /** Plain words for the user: why we sorted it this way. */
  reason: string;
};

const rs = (n: number) => `Rs ${n.toLocaleString("en-PK")}`;

/**
 * Decide what an upload is. With `chosen` (the user picked a section) we keep their choice and only work out
 * an advance on a bill to pay. Without it, the AI's reading decides, and the due date settles it if the AI said nothing.
 */
export function decideKind(hints: AiHints, bill: { total: number | null; due_date: string | null }, todayIso: string, chosen?: DocKind): AutoDecision {
  let total = posNum(bill.total);
  let fixTotal: number | null = null;
  const paid = hints.amount_paid;
  const balance = hints.balance_due;
  if (paid && balance && total && Math.abs(total - balance) < 1) {
    // The reader put the balance in "total": the bill was really advance + balance.
    total = Math.round((paid + balance) * 100) / 100;
    fixTotal = total;
  }
  const hasSplit = paid != null && total != null && paid < total - 0.5 && (balance == null || balance > 0);
  const fullyPaid = paid != null && total != null && paid >= total - 0.5;

  if (chosen) {
    const advance = chosen === "to_pay" && hasSplit ? paid : null;
    return { kind: chosen, advance, fixTotal: advance ? fixTotal : null, reason: "" };
  }
  if (hints.doc_type === "money_received") return { kind: "received", advance: null, fixTotal: null, reason: "It looks like money paid to you." };
  if (hasSplit) {
    const left = Math.round((total! - paid!) * 100) / 100;
    return { kind: "to_pay", advance: paid, fixTotal, reason: `It shows ${rs(paid!)} already paid and ${rs(left)} still to pay.` };
  }
  if (fullyPaid || hints.doc_type === "paid_receipt") return { kind: "paid", advance: null, fixTotal: null, reason: "It looks like a receipt you've already paid." };
  if (hints.doc_type === "bill_to_pay") return { kind: "to_pay", advance: null, fixTotal: null, reason: "It looks like a bill you still need to pay." };
  if (bill.due_date && bill.due_date >= todayIso) return { kind: "to_pay", advance: null, fixTotal: null, reason: "It has a due date that hasn't passed yet." };
  return { kind: "paid", advance: null, fixTotal: null, reason: "It has no due date coming up, so we saved it as paid." };
}

const ADVANCE_STORE = "invoiceiq-advances";

/** Remember an advance read from a bill that went to Review, so approving it can split the bill too. */
export function rememberAdvance(filePath: string, advance: number | null) {
  try {
    const all = JSON.parse(localStorage.getItem(ADVANCE_STORE) || "{}") as Record<string, number>;
    if (advance) all[filePath] = advance; else delete all[filePath];
    localStorage.setItem(ADVANCE_STORE, JSON.stringify(all));
  } catch { /* storage unavailable */ }
}

export function recalledAdvance(filePath: string | null | undefined): number | null {
  if (!filePath) return null;
  try {
    const all = JSON.parse(localStorage.getItem(ADVANCE_STORE) || "{}") as Record<string, number>;
    return posNum(all[filePath]);
  } catch { return null; }
}

/** Split a bill to pay into the advance already paid and the rest still owed. Returns what's left, or an error. */
export async function splitAdvance(bill: FlowBill, advance: number): Promise<{ error: string | null; left: number }> {
  return recordPartPayment(bill, advance, bill.bill_date || today(), true);
}
