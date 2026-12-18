/** Which menu items each kind of account sees. Kept pure so it can be tested. */
export type NavItem = {
  label: string;
  to: "/app" | "/upload" | "/review" | "/records" | "/insights" | "/statements" | "/tax-pack" | "/settings" | "/budget" | "/report" | "/invoice" | "/documents";
  tab?: "sales" | "expenses";
  icon: "home" | "upload" | "review" | "sales" | "expenses" | "tax" | "insights" | "statements" | "settings" | "goals" | "report" | "invoice" | "documents";
};

export type Nav = { main: NavItem[]; more: NavItem[]; bottom: NavItem[] };

const HOME: NavItem = { label: "Home", to: "/app", icon: "home" };
const TAX: NavItem = { label: "Tax pack", to: "/tax-pack", icon: "tax" };
const SETTINGS: NavItem = { label: "Settings", to: "/settings", icon: "settings" };
const INSIGHTS: NavItem = { label: "Insights", to: "/insights", icon: "insights" };
const STATEMENTS: NavItem = { label: "Statements", to: "/statements", icon: "statements" };
const REPORT: NavItem = { label: "Monthly report", to: "/report", icon: "report" };
const INVOICE: NavItem = { label: "New invoice", to: "/invoice", icon: "invoice" };
const UPLOADS: NavItem = { label: "Your uploads", to: "/documents", icon: "documents" };

export function navFor(accountType: string | null | undefined, role: string | null | undefined): Nav {
  if (role === "tax_filer") {
    const main = [{ ...HOME, label: "Client file" }, TAX, SETTINGS];
    return { main, more: [], bottom: main };
  }
  if (accountType === "personal") {
    const spending: NavItem = { label: "Spending", to: "/records", tab: "expenses", icon: "expenses" };
    const income: NavItem = { label: "Income", to: "/records", tab: "sales", icon: "sales" };
    const add: NavItem = { label: "Add", to: "/upload", icon: "upload" };
    return {
      main: [HOME, add, spending, income, { label: "Budget & goals", to: "/budget", icon: "goals" }, TAX, SETTINGS],
      more: [{ label: "Review", to: "/review", icon: "review" }, UPLOADS, INSIGHTS, REPORT, STATEMENTS],
      bottom: [HOME, add, spending, income],
    };
  }
  const upload: NavItem = { label: "Upload", to: "/upload", icon: "upload" };
  const sales: NavItem = { label: "Sales", to: "/records", tab: "sales", icon: "sales" };
  const expenses: NavItem = { label: "Expenses", to: "/records", tab: "expenses", icon: "expenses" };
  return {
    main: [HOME, upload, { label: "Review", to: "/review", icon: "review" }, sales, expenses, TAX],
    more: [INVOICE, UPLOADS, INSIGHTS, REPORT, STATEMENTS, SETTINGS],
    bottom: [HOME, upload, sales, expenses],
  };
}

/** Is this item the page the user is on? Sales and Expenses share /records and differ by tab. */
export function isActive(item: NavItem, pathname: string, tab: string | undefined): boolean {
  if (item.to === "/app") return pathname === "/app";
  if (item.to === "/records") return pathname === "/records" && (tab === "sales" ? "sales" : tab === "bank" ? "bank" : "expenses") === item.tab;
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

/** Pages a signed-in user may open before finishing setup. */
export const OPEN_BEFORE_SETUP = ["/app", "/help", "/settings/delete", "/settings/account"];
export const needsSetupRedirect = (pathname: string, hasWorkspace: boolean) =>
  !hasWorkspace && !OPEN_BEFORE_SETUP.includes(pathname);
