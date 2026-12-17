import { nameNeedsCheck } from "@/lib/money-flow";
import { isSampleBill } from "@/lib/uploads";

/** Only items the AI was at least this sure about can be approved in one go. */
export const BULK_MIN_CONFIDENCE = 0.9;

type BillLike = {
  vendor: string | null; bill_date: string | null; total: number | null;
  duplicate_of: string | null; file_path: string | null; confidence?: number | null;
};
type TxnLike = { amount: number | null; txn_date: string | null; confidence?: number | null };

const sure = (c: number | null | undefined) => c != null && Number(c) >= BULK_MIN_CONFIDENCE;

/**
 * A bill can be approved without opening it only when the AI was very sure, every key field
 * was read, it isn't a possible duplicate, and it isn't the sample bill.
 */
export function billBulkApprovable(bill: BillLike, ownName?: string | null): boolean {
  return sure(bill.confidence)
    && !bill.duplicate_of
    && !isSampleBill(bill.file_path)
    && !!bill.bill_date
    && bill.total != null && Number(bill.total) > 0
    && !nameNeedsCheck(bill.vendor, ownName ?? null);
}

export function txnBulkApprovable(t: TxnLike): boolean {
  return sure(t.confidence) && !!t.txn_date && t.amount != null && Number(t.amount) > 0;
}
