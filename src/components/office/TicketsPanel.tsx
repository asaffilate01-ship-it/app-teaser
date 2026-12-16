import { useEffect, useRef, useState, type FormEvent } from "react";
import { createRefreshCoordinator } from "@/lib/refresh-coordinator";
import { useMatchdayClock } from "@/hooks/use-matchday-clock";
import { toast } from "sonner";
import { CheckCircle2, ScanLine, Ticket, XCircle } from "lucide-react";
import { formatMoney, toMinor, transferMethods } from "@/lib/club-office";
import {
  formatTicketCode,
  isTicketGate,
  isTicketManager,
  listingTotals,
  normaliseTicketCode,
  ticketDeskSearch,
  validTicketListingCapacity,
} from "@/lib/tickets";
import {
  loadTicketDesk,
  ticketDesk,
  type CheckInResult,
  type TicketListing,
  type TicketOrder,
} from "@/lib/tickets-cloud";
import { Empty, OfficeCard, OfficeField, Pill, type OfficeProps } from "./ui";
import { currencies, fromLocal, when } from "@/lib/office-format";

const methodName = (method: string | null) =>
  transferMethods.find(([value]) => value === method)?.[1] ?? method ?? "";

/** Match tickets: set up sales, check transfer payments, and check fans in at the gate. */
export function TicketsPanel(props: OfficeProps) {
  if (!isTicketGate(props.role)) return <Empty>Only club staff can see ticket sales.</Empty>;
  return <ScopedTicketsPanel key={`${props.organisationId}:${props.role}`} {...props} />;
}

function ScopedTicketsPanel(props: OfficeProps) {
  const { organisationId, role } = props;
  const manager = isTicketManager(role);
  const [desk, setDesk] = useState<{ listings: TicketListing[]; orders: TicketOrder[] } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadedAt, setLoadedAt] = useState<string | null>(null);
  const [paymentSearch, setPaymentSearch] = useState("");
  const [listingSearch, setListingSearch] = useState("");
  const [paymentLimit, setPaymentLimit] = useState(20);
  const [listingLimit, setListingLimit] = useState(12);
  const scopeRef = useRef<{
    coordinator: ReturnType<typeof createRefreshCoordinator>;
    ready: boolean;
    saving: boolean;
  } | null>(null);

  useEffect(() => {
    const coordinator = createRefreshCoordinator(async () => {
      scope.ready = false;
      setRefreshing(true);
      try {
        const next = await loadTicketDesk(organisationId);
        if (!coordinator.isActive()) return;
        setDesk(next);
        setLoadedAt(new Date().toLocaleTimeString());
        setError(null);
        scope.ready = true;
      } catch {
        if (!coordinator.isActive()) return;
        setDesk(null);
        setLoadedAt(null);
        setError("Ticket records could not be verified. Refresh before confirming payments.");
      } finally {
        if (coordinator.isActive()) setRefreshing(false);
      }
    });
    const scope = { coordinator, ready: false, saving: false };
    scopeRef.current = scope;
    const refresh = () => {
      scope.ready = false;
      void coordinator.request();
    };
    refresh();
    window.addEventListener("online", refresh);
    return () => {
      coordinator.dispose();
      scopeRef.current = null;
      window.removeEventListener("online", refresh);
    };
  }, [organisationId]);

  const reload = async () => {
    const scope = scopeRef.current;
    if (!scope) return;
    scope.ready = false;
    await scope.coordinator.request();
  };

  const run = async (action: () => Promise<void>, done: string) => {
    const scope = scopeRef.current;
    if (!manager || !scope?.coordinator.isActive() || !scope.ready || scope.saving) {
      toast.error("Refresh the ticket office before making another change.");
      return false;
    }
    scope.saving = true;
    setSaving(true);
    try {
      await action();
      if (!scope.coordinator.isActive()) return false;
      toast.success(done);
      return true;
    } catch {
      if (scope.coordinator.isActive())
        toast.error("The change could not be confirmed. Review the refreshed register.");
      return false;
    } finally {
      if (scope.coordinator.isActive()) {
        scope.ready = false;
        await scope.coordinator.request();
        scope.saving = false;
        if (scope.coordinator.isActive()) setSaving(false);
      }
    }
  };

  const pending = desk?.orders.filter((order) => order.status === "pending") ?? [];
  const listings = desk?.listings ?? [];
  const listingTitles = new Map(listings.map((listing) => [listing.id, listing.title]));
  const payments = ticketDeskSearch(pending, paymentSearch, (order) => [
    order.reference,
    order.buyer_name,
    listingTitles.get(order.listing_id),
  ]);
  const visibleListings = ticketDeskSearch(listings, listingSearch, (listing) => [
    listing.title,
    listing.venue,
  ]);

  return (
    <div className="space-y-4">
      <GateCheck organisationId={organisationId} onDone={() => void reload()} />
      <OfficeCard
        title="Ticket office status"
        description="Counts reflect the last loaded records."
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="office-meta">
            {refreshing
              ? "Checking register…"
              : loadedAt
                ? "Last loaded " + loadedAt
                : "Not checked"}
          </p>
          <button
            type="button"
            disabled={refreshing || saving}
            className="action-secondary min-h-11"
            onClick={() => void reload()}
          >
            Refresh ticket office
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-2 text-sm text-amber-200">
            {error}
          </p>
        )}
      </OfficeCard>
      {desk && (
        <fieldset disabled={saving || refreshing} className="min-w-0 space-y-4 border-0 p-0">
          {manager && pending.length > 0 && (
            <OfficeCard
              title={`Ticket payments to check (${pending.length})`}
              description="Find each reference in your bank or wallet app. Confirm it to send the fan their ticket code."
            >
              <label className="mb-3 grid gap-1 text-xs">
                Find payment by reference, buyer or event
                <input
                  type="search"
                  value={paymentSearch}
                  onChange={(event) => {
                    setPaymentSearch(event.target.value);
                    setPaymentLimit(20);
                  }}
                  className="scorer-input min-h-11 w-full"
                  placeholder="Search pending payments"
                />
              </label>
              <div className="space-y-2">
                {payments.length === 0 && <Empty>No matching pending payments.</Empty>}
                {payments.slice(0, paymentLimit).map((order) => {
                  const listing = desk.listings.find((row) => row.id === order.listing_id);
                  return (
                    <div key={order.id} className="office-row">
                      <span className="min-w-0">
                        <span className="font-bold">
                          {formatMoney(Number(order.amount_minor), order.currency)} ·{" "}
                          {methodName(order.method)} · ref {order.reference}
                        </span>
                        <span className="office-meta block">
                          {order.quantity} × {listing?.title ?? "Tickets"} · {order.buyer_name}
                          {order.buyer_phone ? ` · ${order.buyer_phone}` : ""} ·{" "}
                          {when(order.created_at)}
                        </span>
                      </span>
                      <span className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          className="app-chip-button"
                          onClick={() =>
                            void run(
                              () => ticketDesk.decide(order.id, true),
                              "Confirmed — the fan can see their code",
                            )
                          }
                        >
                          <CheckCircle2 className="size-3.5" /> Confirm
                        </button>
                        <button
                          type="button"
                          className="app-chip-button"
                          onClick={() => {
                            const note = window.prompt(
                              "Why? The fan sees this (e.g. reference not found)",
                            );
                            if (note === null) return;
                            void run(
                              () => ticketDesk.decide(order.id, false, note),
                              "Marked not found — the seats are free again",
                            );
                          }}
                        >
                          <XCircle className="size-3.5" /> Not found
                        </button>
                      </span>
                    </div>
                  );
                })}
              </div>
              {payments.length > paymentLimit && (
                <button
                  type="button"
                  className="action-secondary mt-3 min-h-11 w-full"
                  onClick={() => setPaymentLimit((limit) => limit + 20)}
                >
                  Show more payments ({payments.length - paymentLimit} remaining)
                </button>
              )}
            </OfficeCard>
          )}
          {manager && (
            <NewListing
              {...props}
              payments={props.data.paymentAccounts.filter((a) => a.active).length}
              run={run}
            />
          )}
          <OfficeCard
            title="Ticket sales"
            description="Fans buy on your published club website's Tickets page with a free CricLume account."
          >
            <label className="mb-3 grid gap-1 text-xs">
              Find a ticket listing
              <input
                type="search"
                value={listingSearch}
                className="scorer-input min-h-11 w-full"
                placeholder="Event or venue"
                onChange={(event) => {
                  setListingSearch(event.target.value);
                  setListingLimit(12);
                }}
              />
            </label>
            {visibleListings.length === 0 ? (
              <Empty>
                {listings.length ? "No matching ticket listings." : "No ticket sales yet."}
              </Empty>
            ) : (
              <div className="space-y-3">
                {visibleListings.slice(0, listingLimit).map((listing) => (
                  <ListingRow
                    key={listing.id}
                    listing={listing}
                    orders={desk.orders.filter((order) => order.listing_id === listing.id)}
                    manager={manager}
                    run={run}
                  />
                ))}
              </div>
            )}
            {visibleListings.length > listingLimit && (
              <button
                type="button"
                className="action-secondary mt-3 min-h-11 w-full"
                onClick={() => setListingLimit((limit) => limit + 12)}
              >
                Show more listings ({visibleListings.length - listingLimit} remaining)
              </button>
            )}
          </OfficeCard>
        </fieldset>
      )}
    </div>
  );
}

function GateCheck({ organisationId, onDone }: { organisationId: string; onDone: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CheckInResult | null>(null);
  const lock = useRef(false);
  const mounted = useRef(false);
  const [error, setError] = useState("");
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const clean = normaliseTicketCode(code);
    if (lock.current || clean.length !== 10) return;
    lock.current = true;
    setBusy(true);
    setResult(null);
    setError("");
    try {
      const checked = await ticketDesk.checkIn(organisationId, clean);
      if (!mounted.current) return;
      setResult(checked);
      setCode("");
      onDone();
    } catch {
      if (mounted.current)
        setError("Admission not confirmed. Retry this same code before admitting anyone.");
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const tone =
    result?.result === "admitted" ? "good" : result?.result === "already" ? "warn" : "bad";
  return (
    <OfficeCard
      title="Gate check-in"
      description="Type the code on the fan's phone. Each ticket code lets its tickets in once."
    >
      <form className="flex flex-wrap gap-2" onSubmit={(event) => void submit(event)}>
        <input
          aria-label="Ticket code"
          className="scorer-input h-11 min-w-0 flex-1 font-mono uppercase tracking-widest"
          value={code}
          disabled={busy}
          maxLength={30}
          onChange={(event) => {
            setCode(event.target.value);
            setResult(null);
            setError("");
          }}
          placeholder="ABCDE-12345"
          autoCapitalize="characters"
          autoComplete="off"
        />
        <button
          className="action-primary min-h-11"
          disabled={busy || normaliseTicketCode(code).length !== 10}
        >
          <ScanLine className="size-4" /> Check in
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-3 text-sm text-amber-200">
          {error}
        </p>
      )}
      {result && (
        <div className={`ticket-gate-result ticket-gate-${tone}`} role="status">
          {result.result === "unknown" && <strong>Code not found — check it and try again.</strong>}
          {result.result === "admitted" && (
            <strong>
              Let in {result.quantity} · {result.name} · {result.title}
            </strong>
          )}
          {result.result === "already" && (
            <strong>
              Already used {result.at ? when(result.at) : ""} · {result.name} ({result.quantity})
            </strong>
          )}
          {result.result === "not_valid" && (
            <strong>
              Not valid — payment{" "}
              {result.status === "pending" ? "still being checked" : result.status} · {result.name}
            </strong>
          )}
        </div>
      )}
    </OfficeCard>
  );
}

function ListingRow({
  listing,
  orders,
  manager,
  run,
}: {
  listing: TicketListing;
  orders: TicketOrder[];
  manager: boolean;
  run: (action: () => Promise<void>, done: string) => Promise<boolean>;
}) {
  const [showOrders, setShowOrders] = useState(false);
  const totals = listingTotals(listing.capacity, orders);
  const now = useMatchdayClock();
  const past = now === null || new Date(listing.starts_at).getTime() < now - 6 * 3600_000;
  const confirmed = orders.filter((order) => order.status === "confirmed");
  return (
    <div className="office-row flex-col !items-stretch">
      <div className="flex w-full flex-wrap items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="font-bold">{listing.title}</span>
          <span className="office-meta block">
            {when(listing.starts_at)}
            {listing.venue ? ` · ${listing.venue}` : ""} ·{" "}
            {Number(listing.price_minor) === 0
              ? "Free"
              : formatMoney(Number(listing.price_minor), listing.currency)}{" "}
            each
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-1.5">
          {now === null ? (
            <Pill>Checking schedule</Pill>
          ) : past ? (
            <Pill>Finished</Pill>
          ) : listing.on_sale ? (
            <Pill tone="good">On sale</Pill>
          ) : (
            <Pill tone="warn">Paused</Pill>
          )}
        </span>
      </div>
      <div className="ticket-desk-stats">
        <span>
          <strong>{totals.sold}</strong> sold
        </span>
        <span>
          <strong>{totals.waiting}</strong> being checked
        </span>
        <span>
          <strong>{totals.left}</strong> left of {listing.capacity}
        </span>
        <span>
          <strong>{totals.admitted}</strong> through the gate
        </span>
        {manager && (
          <span>
            <strong>{formatMoney(totals.takenMinor, listing.currency)}</strong> confirmed
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {manager && !past && (
          <button
            type="button"
            className="app-chip-button"
            onClick={() =>
              void run(
                () => ticketDesk.updateListing(listing.id, { on_sale: !listing.on_sale }),
                listing.on_sale ? "Sales paused" : "Back on sale",
              )
            }
          >
            {listing.on_sale ? "Pause sales" : "Put on sale"}
          </button>
        )}
        {manager && !past && (
          <button
            type="button"
            className="app-chip-button"
            onClick={() => {
              const value = window.prompt("Total seats", String(listing.capacity));
              if (
                value != null &&
                /^\d+$/.test(value) &&
                validTicketListingCapacity(Number(value), listing.max_per_order) &&
                Number(value) >= totals.sold + totals.waiting
              )
                void run(
                  () => ticketDesk.updateListing(listing.id, { capacity: Number(value) }),
                  "Seats updated",
                );
            }}
          >
            Change seats
          </button>
        )}
        {confirmed.length > 0 && (
          <button
            type="button"
            className="app-chip-button"
            aria-expanded={showOrders}
            onClick={() => setShowOrders(!showOrders)}
          >
            {showOrders ? "Hide ticket list" : `Ticket list (${confirmed.length})`}
          </button>
        )}
      </div>
      {showOrders && (
        <div className="space-y-1.5">
          {confirmed.map((order) => (
            <div key={order.id} className="ticket-desk-order">
              <span className="font-mono text-xs tracking-wider">
                {formatTicketCode(order.code)}
              </span>
              <span className="min-w-0 flex-1 truncate">
                {order.buyer_name} · {order.quantity}
                {order.reference ? ` · ref ${order.reference}` : ""}
              </span>
              {order.checked_in_at ? (
                <Pill tone="good">In</Pill>
              ) : manager ? (
                <button
                  type="button"
                  className="app-chip-button"
                  onClick={() => {
                    if (
                      window.confirm(
                        `Cancel ${order.buyer_name}'s ${order.quantity} ticket(s)? Refund them by hand.`,
                      )
                    )
                      void run(() => ticketDesk.cancel(order.id), "Ticket cancelled");
                  }}
                >
                  Cancel
                </button>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function NewListing({
  data,
  organisationId,
  payments,
  run,
}: OfficeProps & {
  payments: number;
  run: (action: () => Promise<void>, done: string) => Promise<boolean>;
}) {
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [venue, setVenue] = useState("");
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState(
    data.schedules[0]?.currency ?? data.items.find((item) => item.currency)?.currency ?? "GBP",
  );
  const [capacity, setCapacity] = useState(200);
  const [maxPerOrder, setMaxPerOrder] = useState(6);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const iso = fromLocal(startsAt);
    const minor = price.trim() ? toMinor(price, currency) : 0;
    if (!iso || minor === null) {
      toast.error("Check the date and price.");
      return;
    }
    if (!validTicketListingCapacity(capacity, maxPerOrder)) {
      toast.error("Check capacity and tickets per fan.");
      return;
    }
    if (minor > 0 && payments === 0) {
      toast.error("Add an active payment account before offering paid tickets.");
      return;
    }
    setBusy(true);
    try {
      const ok = await run(
        () =>
          ticketDesk.addListing({
            organisation_id: organisationId,
            title: title.trim(),
            starts_at: iso,
            venue: venue.trim() || null,
            price_minor: minor,
            currency,
            capacity,
            max_per_order: maxPerOrder,
            details: details.trim() || null,
          }),
        "Ticket listing saved",
      );
      if (ok) {
        setTitle("");
        setDetails("");
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <OfficeCard
      title="Sell tickets for a match"
      description="Fans pay by bank or wallet transfer and add the reference; you confirm it here. Free tickets are confirmed straight away."
    >
      {payments === 0 && (
        <p className="office-meta mb-3">
          <Pill tone="warn">Add payment details first</Pill> Fans need your Raast, wallet or bank
          details — add them under Fees → Club payment details.
        </p>
      )}
      <form
        onSubmit={(event) => void submit(event)}
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <OfficeField label="Match or event" className="sm:col-span-2">
          <input
            required
            minLength={3}
            maxLength={120}
            className="scorer-input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="1st XI v Lahore Gymkhana — final"
          />
        </OfficeField>
        <OfficeField label="Starts">
          <input
            required
            type="datetime-local"
            className="scorer-input"
            value={startsAt}
            onChange={(event) => setStartsAt(event.target.value)}
          />
        </OfficeField>
        <OfficeField label="Venue (optional)">
          <input
            maxLength={160}
            className="scorer-input"
            value={venue}
            onChange={(event) => setVenue(event.target.value)}
          />
        </OfficeField>
        <OfficeField label="Price per ticket (blank = free)">
          <input
            inputMode="decimal"
            className="scorer-input"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
          />
        </OfficeField>
        <OfficeField label="Currency">
          <select
            className="scorer-input"
            value={currency}
            onChange={(event) => setCurrency(event.target.value)}
          >
            {currencies.map((code) => (
              <option key={code}>{code}</option>
            ))}
          </select>
        </OfficeField>
        <OfficeField label="Seats">
          <input
            type="number"
            min={1}
            max={100000}
            className="scorer-input"
            value={capacity}
            onChange={(event) => setCapacity(Math.max(1, Number(event.target.value) || 1))}
          />
        </OfficeField>
        <OfficeField label="Most per fan">
          <input
            type="number"
            min={1}
            max={20}
            className="scorer-input"
            value={maxPerOrder}
            onChange={(event) =>
              setMaxPerOrder(Math.min(20, Math.max(1, Number(event.target.value) || 1)))
            }
          />
        </OfficeField>
        <OfficeField label="Details (optional)" className="sm:col-span-2 lg:col-span-3">
          <input
            maxLength={500}
            className="scorer-input"
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            placeholder="Gates open 1pm. Under-12s free with an adult."
          />
        </OfficeField>
        <div className="flex items-end">
          <button className="action-primary w-full" disabled={busy}>
            <Ticket className="size-4" /> Put on sale
          </button>
        </div>
      </form>
    </OfficeCard>
  );
}
