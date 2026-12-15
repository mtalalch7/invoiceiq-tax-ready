/**
 * Guided tour: walks a new account through the real pages, one step per page.
 * State lives in localStorage so it survives page changes and refreshes.
 */
import { useSyncExternalStore } from "react";

export type TourStep = {
  path: "/app" | "/upload" | "/review" | "/records" | "/insights" | "/statements" | "/tax-pack" | "/settings/bank-emails" | "/settings/team" | "/settings/plan";
  /** Which menu item to highlight (matches the label in the header or settings tabs). */
  nav: string | null;
  title: string;
  body: string;
};

/** "offer" = ask after onboarding; a number = on that step; "seen" = finished or skipped. */
export const TOUR_KEY = "invoiceiq-tour";
const EVENT = "invoiceiq-tour-change";

type KV = Pick<Storage, "getItem" | "setItem">;
function store(): KV | null {
  return typeof window === "undefined" ? null : window.localStorage;
}
function write(value: string, s: KV | null = store()) {
  s?.setItem(TOUR_KEY, value);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

export function markTourOffer(s: KV | null = store()) { write("offer", s); }
export function markTourSeen(s: KV | null = store()) { write("seen", s); }
export function setTourStep(step: number, s: KV | null = store()) { write(String(step), s); }
export function shouldOfferTour(s: KV | null = store()) { return s?.getItem(TOUR_KEY) === "offer"; }

/** The step the tour is on, or null when no tour is running. */
export function tourStep(s: KV | null = store()): number | null {
  const v = s?.getItem(TOUR_KEY);
  if (!v || !/^\d+$/.test(v)) return null;
  return Number(v);
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener("storage", cb); };
}

/** Current tour step (re-renders when it changes). */
export function useTourStep(): number | null {
  return useSyncExternalStore(subscribe, () => tourStep(), () => null);
}

export function tourSteps(accountType: "business" | "personal", role: string | null | undefined): TourStep[] {
  const student = accountType === "personal";
  const owner = role === "owner";
  const filer = role === "tax_filer";
  const plan = student ? "Student" : "Pro";
  const steps: TourStep[] = [
    {
      path: "/app", nav: null, title: "This is Home",
      body: student
        ? "Welcome! Home shows what you spent this month, bills due soon, how long your money lasts until your next allowance, and your savings goals. Tip: enter the cash you have now, and we'll keep it up to date as you pay bills and receive money. On a phone, the ☰ menu (top-left) has every page and the bar at the bottom has the main ones."
        : "Welcome! Home shows bills waiting for review, what you spent this month, bills due soon and whether your cash covers them. Tip: enter the cash you have now, and we'll keep it up to date as you pay bills and receive money. On a phone, the ☰ menu (top-left) has every page and the bar at the bottom has the main ones.",
    },
    {
      path: "/upload", nav: "Upload", title: "Upload a bill",
      body: "First tell us what it is: \"I already paid\" (a receipt), \"I still need to pay\" (a bill with a due date) or \"Money I received\" (a client paid you). Then take a photo or choose a file, and we read the name, date and amount for you. If something looks like it's in the wrong section, we'll kindly ask before saving, and you can always cancel.",
    },
    {
      path: "/review", nav: "Review", title: "Check anything we weren't sure about",
      body: "Anything we weren't sure about waits here, with a short note saying why (for example a duplicate, or a name we couldn't read). Compare it with the photo, fix anything that's off, pick what it is, then Approve or Reject. Nothing here counts until you approve it.",
    },
    {
      path: "/records", nav: "Records", title: "All your records",
      body: "Bills are on the first tab, and money in and out is under Transactions. Paid a bill later? Open it and press Mark paid, and your cash balance updates by itself. You can search, filter and download everything as an Excel file.",
    },
    {
      path: "/insights", nav: "Insights", title: "See where your money goes",
      body: "Charts of spending by month and by category, your biggest shops, and payments that repeat every month.",
    },
    {
      path: "/statements", nav: "Statements", title: "Bank statements",
      body: "Upload your bank's PDF statements here. The grid shows which months you have and which are missing for the tax year.",
    },
    {
      path: "/tax-pack", nav: "Tax pack", title: "Send your year to a tax filer",
      body: "When the tax year ends, check that nothing is missing, then send your tax filer an Excel file with a short note we write for you.",
    },
  ];
  if (!filer) {
    steps.push({
      path: "/settings/bank-emails", nav: "Bank emails", title: "Add your bank emails",
      body: "Forward your bank's alert emails and statements to your own InvoiceIQ address shown here, and we add the payments for you. Follow the steps on this page.",
    });
  }
  if (owner && !student) {
    steps.push({
      path: "/settings/team", nav: "Team", title: "Invite your team",
      body: "Invite your accountant or tax filer by email. They see your records without using your login.",
    });
  }
  if (owner) {
    steps.push({
      path: "/settings/plan", nav: "Plan", title: `Upgrade to ${plan}`,
      body: `You start on Free. Choose ${plan} here when you need more bill reads each month and bank emails. You can switch back any time. Stuck on anything? Press the Help button in the corner of any page.`,
    });
  } else {
    steps.push({
      path: "/app", nav: null, title: "That's everything",
      body: "Only the account owner can change the plan or the team. Stuck on anything? Press the Help button in the corner of any page.",
    });
  }
  return steps;
}
