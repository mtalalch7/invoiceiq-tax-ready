import { describe, expect, it } from "vitest";
import { commandsFor, filterCommands } from "@/lib/commands";
import { navFor } from "@/lib/nav";

describe("jump anywhere", () => {
  const biz = commandsFor(navFor("business", "owner"), { business: true, canEdit: true });
  it("lists actions and every page", () => {
    expect(biz.some((c) => c.to === "/invoice")).toBe(true);
    expect(biz.some((c) => c.label === "Sales" && c.search?.["tab"] === "sales")).toBe(true);
    expect(commandsFor(navFor("personal", "owner"), { business: false, canEdit: true }).some((c) => c.to === "/invoice")).toBe(false);
  });
  it("filters by any words, best match first", () => {
    expect(filterCommands(biz, "whatsapp").map((c) => c.id)).toContain("a-whatsapp");
    expect(filterCommands(biz, "tax")[0]!.label).toBe("Tax pack");
    expect(filterCommands(biz, "zzzz")).toEqual([]);
    expect(filterCommands(biz, "")).toHaveLength(biz.length);
  });
  it("gives a tax filer only their pages and help", () => {
    const f = commandsFor(navFor("business", "tax_filer"), { business: true, canEdit: false });
    expect(f.map((c) => c.label)).toEqual(["Client file", "Tax pack", "Settings", "Help"]);
  });
});
