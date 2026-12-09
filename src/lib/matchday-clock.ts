/** Shared external clock: no wall-clock reads during render and no server-side timer. */
export function createMatchdayClock(options: {
  read: () => number;
  start: (update: () => void) => () => void;
}) {
  let value: number | null = null;
  const listeners = new Set<() => void>();
  let stop: (() => void) | null = null;
  const update = () => {
    const next = options.read();
    if (!Number.isFinite(next) || next === value) return;
    value = next;
    listeners.forEach((notify) => notify());
  };
  return {
    getSnapshot: () => value,
    subscribe: (notify: () => void) => {
      listeners.add(notify);
      if (listeners.size === 1) {
        stop = options.start(update);
        update();
      }
      return () => {
        listeners.delete(notify);
        if (listeners.size === 0) {
          stop?.();
          stop = null;
          value = null;
        }
      };
    },
  };
}
