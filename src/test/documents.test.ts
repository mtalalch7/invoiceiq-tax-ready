import { describe, expect, it } from "vitest";
import { byUploadMonth, docType, isPdf, type DocBill } from "@/lib/documents";

const b = (p: Partial<DocBill>): DocBill => ({ id: "b1", vendor: "V", total: 100, bill_date: "2026-12-01", status: "unpaid", file_path: "x/y.jpg", created_at: "2026-12-10T10:00:00Z", ...p });

describe("your uploads", () => {
  it("says what each file became", () => {
    expect(docType(b({ status: "paid" }), [])).toBe("paid");
    expect(docType(b({}), [])).toBe("to_pay");
    expect(docType(b({}), [{ bill_id: "b1", direction: "out", amount: 30, status: "confirmed" }])).toBe("part_paid");
    expect(docType(b({ status: "rejected" }), [{ bill_id: "b1", direction: "in", amount: 100, status: "confirmed" }])).toBe("money_in");
    expect(docType(b({ status: "rejected" }), [])).toBe("rejected");
    expect(docType(b({ status: "needs_review" }), [])).toBe("review");
  });
  it("spots PDFs and groups by upload month, newest first", () => {
    expect(isPdf("a/b.PDF")).toBe(true);
    expect(isPdf("a/b.jpg")).toBe(false);
    const g = byUploadMonth([b({ id: "1", created_at: "2026-11-02T00:00:00Z" }), b({ id: "2", created_at: "2026-12-05T00:00:00Z" })]);
    expect(g.map((x) => x.month)).toEqual(["December 2026", "November 2026"]);
  });
});
