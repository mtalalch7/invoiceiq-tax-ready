import { describe, expect, it } from "vitest";
import { telegramLink, whatsappLink } from "@/lib/chat-channels";

describe("chat app links", () => {
  it("builds the Telegram start link only when a bot is set", () => {
    expect(telegramLink("", "abc")).toBeNull();
    expect(telegramLink("InvoiceIQ_bot", "abc123")).toBe("https://t.me/InvoiceIQ_bot?start=abc123");
    expect(telegramLink("InvoiceIQ_bot", "bad token!")).toBeNull();
  });
  it("prefills the WhatsApp link message", () => {
    expect(whatsappLink("", "abc")).toBeNull();
    expect(whatsappLink("15551234567", "abc")).toBe("https://wa.me/15551234567?text=LINK%20abc");
  });
});
