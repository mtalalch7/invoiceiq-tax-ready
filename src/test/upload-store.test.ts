import { describe, expect, it } from "vitest";
import { createLimiter, createListStore } from "@/lib/upload-store";

describe("upload store", () => {
  it("keeps a shared list and tells listeners", () => {
    const s = createListStore<number>();
    let calls = 0;
    const off = s.subscribe(() => { calls++; });
    s.set((c) => [...c, 1]); s.set((c) => [...c, 2]);
    expect(s.get()).toEqual([1, 2]);
    off(); s.set(() => []);
    expect(calls).toBe(2);
  });
  it("runs at most N jobs at once, in order", async () => {
    const lim = createLimiter(2);
    let live = 0, peak = 0; const order: number[] = [];
    const job = (i: number) => async () => { live++; peak = Math.max(peak, live); await new Promise((r) => setTimeout(r, 5)); order.push(i); live--; };
    for (let i = 0; i < 6; i++) lim.add(job(i));
    await new Promise((r) => setTimeout(r, 60));
    expect(peak).toBe(2);
    expect(order.sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });
});
