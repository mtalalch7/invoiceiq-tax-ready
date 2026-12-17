/** WhatsApp intake. Fill this in once the Meta WhatsApp number exists. */
export const WHATSAPP_NUMBER = "15556409545"; // e.g. "15551234567" (digits only, with country code)

/** The one-time link that connects a WhatsApp chat to this account. The code is the account's private inbox token. */
export function whatsappLink(number: string, token: string): string | null {
  if (!/^\d{6,15}$/.test(number) || !/^[A-Za-z0-9_-]{6,64}$/.test(token)) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(`LINK ${token}`)}`;
}
