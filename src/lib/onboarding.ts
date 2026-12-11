export const BUSINESS_TYPES = ["Shop", "Clinic", "School", "NGO", "Housing society", "Other"] as const;
export const INCOME_SOURCES = ["Allowance", "Tutoring", "Freelance", "Part-time job"] as const;

export type StudentInput = { firstName: string; allowanceDay: string; budget: string; sources: string[] };

/** Returns an error message, or null when the student step is valid. */
export function validateStudent(s: StudentInput): string | null {
  if (!s.firstName.trim()) return "Enter your first name.";
  const day = Number(s.allowanceDay);
  if (!Number.isInteger(day) || day < 1 || day > 31) return "Allowance day must be a whole number from 1 to 31.";
  const b = Number(s.budget);
  if (s.budget.trim() === "" || !Number.isFinite(b) || b < 0) return "Enter a monthly budget of 0 or more.";
  if (s.sources.length === 0) return "Pick at least one income source.";
  return null;
}
