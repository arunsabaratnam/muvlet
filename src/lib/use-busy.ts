import { useRef, useState } from 'react';

/**
 * Runs one action at a time: a second tap while the first is still saving does nothing.
 * `busy` is for greying out the button meanwhile.
 */
export function useBusy() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await action();
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  return { busy, run };
}
