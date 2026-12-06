import { createFileRoute, Link } from "@tanstack/react-router";
import { RemindersBell } from "@/components/reminders/RemindersBell";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Gavel, LoaderCircle } from "lucide-react";
import { AppHeader } from "@/components/app-shell/AppHeader";
import { GoogleButton } from "@/components/app-shell/GoogleButton";
import { useCloudSession } from "@/hooks/use-cloud-session";
import { MyMatchRecords } from "@/components/umpire/UmpireReports";
import {
  UmpireSelfWorkspace,
  type UmpireSelfOperations,
} from "@/components/umpire/UmpireSelfWorkspace";
import {
  friendlyUmpire,
  loadMyUmpireWork,
  umpireSelf,
  type MyUmpireData,
} from "@/lib/umpires-cloud";

export const Route = createFileRoute("/umpire")({
  head: () => ({
    meta: [
      { title: "Umpire dashboard — CricLume" },
      {
        name: "description",
        content:
          "Your umpiring appointments, availability, travel details and payments across every club and league panel.",
      },
      { property: "og:title", content: "Umpire dashboard — CricLume" },
      {
        property: "og:description",
        content:
          "Accept matches, set availability, see travel details and track umpiring payments.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: UmpireDashboard,
});

type Act = (action: () => Promise<void>, done?: string) => Promise<boolean>;

function UmpireDashboard() {
  const { configured, session, loading, requestLink, signOut } = useCloudSession();
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader
        area="Umpire"
        right={
          session ? (
            <span className="flex items-center gap-2">
              <Link to="/platform" className="app-chip-button hidden sm:inline-flex">
                My club
              </Link>
              <RemindersBell />
              <button type="button" className="app-chip-button" onClick={() => void signOut()}>
                Sign out
              </button>
            </span>
          ) : (
            <Link to="/" className="app-chip-button">
              Back to site
            </Link>
          )
        }
      />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-5xl space-y-5 px-4 py-6 pb-24 md:px-8 md:py-10"
      >
        {!configured || loading ? (
          <p className="office-meta flex items-center gap-2">
            <LoaderCircle className="size-4 animate-spin" /> Loading…
          </p>
        ) : !session ? (
          <SignIn requestLink={requestLink} />
        ) : (
          <Work key={session.user.id} email={session.user.email ?? ""} />
        )}
      </main>
    </div>
  );
}

function SignIn({
  requestLink,
}: {
  requestLink: (email: string, redirectTo?: string) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await requestLink(email.trim(), `${window.location.origin}/umpire`);
      setSent(true);
    } catch {
      toast.error("We couldn't send the link. Check the email and try again.");
    } finally {
      setBusy(false);
    }
  };
  const google = async () => {
    const { lovable } = await import("@/integrations/lovable");
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: `${window.location.origin}/umpire`,
    });
    if (result.error) toast.error("Google sign-in didn't finish. Please try again.");
  };
  return (
    <section className="office-card mx-auto max-w-md space-y-4">
      <span className="icon-tile flex size-11 items-center justify-center">
        <Gavel className="size-5 text-gold" />
      </span>
      <h1 className="font-display text-2xl font-bold">Umpire dashboard</h1>
      <p className="office-meta">
        Sign in with the email your club or league added you with to see your matches, travel
        details and payments.
      </p>
      <GoogleButton onClick={() => void google()} />
      <form onSubmit={(event) => void submit(event)} className="space-y-3">
        <label className="block">
          <span className="office-label">Email</span>
          <input
            type="email"
            required
            className="scorer-input"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <button type="submit" className="action-primary w-full" disabled={busy}>
          {sent ? "Link sent — check your inbox" : "Email me a sign-in link"}
        </button>
      </form>
    </section>
  );
}

function Work({ email }: { email: string }) {
  const [data, setData] = useState<MyUmpireData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  const reload = useCallback(async () => {
    const id = ++request.current;
    try {
      const next = await loadMyUmpireWork();
      if (id === request.current) {
        setData(next);
        setError(null);
      }
    } catch (reason) {
      if (id === request.current)
        setError(
          reason instanceof Error
            ? friendlyUmpire(reason.message)
            : "Your umpiring could not load.",
        );
    }
  }, []);
  useEffect(() => {
    void reload();
    return () => {
      request.current += 1;
    };
  }, [reload]);
  const act = useCallback<Act>(
    async (action, done) => {
      try {
        await action();
        if (done) toast.success(done);
        await reload();
        return true;
      } catch (reason) {
        toast.error(reason instanceof Error ? friendlyUmpire(reason.message) : "That didn't work.");
        await reload();
        return false;
      }
    },
    [reload],
  );

  if (error && !data)
    return (
      <div className="office-card">
        <p className="office-meta">{error}</p>
        <button type="button" className="action-secondary mt-3" onClick={() => void reload()}>
          Try again
        </button>
      </div>
    );
  if (!data)
    return (
      <p className="office-meta flex items-center gap-2">
        <LoaderCircle className="size-4 animate-spin" /> Loading your umpiring…
      </p>
    );
  if (data.panels.length === 0)
    return (
      <section className="workspace-empty">
        <h1>You're not on an umpire panel yet</h1>
        <p>
          Ask your club or league's appointments officer to add you with{" "}
          <strong>{email || "your email"}</strong>. Your matches appear here as soon as they do.
        </p>
        <button type="button" className="action-secondary" onClick={() => void reload()}>
          Check again
        </button>
      </section>
    );
  return (
    <UmpireSelfWorkspace
      data={data}
      act={act}
      now={Date.now()}
      operations={operations}
      reports={<MyMatchRecords appointments={data.appointments} act={act} />}
    />
  );
}

const operations: UmpireSelfOperations = {
  ...umpireSelf,
  async setDays(userId, days, status) {
    for (const day of days) await umpireSelf.setDay(userId, day, status);
  },
};
