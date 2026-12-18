/**
 * Guided tour: walks a new account through the real pages, one step per page.
 * State lives in localStorage so it survives page changes and refreshes.
 */
import { useSyncExternalStore } from "react";

export type TourStep = {
  path: "/app" | "/upload" | "/review" | "/records" | "/insights" | "/statements" | "/tax-pack" | "/settings/bank-emails" | "/settings/team" | "/settings/plan" | "/documents" | "/invoice" | "/settings/chat-apps";
  /** Which menu item the "Next" button names (matches the label in the header or settings tabs). */
  nav: string | null;
  /** What to spotlight: a data-tour value on the page, "nav:<Label>" for a menu item, or null for a centred card. */
  target: string | null;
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
      path: "/app", nav: null, target: null, title: "Welcome to InvoiceIQ 👋",
      body: "Let's take a quick look around. We'll point at each button and tell you what it does. It only takes a minute, and you can end the tour any time.",
    },
  ];
  if (!filer) {
    steps.push({
      path: "/app", nav: null, target: "upload-button", title: "Add a bill or receipt",
      body: "This is where most days start. Tap here to add a photo of any bill or receipt, and we'll read it for you.",
    });
  }
  if (!student) {
    steps.push({
      path: "/app", nav: null, target: "review-card", title: "Things to check",
      body: "If we weren't sure about something we read, it waits for you here. Tap the card to check it.",
    });
  }
  if (!filer) {
    steps.push({
      path: "/app", nav: null, target: "whatsapp", title: "Bills by WhatsApp",
      body: "Connect once, then just send bill photos to InvoiceIQ on WhatsApp. They're saved for you.",
    });
  }
  if (!student) {
    steps.push({
      path: "/app", nav: null, target: "health", title: "Health, alerts and forecast",
      body: "Your business score, things we noticed (like double payments or a bill higher than usual), a 30-day cash forecast, and \"Explain my month\".",
    });
  }
  steps.push({
    path: "/app", nav: null, target: "jump", title: "Jump anywhere",
    body: "Press Ctrl K (or tap here) and type where you want to go.",
  });
  steps.push({
    path: "/app", nav: null, target: "cash", title: student ? "How long your money lasts" : "Your cash",
    body: "Enter the cash you have right now. After that it updates by itself: money you receive is added, and bills you pay are taken off.",
  });
  if (!filer) {
    steps.push({
      path: "/app", nav: null, target: "ask", title: "Ask about your money",
      body: "Type a question in plain words, like \"which bills are due this week?\", and get a quick answer from your own records.",
    });
    steps.push(
      {
        path: "/upload", nav: "Upload", target: "quick-upload", title: "Upload straight to InvoiceIQ",
        body: "Tap \"Photos or files\" to pick many photos or PDFs at once, or \"Take photos\" to snap bill after bill with the camera. They wait in a tray until you tap Read.",
      },
      {
        path: "/upload", nav: "Upload", target: "quick-upload", title: "How the AI reads them",
        body: "Everything uploads first, so you can keep using the app. Then the AI reads each one in the background: shop, date, items, total and tax. It decides what it is: a bill you paid, a bill still to pay, or money a client paid you.",
      },
      {
        path: "/upload", nav: "Upload", target: "quick-upload", title: "Advances are split for you",
        body: "If a bill shows an advance paid and an amount still due, we split it: the paid part goes to Expenses and the rest waits in To pay. You'll get a note with a Review button to check it.",
      },
      {
        path: "/upload", nav: "Upload", target: "quick-upload", title: "Clear ones go straight in",
        body: "Bills the AI is sure about go straight to your records. Blurry or unclear ones go to Review, with a note saying why. Every photo and PDF is also kept in Your uploads.",
      },
      {
        path: "/upload", nav: "Upload", target: "kinds", title: "Or choose the section yourself",
        body: "\"I already paid\", \"I still need to pay\" or \"Money I received\". Then add the photos below.",
      },
    );
  }
  steps.push(
    {
      path: "/review", nav: "Review", target: "nav:Review", title: "Review",
      body: "Anything we weren't sure about lands here, with a short note saying why. Fix what's off, pick paid, to pay, money in or half paid, then Approve.",
    },
    {
      path: "/records", nav: student ? "Spending" : "Expenses", target: "records-tabs", title: student ? "Income and spending" : "Sales and expenses",
      body: student
        ? "Income and Spending each have their own page, with a total at the top, so the two never mix. Paid a bill later? Open it and press Mark paid, and your cash updates. You can also download everything as Excel."
        : "Sales and Expenses each have their own page, with a total at the top. Open a bill to Mark paid or record a part payment. You can also download everything as Excel.",
    },
    {
      path: "/records", nav: student ? "Spending" : "Expenses", target: "records-tabs", title: "Delete or find the bill",
      body: "Open a bill to Delete it or Remove it from your records. Every entry has a Delete too, and we always ask \"Are you sure?\" first. Your cash is fixed for you. Tap \"See the bill\" to see the photo it came from.",
    },
    {
      path: "/documents", nav: "Your uploads", target: "nav:Your uploads", title: "Your uploads",
      body: "Every photo and PDF you've uploaded, with what it became. Tap one to see it, jump to its record, remove it from your records or delete it. Each record also has a link back to its bill.",
    },
    ...(!student && !filer ? [{
      path: "/invoice" as const, nav: "New invoice", target: "nav:New invoice", title: "Make an invoice",
      body: "Make an invoice for a customer, send it on WhatsApp or as a PDF, and mark it paid when the money comes in.",
    }] : []),
    {
      path: "/insights", nav: "Insights", target: "nav:Insights", title: "Insights",
      body: "Your sales and expenses side by side each month, with profit, plus where your money goes by category and your biggest shops.",
    },
    {
      path: "/statements", nav: "Statements", target: "nav:Statements", title: "Bank statements",
      body: "Upload your bank's PDF statements here. The grid shows which months you have and which are still missing for the tax year.",
    },
    {
      path: "/tax-pack", nav: "Tax pack", target: "nav:Tax pack", title: "Tax pack: everything for your tax filer",
      body: "This page gathers what your tax filer (the person who files your return) needs for the year: your records, your documents and a short note. Let's go through it.",
    },
    {
      path: "/tax-pack", nav: "Tax pack", target: "tax-checklist", title: "Is everything ready?",
      body: "A quick checklist for the tax year. A green tick means it's done; anything else, like a missing bank statement month, shows what to add before you send.",
    },
    {
      path: "/tax-pack", nav: "Tax pack", target: "filer-docs", title: "Documents for your filer",
      body: "Your filer may also need papers like a salary tax certificate, tax deduction certificates from banks, or property tax receipts. Press the Upload button next to any item to add a photo or PDF. Only add the ones that apply to you.",
    },
    {
      path: "/tax-pack", nav: "Tax pack", target: "tax-download", title: "Your records as Excel",
      body: "Download Excel gives you every confirmed record for the year in one file, ready for your filer. (This needs the Student or Business Pro plan.)",
    },
    {
      path: "/tax-pack", nav: "Tax pack", target: "filer-note", title: "Send it to your filer",
      body: "Press \"Prepare note for my filer\" and we write a short summary of your year. Read it, change anything you like, tick the box to include secure links to your documents, type your filer's email and press Send. The Excel file goes with it.",
    },
  );
  if (!filer) {
    steps.push({
      path: "/settings/bank-emails", nav: "Bank emails", target: "nav:Bank emails", title: "Bank emails",
      body: "Forward your bank's alert emails and statements to your own InvoiceIQ address, and we add the payments for you. The steps are on this page.",
    });
  }
  if (owner && !student) {
    steps.push({
      path: "/settings/team", nav: "Team", target: "nav:Team", title: "Invite your team",
      body: "Invite your accountant or tax filer by email. They see your records without ever needing your login.",
    });
  }
  if (owner) {
    steps.push({
      path: "/settings/plan", nav: "Plan", target: "nav:Plan", title: `Upgrade to ${plan}`,
      body: `You start on Free. Choose ${plan} here when you need more bill reads each month and bank emails. You can switch back any time.`,
    });
  } else {
    steps.push({
      path: "/app", nav: null, target: "tour-link", title: "That's everything",
      body: "Only the account owner can change the plan or the team. You can take this tour again from here whenever you like.",
    });
  }
  return steps;
}
