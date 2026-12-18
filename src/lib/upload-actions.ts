import { supabase } from "@/lib/supabase";
import { adjustCash } from "@/lib/money-flow";

/** One upload, as the bills table keeps it. */
export type UploadRef = { id: string; business_id: string; file_path: string | null };
/** One record line, as the transactions table keeps it. */
export type TxnRef = { id: string; business_id: string; direction: string; amount: number; status: string; source: string | null };

/** Payments InvoiceIQ made itself (from an upload, or typed in) moved the cash balance, so taking them out moves it back. */
const movedCash = (t: TxnRef) => t.status === "confirmed" && (t.source === "bill" || t.source === "manual");
const undoCash = (t: TxnRef) => (t.direction === "in" ? -1 : 1) * Number(t.amount);

/** Take an upload out of Sales and Expenses but keep the photo in Your uploads. */
export async function removeFromRecords(bill: UploadRef): Promise<void> {
  const { data, error } = await supabase.from("transactions").select("id, business_id, direction, amount, status, source")
    .eq("business_id", bill.business_id).eq("bill_id", bill.id);
  if (error) throw error;
  for (const t of (data ?? []) as TxnRef[]) {
    if (t.source === "bill" || t.source === "manual") {
      if (t.status === "rejected") continue;
      const u = await supabase.from("transactions").update({ status: "rejected" }).eq("id", t.id).eq("business_id", t.business_id);
      if (u.error) throw u.error;
      if (movedCash(t)) await adjustCash(t.business_id, undoCash(t));
    } else {
      // A bank statement line matched to this bill stays; it just isn't linked any more.
      await supabase.from("transactions").update({ bill_id: null }).eq("id", t.id).eq("business_id", t.business_id);
    }
  }
  const b = await supabase.from("bills").update({ status: "rejected" }).eq("id", bill.id).eq("business_id", bill.business_id);
  if (b.error) throw b.error;
}

/**
 * Delete an upload everywhere: its payments, the bill and the file.
 * It is taken out of the records first, so if the database only lets the owner delete,
 * the upload still stops counting ("removed") and nothing is left half done.
 */
export async function deleteUpload(bill: UploadRef): Promise<"deleted" | "removed"> {
  await removeFromRecords(bill);
  await supabase.from("transactions").delete().eq("business_id", bill.business_id).eq("bill_id", bill.id);
  await supabase.from("bills").update({ duplicate_of: null }).eq("business_id", bill.business_id).eq("duplicate_of", bill.id);
  const { data, error } = await supabase.from("bills").delete().eq("id", bill.id).eq("business_id", bill.business_id).select("id");
  if (error || !data?.length) return "removed";
  if (bill.file_path) await supabase.storage.from("bills").remove([bill.file_path]);
  return "deleted";
}

/** Delete one sale or payment from the records. Falls back to hiding it when only the owner may delete. */
export async function deleteTxn(t: TxnRef): Promise<void> {
  const { data, error } = await supabase.from("transactions").delete().eq("id", t.id).eq("business_id", t.business_id).select("id");
  if (error || !data?.length) {
    const u = await supabase.from("transactions").update({ status: "rejected" }).eq("id", t.id).eq("business_id", t.business_id);
    if (u.error) throw u.error;
  }
  if (movedCash(t)) await adjustCash(t.business_id, undoCash(t));
}
