/** Common email providers, most used first (Gmail always on top). */
export const EMAIL_DOMAINS = ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com", "live.com", "proton.me"];

/** Once the user types "@", suggest full addresses for the domains that match what they've typed after it. */
export function emailSuggestions(value: string, limit = 5): string[] {
  const at = value.indexOf("@");
  if (at < 1 || value.indexOf("@", at + 1) !== -1) return [];
  const name = value.slice(0, at).trim();
  const typed = value.slice(at + 1).trim().toLowerCase();
  if (!name || /\s/.test(name)) return [];
  const matches = EMAIL_DOMAINS.filter((d) => d.startsWith(typed) && d !== typed);
  return matches.slice(0, limit).map((d) => `${name}@${d}`);
}
