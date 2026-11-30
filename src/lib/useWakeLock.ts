import { useEffect, useState } from "react";

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: "release", listener: () => void) => void;
}

export function useWakeLock(active: boolean) {
  const supported = typeof navigator !== "undefined" && "wakeLock" in navigator;
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    if (!supported || !active) {
      setLocked(false);
      return;
    }

    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;

    const requestLock = async () => {
      try {
        const nav = navigator as unknown as {
          wakeLock: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
        };
        sentinel = await nav.wakeLock.request("screen");
        if (cancelled) {
          await sentinel.release();
          return;
        }
        setLocked(true);
        sentinel.addEventListener("release", () => {
          if (!cancelled) setLocked(false);
        });
      } catch {
        if (!cancelled) setLocked(false);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible" && active) {
        void requestLock();
      }
    };

    void requestLock();
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      if (sentinel && !sentinel.released) {
        void sentinel.release();
      }
      setLocked(false);
    };
  }, [active, supported]);

  return { supported, locked };
}
