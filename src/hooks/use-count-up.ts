import { useEffect, useRef, useState } from "react";

/** Counts from the last shown value up (or down) to `target` with an ease-out, so numbers feel alive.
 * Jumps straight to the value when the user prefers reduced motion or on the server. */
export function useCountUp(target: number, ms = 800): number {
  const [shown, setShown] = useState(() => (typeof window === "undefined" ? target : 0));
  const from = useRef(0);
  useEffect(() => {
    if (typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setShown(target); from.current = target; return;
    }
    const start = performance.now();
    const begin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - t, 3);
      const v = Math.round(begin + (target - begin) * eased);
      setShown(v);
      from.current = v;
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, ms]);
  return shown;
}
