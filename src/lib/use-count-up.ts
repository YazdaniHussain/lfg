import { useEffect, useRef, useState } from "react";

// Animates a number from its previous value to `target` (e.g. ₹700 -> ₹1,260),
// so prices "roll" instead of jumping. Ease-out: fast at first, gentle at the end.
export function useCountUp(target: number, durationMs = 350): number {
  const [shown, setShown] = useState(target);
  const fromRef = useRef(target);

  useEffect(() => {
    const from = fromRef.current;
    if (from === target) return;
    const startTime = Date.now();
    let frame = 0;

    const tick = () => {
      const t = Math.min(1, (Date.now() - startTime) / durationMs);
      const eased = 1 - (1 - t) ** 3;
      const value = Math.round(from + (target - from) * eased);
      setShown(value);
      fromRef.current = value; // if target changes mid-way, continue from here
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs]);

  return shown;
}
