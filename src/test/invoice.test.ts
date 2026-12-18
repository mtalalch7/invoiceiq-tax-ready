import { describe, expect, it } from "vitest";
import { invoiceMessage, invoiceTotals, nextInvoiceNumber, waLink, waPhone, type Invoice } from "@/lib/invoice";

describe("invoice maker", () => {
  it("adds up lines, discount and tax", () => {
    expect(invoiceTotals([{ description: "Shirt", qty: 3, price: 1500 }, { description: "Bag", qty: 1, price: 2000 }], 10, 500))
      .toEqual({ subtotal: 6500, discount: 500, tax: 600, total: 6600 });
    expect(invoiceTotals([], 0, 100).total).toBe(0);
  });
  it("numbers invoices per day", () => {
    expect(nextInvoiceNumber([], "2026-12-18")).toBe("INV-20261218-1");
    expect(nextInvoiceNumber(["INV-20261218-1", "INV-20261218-4", "INV-20261217-9"], "2026-12-18")).toBe("INV-20261218-5");
  });
  it("turns Pakistani numbers into wa.me form", () => {
    expect(waPhone("0300 1234567")).toBe("923001234567");
    expect(waPhone("+92 300-1234567")).toBe("923001234567");
    expect(waPhone("3001234567")).toBe("923001234567");
    expect(waPhone("12")).toBeNull();
  });
  it("writes the WhatsApp message", () => {
    const inv: Invoice = { id: "1", number: "INV-20261218-1", customer: "Hassan Traders", phone: "", date: "2026-12-18", due: "2026-12-25",
      lines: [{ description: "Kurta", qty: 2, price: 2500 }], taxPct: 0, discount: 0, note: "", status: "sent" };
    const m = invoiceMessage(inv, "Talal Test Shop", (s) => s);
    expect(m).toContain("Invoice INV-20261218-1 from Talal Test Shop");
    expect(m).toContain("*Total: Rs 5,000*");
    expect(m).toContain("Please pay by 2026-12-25.");
    expect(waLink("923001234567", "Hi there")).toBe("https://wa.me/923001234567?text=Hi%20there");
  });
});
