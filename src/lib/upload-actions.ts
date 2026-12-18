import { supabase } from "@/lib/supabase";

/** One upload, as the bills table keeps it. */
export type UploadRef = { id: string; business_id: string; file_path: string | null };

/** Take an upload out of Sales and Expenses but keep the photo in Your uploads. */
export async function removeFromRecords(bill: UploadRef): Promise<void> {
  const t = await supabase.from("transactions").update({ status: "rejected" })
    .eq("business_id", bill.business_id).eq("bill_id", bill.id);
  if (t.error) throw t.error;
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
