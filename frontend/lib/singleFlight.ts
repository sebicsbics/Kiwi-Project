import { useRef } from 'react';

// State only disables a button after re-render; a ref blocks the double tap in between.
export function useSingleFlight() {
  const busy = useRef(false);
  return async (fn: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await fn();
    } finally {
      busy.current = false;
    }
  };
}
