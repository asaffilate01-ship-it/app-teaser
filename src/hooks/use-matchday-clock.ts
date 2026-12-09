import { useSyncExternalStore } from "react";
import { createMatchdayClock } from "@/lib/matchday-clock";

const clock = createMatchdayClock({
  read: () => Date.now(),
  start: (update) => {
    const timer = window.setInterval(update, 30_000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  },
});

/** Null until the browser clock is available. Never treat server time as local deadline evidence. */
export function useMatchdayClock(): number | null {
  return useSyncExternalStore(clock.subscribe, clock.getSnapshot, () => null);
}
