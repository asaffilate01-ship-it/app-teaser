import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { getCloudClient } from "@/lib/cloud";
import { currentDeviceScope, shouldSignOut } from "@/lib/device-limit";
import {
  checkThisDevice,
  claimThisDevice,
  hasClaimed,
  setClaimed,
  verifyDeviceAccount,
} from "@/lib/device-limit-cloud";

const CHECK_EVERY_MS = 5 * 60 * 1000;

export function useDeviceLimit(session: Session | null) {
  const userId = session?.user.id ?? null;
  const [notice, setNotice] = useState<{
    userId: string;
    signedOut: boolean;
    pushed: number;
  } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let stopped = false;
    let busy = false;
    const current = () =>
      currentDeviceScope(
        () => !stopped,
        () => verifyDeviceAccount(userId),
      );
    const claim = async () => {
      if (!(await current())) return;
      const count = await claimThisDevice();
      if (!(await current())) return;
      setClaimed(userId, true);
      if (count > 0) setNotice({ userId, signedOut: false, pushed: count });
    };
    const run = async () => {
      if (busy || stopped || !navigator.onLine) return;
      busy = true;
      try {
        if (!(await current())) return;
        if (!hasClaimed(userId)) {
          await claim();
          return;
        }
        const status = await checkThisDevice();
        if (!(await current())) return;
        if (status === "unknown") {
          await claim();
          return;
        }
        if (shouldSignOut(status)) {
          const { data, error } = await getCloudClient().auth.getSession();
          if (stopped || error || data.session?.user.id !== userId) return;
          setClaimed(userId, false);
          setNotice({ userId, signedOut: true, pushed: 0 });
          await getCloudClient().auth.signOut({ scope: "local" });
        }
      } catch {
        // Failed or offline checks are not evidence of a revoked login.
      } finally {
        busy = false;
      }
    };
    void run();
    const onVisible = () => {
      if (document.visibilityState === "visible") void run();
    };
    const onOnline = () => void run();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    const timer = window.setInterval(() => void run(), CHECK_EVERY_MS);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      window.clearInterval(timer);
    };
  }, [userId]);

  const visible = notice && (!userId || notice.userId === userId) ? notice : null;
  return {
    signedOutHere: Boolean(visible?.signedOut),
    pushedOut: userId ? (visible?.pushed ?? 0) : 0,
    dismissPushedOut: () => setNotice(null),
    dismissSignedOut: () => setNotice(null),
  };
}
