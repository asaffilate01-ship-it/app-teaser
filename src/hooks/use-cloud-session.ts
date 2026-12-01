import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  currentCloudSession,
  getCloudClient,
  isCloudConfigured,
  requestSignInLink,
  signOutCloud,
} from "@/lib/cloud";
import { createCloudSessionObserver } from "@/lib/cloud-session-observer";

export function useCloudSession() {
  const configured = isCloudConfigured();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(configured);
  const [error, setError] = useState<string | null>(null);
  const observerRef = useRef<ReturnType<typeof createCloudSessionObserver<Session>> | null>(null);

  useEffect(() => {
    setSession(null);
    setError(null);
    setLoading(configured);
    if (!configured) return;
    const observer = createCloudSessionObserver<Session>({
      session: setSession,
      error: setError,
      loading: setLoading,
    });
    observerRef.current = observer;
    let unsubscribe: (() => void) | undefined;
    try {
      // Capture the initial revision before subscribing. Any subsequent event wins.
      void observer.initialize(currentCloudSession);
      const { data } = getCloudClient().auth.onAuthStateChange((_event, next) => {
        observer.authEvent(next);
      });
      unsubscribe = () => data.subscription.unsubscribe();
    } catch {
      observer.dispose();
      if (observerRef.current === observer) observerRef.current = null;
      setSession(null);
      setError("Could not monitor the cloud session. Refresh to try again.");
      setLoading(false);
    }
    return () => {
      observer.dispose();
      if (observerRef.current === observer) observerRef.current = null;
      unsubscribe?.();
    };
  }, [configured]);

  const requestLink = useCallback(async (email: string, redirectTo?: string) => {
    const observer = observerRef.current;
    if (!observer) throw new Error("Cloud session unavailable. Refresh to try again.");
    await observer.requestLink(() =>
      requestSignInLink(email, redirectTo ?? `${window.location.origin}/platform`),
    );
  }, []);

  const signOut = useCallback(async () => {
    const observer = observerRef.current;
    if (!observer) return;
    await observer.signOut(signOutCloud);
  }, []);

  return { configured, session, loading, error, requestLink, signOut };
}
