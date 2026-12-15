export const HELP_TOPICS = ["Problem with a bill or upload", "Account or sign in", "Plans and payment", "Something else"] as const;
export const HELP_MAX = 2000;

export function validateHelpMessage(message: string): string | null {
  const m = message.trim();
  if (m.length < 10) return "Please tell us a little more (at least 10 characters).";
  if (m.length > HELP_MAX) return `Please keep it under ${HELP_MAX} characters.`;
  return null;
}

/** Friendly text when the help table isn't set up yet or the send fails. */
export function helpSendError(e: { code?: string; message?: string }): string {
  if (e.code === "42P01" || e.code === "PGRST205" || /could not find the table|does not exist/i.test(e.message ?? ""))
    return "Help messages aren't switched on yet. Please try again later.";
  return `We couldn't send your message: ${e.message ?? "unknown error"}. Please try again.`;
}
