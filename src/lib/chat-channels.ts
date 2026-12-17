/** Telegram and WhatsApp intake. Fill these in once the bot and the WhatsApp number exist. */
export const TELEGRAM_BOT = ""; // e.g. "InvoiceIQ_G03_bot" (no @)
export const WHATSAPP_NUMBER = ""; // e.g. "15551234567" (Meta test number, digits only)

/** The one-time link that connects a chat to this account. The code is the account's private inbox token. */
export function telegramLink(bot: string, token: string): string | null {
  if (!bot || !/^[A-Za-z0-9_-]{1,64}$/.test(token)) return null;
  return `https://t.me/${bot}?start=${token}`;
}

export function whatsappLink(number: string, token: string): string | null {
  if (!/^\d{6,15}$/.test(number) || !token) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(`LINK ${token}`)}`;
}
