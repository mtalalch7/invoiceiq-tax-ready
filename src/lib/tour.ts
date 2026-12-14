/** Welcome tour shown once to a brand-new account, right after onboarding. */

export type TourStep = { title: string; body: string; where: string; to: string };

export const TOUR_KEY = "invoiceiq-tour";

/** Remember that a new account should be offered the tour (set when onboarding finishes). */
export function markTourOffer(storage: Pick<Storage, "setItem"> = localStorage) {
  storage.setItem(TOUR_KEY, "offer");
}

export function shouldOfferTour(storage: Pick<Storage, "getItem"> = localStorage) {
  return storage.getItem(TOUR_KEY) === "offer";
}

export function markTourSeen(storage: Pick<Storage, "setItem"> = localStorage) {
  storage.setItem(TOUR_KEY, "seen");
}

export function tourSteps(accountType: "business" | "personal", owner: boolean): TourStep[] {
  const student = accountType === "personal";
  const steps: TourStep[] = [
    {
      title: "1. Upload a bill",
      body: "Click Upload a bill on Home (or Upload in the menu). Take a photo of a bill or receipt, or pick a PDF. We read the shop, date and amount for you.",
      where: "Upload",
      to: "/upload",
    },
    {
      title: "2. Check it in Review",
      body: "If we weren't sure about something, the bill waits in Review. Fix anything wrong and press Confirm.",
      where: "Review",
      to: "/review",
    },
    {
      title: "3. See your records",
      body: "Records lists every bill and bank payment. You can search them and download an Excel file.",
      where: "Records",
      to: "/records",
    },
    {
      title: "4. Add your bank",
      body: "In Settings, open Bank emails. Forward your bank's alert emails and statements to your own InvoiceIQ address and we add them for you.",
      where: "Settings › Bank emails",
      to: "/settings/bank-emails",
    },
    {
      title: student ? "5. Ask and plan" : "5. Ask, Insights and Tax pack",
      body: student
        ? "Back on Home you can set a savings goal and ask questions like \"what bills are due this week?\". Insights shows where your money goes."
        : "On Home you can ask questions like \"what bills are due this week?\". Insights shows where money goes, and Tax pack sends your year to your tax filer.",
      where: student ? "Home and Insights" : "Insights and Tax pack",
      to: student ? "/insights" : "/tax-pack",
    },
  ];
  steps.push({
    title: student ? "6. Get the Student plan" : "6. Upgrade to Pro",
    body: owner
      ? `You start on Free. To read more bills and unlock bank emails, go to Settings, then Plan, and pick ${student ? "Student" : "Pro"}.`
      : "Only the account owner can change the plan, in Settings › Plan.",
    where: "Settings › Plan",
    to: "/settings/plan",
  });
  return steps;
}
