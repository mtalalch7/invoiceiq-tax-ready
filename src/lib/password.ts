export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

export type PasswordCheck = { label: string; ok: boolean; required: boolean };

/** Rules shown live under the password box when choosing a new password. */
export function passwordChecks(pw: string): PasswordCheck[] {
  return [
    { label: `At least ${PASSWORD_MIN} characters`, ok: pw.length >= PASSWORD_MIN && pw.length <= PASSWORD_MAX, required: true },
    { label: "Letters and numbers (stronger)", ok: /[a-z]/i.test(pw) && /\d/.test(pw), required: false },
  ];
}

export function passwordOk(pw: string) {
  return passwordChecks(pw).every((c) => !c.required || c.ok);
}
