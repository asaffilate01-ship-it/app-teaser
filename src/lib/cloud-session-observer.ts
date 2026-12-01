/** Reject asynchronous results from an earlier authentication revision or disposed observer. */
export function createSessionRevision() {
  let active = true;
  let revision = 0;
  return {
    capture: () => revision,
    current: (token: number) => active && token === revision,
    advance: () => ++revision,
    active: () => active,
    dispose() {
      active = false;
      revision += 1;
    },
  };
}

export interface SessionObserver<T> {
  session: (value: T | null) => void;
  error: (message: string | null) => void;
  loading: (value: boolean) => void;
}

function messageOf(reason: unknown, fallback: string): string {
  return reason instanceof Error ? reason.message : fallback;
}

/** Each mounted observer owns its revision. An auth event supersedes the initial read. */
export function createCloudSessionObserver<T>(observer: SessionObserver<T>) {
  const revision = createSessionRevision();
  const publish = (session: T | null) => {
    observer.session(session);
    observer.error(null);
    observer.loading(false);
  };
  return {
    async initialize(read: () => Promise<T | null>) {
      const token = revision.capture();
      try {
        const session = await read();
        if (revision.current(token)) publish(session);
      } catch (reason) {
        if (revision.current(token)) {
          observer.session(null);
          observer.error(messageOf(reason, "Could not load session."));
          observer.loading(false);
        }
      }
    },
    authEvent(session: T | null) {
      if (!revision.active()) return;
      revision.advance();
      publish(session);
    },
    async signOut(write: () => Promise<void>) {
      const token = revision.advance();
      try {
        await write();
        // The auth event may already have arrived, or a new sign-in may have replaced it.
        if (revision.current(token)) publish(null);
      } catch (reason) {
        if (revision.current(token)) {
          observer.error(messageOf(reason, "Could not sign out. Please retry."));
          observer.loading(false);
        }
        throw reason;
      }
    },
    async requestLink(write: () => Promise<void>) {
      const token = revision.capture();
      if (revision.current(token)) observer.error(null);
      try {
        await write();
      } catch (reason) {
        if (revision.current(token))
          observer.error(messageOf(reason, "Could not send the sign-in link."));
        throw reason;
      }
    },
    dispose: revision.dispose,
  };
}
