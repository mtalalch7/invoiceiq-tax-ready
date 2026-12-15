export const BUSINESS_TYPES = ["Shop", "Online store / clothing", "Clinic", "School", "NGO", "Housing society", "Other"] as const;

/** Spending categories suggested in Review for each business type (the user can still type any category). */
export const DEFAULT_CATEGORIES: Record<string, string[]> = {
  "Online store / clothing": ["Fabric", "Stitching", "Packaging", "Delivery", "Marketing"],
};
export const GENERAL_CATEGORIES = ["Rent", "Utilities", "Salaries", "Supplies and stock", "Food", "Transport", "Other"];

export function categorySuggestions(businessType: string | null | undefined): string[] {
  const own = DEFAULT_CATEGORIES[businessType ?? ""] ?? [];
  return [...own, ...GENERAL_CATEGORIES.filter((c) => !own.includes(c))];
}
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
