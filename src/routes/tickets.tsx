import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LoaderCircle, Ticket } from "lucide-react";
import { useCloudSession } from "@/hooks/use-cloud-session";
import { loadMyTickets, type MyTicket } from "@/lib/tickets-cloud";
import { splitTicketWallet } from "@/lib/ticket-wallet";
import { MyTicketCard } from "@/components/tickets/MyTicketCard";
import { TicketSignIn } from "@/components/tickets/TicketSignIn";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

export const Route = createFileRoute("/tickets")({
  head: () => ({
    meta: [
      { title: "My match tickets — CricLume" },
      {
        name: "description",
        content:
          "Your CricLume match tickets: payment status and the ticket code to show at the gate.",
      },
      { property: "og:title", content: "My match tickets — CricLume" },
      {
        property: "og:description",
        content:
          "Your CricLume match tickets: payment status and the ticket code to show at the gate.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MyTicketsPage,
});

function MyTicketsPage() {
  const { session, loading, requestLink, signOut } = useCloudSession();
  return (
    <div className="club-site" data-accent="crimson">
      <header className="club-header">
        <div className="club-shell club-header-row">
          <Link to="/" className="club-brand">
            <Ticket aria-hidden="true" />
            <span className="club-brand-name">My tickets</span>
          </Link>
          <div className="club-header-tools">
            {session && (
              <button
                type="button"
                className="club-button club-button-ghost club-button-sm"
                onClick={() => void signOut()}
              >
                Sign out
              </button>
            )}
            <ThemeToggle pageDefault="light" />
          </div>
        </div>
      </header>
      <main className="club-shell club-page" id="site-main">
        <div className="club-page-head">
          <div>
            <h1>My tickets</h1>
            <p className="mt-1 text-sm opacity-80">
              Show the ticket code at the gate. Tickets you buy on any club's website appear here.
            </p>
          </div>
        </div>
        {loading ? (
          <p className="flex items-center gap-2 text-sm">
            <LoaderCircle className="size-4 animate-spin" /> Loading…
          </p>
        ) : !session ? (
          <TicketSignIn requestLink={requestLink} />
        ) : (
          <TicketWallet key={session.user.id} accountId={session.user.id} />
        )}
      </main>
    </div>
  );
}

function TicketWallet({ accountId }: { accountId: string }) {
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((value) => value + 1);
  return <TicketWalletRead key={revision} accountId={accountId} refresh={refresh} />;
}

function TicketWalletRead({ accountId, refresh }: { accountId: string; refresh: () => void }) {
  const [result, setResult] = useState<{ tickets: MyTicket[]; checkedAt: number } | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    void loadMyTickets(accountId)
      .then((tickets) => {
        if (active) setResult({ tickets, checkedAt: Date.now() });
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [accountId]);

  if (error)
    return (
      <section className="club-card" role="alert">
        <p>Your tickets couldn't be verified. Check your connection and try again.</p>
        <button type="button" className="club-button mt-3" onClick={refresh}>
          Try again
        </button>
      </section>
    );

  if (!result)
    return (
      <p className="flex items-center gap-2 text-sm" role="status">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading your tickets…
      </p>
    );

  const { active, history } = splitTicketWallet(result.tickets, result.checkedAt);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs opacity-75">
          Last checked: {new Date(result.checkedAt).toLocaleTimeString()}
        </p>
        <button type="button" className="club-button club-button-sm min-h-11" onClick={refresh}>
          Refresh tickets
        </button>
      </div>
      {result.tickets.length === 0 ? (
        <section className="club-card text-center">
          <Ticket className="mx-auto size-8 opacity-60" aria-hidden="true" />
          <p className="mt-2 font-bold">No tickets yet</p>
          <p className="text-sm opacity-75">
            Open your club's website and tap Tickets to buy some.
          </p>
        </section>
      ) : (
        <>
          <section className="space-y-3" aria-label="Active tickets and requests">
            <h2 className="text-lg font-bold">Active tickets and requests</h2>
            {active.length === 0 && <p className="text-sm opacity-75">No active tickets.</p>}
            {active.map((ticket) => (
              <MyTicketCard key={ticket.id} ticket={ticket} showClub onChange={refresh} />
            ))}
          </section>
          {history.length > 0 && (
            <section className="space-y-3" aria-label="Ticket history">
              <h2 className="text-lg font-bold opacity-80">Ticket history</h2>
              {history.map((ticket) => (
                <MyTicketCard
                  key={ticket.id}
                  ticket={ticket}
                  showClub
                  allowEntry={false}
                  onChange={refresh}
                />
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}
