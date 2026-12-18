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
  /** Names the step, for steps other parts of the app act on (the practice upload). */
  id?: string;
  /**
   * "Your turn": the user taps the highlighted thing instead of Next.
   * until "path": done when they reach the next step's page; "click": done when they tap it;
   * "event": done when the page says so (see finishTourAction).
   */
  doIt?: { label: string; until: "path" | "click" | "event" };
  /** An example picture of what this looks like once used, shown in the tour card. */
  image?: { src: string; alt: string; caption: string };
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

/** Pages call this when a "Your turn" step with until "event" is done, e.g. the practice read finished. */
/** The tour asks the header to open the ☰ menu ("menu"), the More list ("more"), or close them ("close"). */
export const TOUR_MENU_EVENT = "invoiceiq-tour-menu";

export const TOUR_ACTION_EVENT = "invoiceiq-tour-action";
export function finishTourAction(id: string) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(TOUR_ACTION_EVENT, { detail: id }));
}

export function tourSteps(accountType: "business" | "personal", role: string | null | undefined): TourStep[] {
  const student = accountType === "personal";
  const owner = role === "owner";
  const filer = role === "tax_filer";
  const plan = student ? "Student" : "Pro";
  const expenses = student ? "Spending" : "Expenses";
  const steps: TourStep[] = [
    {
      path: "/app", nav: null, target: null, title: "Welcome to InvoiceIQ 👋",
      body: "This is a hands-on tour. When a card says \"Your turn\", tap the glowing button to see what it does. You'll even try a practice upload. End the tour any time.",
    },
  ];
  if (!student) {
    steps.push({
      path: "/app", nav: null, target: "review-card", title: "Things to check",
      body: "If we weren't sure about something we read, it waits for you here. Tap the card to check it.",
    });
  }
  if (!filer) {
    steps.push({
      path: "/app", nav: null, target: "whatsapp", title: "Bills by WhatsApp",
      body: "Connect once, then send bill photos to InvoiceIQ on WhatsApp. Write \"to pay\" if it isn't paid yet, or \"received\" if a customer paid you. We save it and reply.",
      image: { src: "/tour/whatsapp.webp", alt: "A WhatsApp chat: a receipt photo sent, and InvoiceIQ replying Saved as paid", caption: "Example: send a photo, get \"Saved as paid\" back" },
    });
  }
  if (!student) {
    steps.push({
      path: "/app", nav: null, target: "health", title: "Health, alerts and forecast",
      body: "Your business score, things we noticed (like double payments or a bill higher than usual), a 30-day cash forecast, and \"Explain my month\".",
    });
  }
  steps.push({
    path: "/app", nav: null, target: "cash", title: student ? "How long your money lasts" : "Your cash",
    body: "Enter the cash you have right now. After that it updates by itself: money you receive is added, and bills you pay are taken off.",
  });
  if (!filer) {
    steps.push({
      path: "/app", nav: null, target: "ask", title: "Ask about your money",
      body: "Type a question in plain words, like \"which bills are due this week?\", and get a quick answer from your own records.",
    });
  }
  steps.push({
    path: "/app", nav: null, target: "jump", title: "Jump anywhere",
    body: "Press Ctrl K (or tap here) and type where you want to go.",
  });
  if (!filer) {
    steps.push(
      {
        path: "/app", nav: null, target: "upload-button", title: "Let's add some bills",
        body: "Most days start here.",
        doIt: { label: student ? "Tap \"Add a bill\"" : "Tap \"Upload a bill\"", until: "path" },
      },
      {
        id: "practice-add", path: "/upload", nav: "Upload", target: "practice-add", title: "Practice with example bills",
        body: "Normally you'd tap \"Photos or files\" and pick lots of bills at once, or \"Take photos\" to snap one after another. Let's practise with 4 example bills. Nothing gets saved.",
        doIt: { label: "Tap \"Add 4 example bills\"", until: "click" },
      },
      {
        id: "practice-read", path: "/upload", nav: "Upload", target: "practice-read", title: "They wait in a tray",
        body: "Add as many as you like, then read them all at once. They upload first, so you can keep using the app while the AI reads.",
        doIt: { label: "Tap \"Read 4\"", until: "event" },
      },
      {
        id: "practice-result", path: "/upload", nav: "Upload", target: "practice-result", title: "Read and sorted",
        body: "The AI read each bill and decided what it is. The fabric bill had Rs 30,000 paid in advance, so we split it: that part is paid, and Rs 50,000 is still to pay. Bills we're sure about go straight to your records. Unclear ones go to Review.",
      },
      {
        id: "practice-delete", path: "/upload", nav: "Upload", target: "practice-delete", title: "Made a mistake? Delete it",
        body: "Say the Hassan Traders one shouldn't be here. Every bill and record has a Delete button like this one.",
        doIt: { label: "Tap Delete on Hassan Traders", until: "click" },
      },
      {
        id: "practice-confirm", path: "/upload", nav: "Upload", target: "practice-confirm", title: "We always ask first",
        body: "Nothing is deleted until you say yes, so a slip of the finger is safe. Deleting takes it out of your records and puts your cash back.",
        doIt: { label: "Tap \"Yes, delete\"", until: "click" },
      },
      {
        path: "/upload", nav: "Upload", target: "kinds", title: "Or choose the section yourself",
        body: "Prefer to sort them yourself? Pick \"I already paid\", \"I still need to pay\" or \"Money I received\", then add the photos below.",
      },
      {
        path: "/upload", nav: "Upload", target: "nav:Review", title: "Now let's check Review",
        body: "This is where unclear bills wait.",
        doIt: { label: "Tap \"Review\"", until: "path" },
      },
    );
  }
  steps.push(
    {
      path: "/review", nav: "Review", target: "nav:Review", title: "Review",
      body: "Anything we weren't sure about waits here, with a note saying why. Fix what's wrong and choose what it is. Half paid? Type what you've paid and we work out the rest. Then Approve.",
      image: { src: "/tour/review-half-paid.webp", alt: "Review with Half paid selected: already paid Rs 30,000, still to pay Rs 50,000", caption: "Example: a half paid bill being approved" },
    },
    {
      path: "/review", nav: "Review", target: `nav:${expenses}`, title: "Where your bills are kept",
      body: "Let's look at your records.",
      doIt: { label: `Tap "${expenses}"`, until: "path" },
    },
    {
      path: "/records", nav: expenses, target: "records-tabs", title: student ? "Income and spending" : "Sales and expenses",
      body: student
        ? "Income and Spending each have their own page, with a total at the top, so the two never mix. You can also download everything as Excel."
        : "Sales and Expenses each have their own page, with a total at the top. You can also download everything as Excel.",
    },
    {
      path: "/records", nav: expenses, target: "first-bill", title: "Open a bill",
      body: "Every bill opens up to show the photo, what's paid and what's left.",
      doIt: { label: "Tap a bill", until: "click" },
    },
    {
      path: "/records", nav: expenses, target: "bill-actions", title: "Pay, fix or delete",
      body: "Here you can Mark paid, record a part payment, or Delete it. Remove from records keeps the photo. We always ask \"Are you sure?\" first, and your cash is put back for you. Sales and payments have a Delete under them too.",
      image: { src: "/tour/record-delete.webp", alt: "A bill with an Are you sure? box and Yes, delete and Cancel buttons", caption: "Example: deleting a bill asks first" },
    },
    {
      path: "/records", nav: expenses, target: "bill-photo-link", title: "See the bill behind a record",
      body: "\"See it in Your uploads\" opens the photo it came from. Payments from an upload have a \"See the bill\" link too.",
      image: { src: "/tour/see-bill.webp", alt: "A payment record with a See the bill link under it", caption: "Example: a payment with its See the bill link" },
    },
    {
      path: "/documents", nav: "Your uploads", target: "nav:Your uploads", title: "Your uploads",
      body: "Every photo and PDF you've uploaded or sent on WhatsApp, with what it became: Paid, To pay, Part paid, Money in or Needs review. Tap one to see it full size or jump to its record.",
      image: { src: "/tour/uploads.webp", alt: "A grid of uploaded bills, each labelled Part paid, To pay, Paid or Money in", caption: "Example: your uploads, labelled by what they became" },
    },
    {
      path: "/documents", nav: "Your uploads", target: "nav:Your uploads", title: "Remove or delete an upload",
      body: "Open an upload. \"Remove from records\" takes it out of Sales and Expenses but keeps the photo. \"Delete\" removes the photo and its records. Both ask \"Are you sure?\" first.",
      image: { src: "/tour/upload-delete.webp", alt: "An opened upload with an Are you sure? box: the photo is deleted and it comes out of your records too", caption: "Example: deleting an upload" },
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
