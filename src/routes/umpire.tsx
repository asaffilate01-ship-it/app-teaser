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
  loadMyUmpireWork,
  requireSameUmpireAccount,
  umpireSelf,
  type MyUmpireData,
} from "@/lib/umpires-cloud";
import { possiblePersonalClashes } from "@/lib/official-workspace";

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
          <Work
            key={session.user.id}
            accountId={session.user.id}
            email={session.user.email ?? ""}
          />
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

function Work({ accountId, email }: { accountId: string; email: string }) {
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  return <WorkRead key={revision} accountId={accountId} email={email} refresh={refresh} />;
}

function WorkRead({
  accountId,
  email,
  refresh,
}: {
  accountId: string;
  email: string;
  refresh: () => void;
}) {
  const [result, setResult] = useState<{ data: MyUmpireData; checkedAt: number } | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const locked = useRef(false);

  useEffect(() => {
    let current = true;
    active.current = true;
    void loadMyUmpireWork(accountId)
      .then((data) => {
        if (current) setResult({ data, checkedAt: Date.now() });
      })
      .catch(() => {
        if (current) setError(true);
      });
    return () => {
      current = false;
      active.current = false;
    };
  }, [accountId]);

  const act = useCallback<Act>(
    async (action, done) => {
      if (!result || !active.current || locked.current) return false;
      locked.current = true;
      setBusy(true);
      try {
        await requireSameUmpireAccount(accountId);
        if (!active.current) return false;
        await action();
        await requireSameUmpireAccount(accountId);
        if (!active.current) return false;
        if (done) toast.success("Request returned. Check the refreshed record.");
        return true;
      } catch {
        if (active.current)
          toast.error(
            "Request could not be confirmed. Check the refreshed records before retrying.",
          );
        return false;
      } finally {
        if (active.current) refresh();
      }
    },
    [accountId, refresh, result],
  );

  if (error)
    return (
      <div className="office-card" role="alert">
        <p className="office-meta">Your umpiring records could not be verified.</p>
        <button type="button" className="action-secondary mt-3" onClick={refresh}>
          Try again
        </button>
      </div>
    );
  if (!result)
    return (
      <p className="office-meta flex items-center gap-2" role="status">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading your umpiring…
      </p>
    );

  const { data, checkedAt } = result;
  if (data.panels.length === 0)
    return (
      <section className="workspace-empty">
        <h1>You're not on an umpire panel yet</h1>
        <p>
          Ask your club or league's appointments officer to add you with{" "}
          <strong>{email || "your email"}</strong>. Your matches appear here as soon as they do.
        </p>
        <button type="button" className="action-secondary" onClick={refresh}>
          Check again
        </button>
      </section>
    );

  const clashes = possiblePersonalClashes(data.appointments, checkedAt);
  return (
    <div className="space-y-5" aria-busy={busy}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="office-meta" role="status">
          {busy
            ? "Updating your records…"
            : `Last checked: ${new Date(checkedAt).toLocaleString()}`}
        </p>
        <button
          type="button"
          className="action-secondary min-h-11"
          onClick={refresh}
          disabled={busy}
        >
          Refresh appointments
        </button>
      </div>
      {clashes.length > 0 && (
        <section className="office-card space-y-2" aria-label="Possible appointment clashes">
          <h2 className="font-bold">Review possible appointment clashes</h2>
          <p className="office-meta">
            {clashes.length} accepted or offered appointments start less than eight hours apart
            across your panels. This is a scheduling warning, not a confirmed overlap.
          </p>
          <ul className="space-y-1 text-sm">
            {clashes.slice(0, 10).map((row) => (
              <li key={row.id} className="break-words">
                {row.title} · {new Date(row.starts_at).toLocaleString()} ·{" "}
                {data.panels.find((panel) => panel.umpire.id === row.umpire_id)?.organisation.name}
              </li>
            ))}
          </ul>
          {clashes.length > 10 && (
            <p className="office-meta">More flagged records are in your appointments below.</p>
          )}
        </section>
      )}
      <fieldset disabled={busy} className="min-w-0 space-y-5 border-0 p-0">
        <UmpireSelfWorkspace
          data={data}
          act={act}
          now={checkedAt}
          operations={operations}
          reports={<MyMatchRecords appointments={data.appointments} act={act} />}
        />
      </fieldset>
    </div>
  );
}

const operations: UmpireSelfOperations = {
  ...umpireSelf,
  async setDays(userId, days, status) {
    for (const day of days) await umpireSelf.setDay(userId, day, status);
  },
};
