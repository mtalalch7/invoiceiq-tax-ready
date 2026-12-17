import { describe, expect, it } from "vitest";
import { whatsappLink } from "@/lib/chat-channels";

describe("WhatsApp connect link", () => {
  it("is only shown once a number is set", () => {
    expect(whatsappLink("", "abc123")).toBeNull();
  });
  it("prefills the link message", () => {
    expect(whatsappLink("15551234567", "abc123")).toBe("https://wa.me/15551234567?text=LINK%20abc123");
    expect(whatsappLink("15551234567", "bad token!")).toBeNull();
  });
});
