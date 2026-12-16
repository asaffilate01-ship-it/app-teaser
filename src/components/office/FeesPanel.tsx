import { useEffect, useRef, useState, type FormEvent } from "react";
import { Banknote, Download } from "lucide-react";
import { feeReportCsv, filterFeeReport, type FeeReportFilter } from "@/lib/fee-report";
import { downloadCsv } from "@/lib/stats-export";
import { can } from "@/lib/platform";
import type { FeePaymentRequest } from "@/lib/fee-payment-receipt";
import {
  currencyDigits,
  feeScheduleTargets,
  feeTotals,
  formatMoney,
  isOverdue,
  localPaymentDay,
  maxPayment,
  toMinor,
  type ChargeLike,
} from "@/lib/club-office";
import { office, type FeeCharge, type FeeSchedule } from "@/lib/club-office-cloud";
import { findRegion, regionFromLocale } from "@/lib/pricing";
import { Empty, OfficeCard, OfficeField, Pill, type OfficeProps } from "./ui";
import { currencies, day, nameOfPlayer } from "@/lib/office-format";
import { ClaimsQueue, HowToPay, MyClaims, PaymentAccounts, PayForm } from "./FeePayments";

const methods = [
  ["cash", "Cash"],
  ["bank_transfer", "Bank transfer"],
  ["raast", "Raast"],
  ["jazzcash", "JazzCash"],
  ["easypaisa", "Easypaisa"],
  ["mpesa", "M-Pesa"],
  ["upi", "UPI"],
  ["bkash", "bKash"],
  ["card", "Card (in person)"],
  ["other", "Other"],
] as const;

const frequencies = [
  ["season", "Per season"],
  ["annual", "Per year"],
  ["quarterly", "Per quarter"],
  ["monthly", "Per month"],
  ["match", "Match fee"],
  ["one_off", "One-off"],
] as const;

function asCharge(charge: FeeCharge): ChargeLike {
  return {
    amountMinor: Number(charge.amount_minor),
    paidMinor: Number(charge.paid_minor),
    currency: charge.currency,
    status: charge.status as ChargeLike["status"],
    dueOn: charge.due_on,
  };
}

const today = localPaymentDay;

function statusPill(charge: FeeCharge) {
  if (charge.status === "paid") return <Pill tone="good">Paid</Pill>;
  if (charge.status === "waived") return <Pill>Waived</Pill>;
  if (isOverdue(asCharge(charge), today())) return <Pill tone="bad">Overdue</Pill>;
  return <Pill tone="warn">{charge.status === "part_paid" ? "Part paid" : "Due"}</Pill>;
}

export function FeesPanel(props: OfficeProps) {
  const { data, club, role } = props;
  const manager = can(role, "fees.manage");
  if (!manager) return <MemberFees {...props} />;
  return (
    <div className="space-y-4">
      <Totals charges={data.charges} />
      <ClaimsQueue {...props} />
      <NewSchedule {...props} />
      <Schedules {...props} />
      <Charges {...props} />
      <PaymentAccounts {...props} />
    </div>
  );
}

function MemberFees(props: OfficeProps) {
  const { data, club } = props;
  const [paying, setPaying] = useState<string | null>(null);
  {
    const mine = data.charges;
    return (
      <div className="space-y-4">
        {mine.some((charge) => maxPayment(asCharge(charge)) > 0) && <HowToPay {...props} />}
        <OfficeCard
          title="My fees"
          description="Only you, your family and the club's treasurer can see these."
        >
          {mine.length === 0 ? (
            <Empty>Nothing to pay right now.</Empty>
          ) : (
            <div className="space-y-2">
              {mine.map((charge) => (
                <div key={charge.id} className="office-row">
                  <span>
                    <span className="font-bold">{charge.description}</span>
                    <span className="office-meta block">
                      {nameOfPlayer(club, charge.player_id)}
                      {charge.due_on ? ` · due ${day(charge.due_on)}` : ""}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    {formatMoney(maxPayment(asCharge(charge)), charge.currency)} left{" "}
                    {statusPill(charge)}
                    {maxPayment(asCharge(charge)) > 0 && (
                      <button
                        type="button"
                        className="action-primary"
                        onClick={() => setPaying(paying === charge.id ? null : charge.id)}
                      >
                        I've paid
                      </button>
                    )}
                  </span>
                  {paying === charge.id && (
                    <PayForm {...props} charge={charge} onDone={() => setPaying(null)} />
                  )}
                </div>
              ))}
            </div>
          )}
        </OfficeCard>
        <MyClaims {...props} />
        <FeeList schedules={data.schedules} />
      </div>
    );
  }
}

function FeeList({ schedules }: { schedules: FeeSchedule[] }) {
  const active = schedules.filter((item) => item.active);
  if (!active.length) return null;
  return (
    <OfficeCard title="Club fees" description="What the club charges.">
      <div className="space-y-2">
        {active.map((item) => (
          <div key={item.id} className="office-row">
            <span className="font-bold">{item.name}</span>
            <span>
              {formatMoney(Number(item.amount_minor), item.currency)} ·{" "}
              {frequencies.find(([value]) => value === item.frequency)?.[1]}
            </span>
          </div>
        ))}
      </div>
    </OfficeCard>
  );
}

function Totals({ charges }: { charges: FeeCharge[] }) {
  const totals = feeTotals(charges.map(asCharge), today());
  if (!totals.length) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {totals.flatMap((row) => [
        <div key={`${row.currency}-paid`} className="office-stat">
          <span className="office-label">Recorded collections · {row.currency}</span>
          <strong>{formatMoney(row.paid, row.currency)}</strong>
        </div>,
        <div key={`${row.currency}-out`} className="office-stat">
          <span className="office-label">Still owed</span>
          <strong>{formatMoney(row.outstanding, row.currency)}</strong>
        </div>,
        <div key={`${row.currency}-late`} className="office-stat">
          <span className="office-label">Overdue</span>
          <strong>{formatMoney(row.overdue, row.currency)}</strong>
        </div>,
      ])}
    </div>
  );
}

function NewSchedule({ data, organisationId, club, act }: OfficeProps) {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(data.schedules[0]?.currency ?? "GBP");
  const [frequency, setFrequency] = useState<string>("season");
  const [dueOn, setDueOn] = useState("");
  const [teamId, setTeamId] = useState("");
  useEffect(() => {
    if (data.schedules.length) return;
    const guess = findRegion(regionFromLocale(navigator.language))?.currency;
    if (guess) setCurrency(guess);
  }, [data.schedules.length]);
  const minor = toMinor(amount, currency);
  const ownTeams = club.teams.filter((team) => !team.external);
  const validTeam = !teamId || ownTeams.some((team) => team.id === teamId);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!minor || !validTeam || !name.trim()) return;
    const ok = await act(
      () =>
        office.addSchedule({
          organisation_id: organisationId,
          name: name.trim(),
          amount_minor: minor,
          currency,
          frequency,
          due_on: dueOn || null,
          team_id: teamId || null,
        }),
      "Fee added",
    );
    if (ok) {
      setName("");
      setAmount("");
    }
  };
  return (
    <OfficeCard
      title="Add a fee"
      description="Subs, match fees, tour costs or kit levies. Then charge a team or the whole club in one tap."
    >
      <form
        onSubmit={(event) => void submit(event)}
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <OfficeField label="Name" className="lg:col-span-2">
          <input
            required
            maxLength={120}
            className="scorer-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Senior season subs"
          />
        </OfficeField>
        <OfficeField label="Amount">
          <input
            required
            inputMode="decimal"
            className="scorer-input"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="25,000"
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
        <OfficeField label="How often">
          <select
            className="scorer-input"
            value={frequency}
            onChange={(event) => setFrequency(event.target.value)}
          >
            {frequencies.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </OfficeField>
        <OfficeField label="Due by">
          <input
            type="date"
            className="scorer-input"
            value={dueOn}
            onChange={(event) => setDueOn(event.target.value)}
          />
        </OfficeField>
        <OfficeField label="Team">
          <select
            className="scorer-input"
            value={teamId}
            onChange={(event) => setTeamId(event.target.value)}
          >
            <option value="">Whole club</option>
            {ownTeams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </OfficeField>
        {!validTeam && (
          <p role="alert" className="text-sm text-amber-200 sm:col-span-2">
            The selected team is unavailable. Choose another team or explicitly select Whole club.
          </p>
        )}
        <div className="flex items-end">
          <button disabled={!minor || !validTeam || !name.trim()} className="action-primary w-full">
            <Banknote className="size-4" /> Add fee
          </button>
        </div>
      </form>
    </OfficeCard>
  );
}

function Schedules({ data, club, act }: OfficeProps) {
  const [charging, setCharging] = useState<string | null>(null);
  const chargeLock = useRef(false);
  if (!data.schedules.length) return null;
  return (
    <OfficeCard
      title="Fees"
      description="Review the fee and its recipients before charging. Existing charges may be skipped."
    >
      <div className="space-y-2">
        {data.schedules.map((schedule) => {
          const team = club.teams.find((item) => item.id === schedule.team_id && !item.external);
          const target =
            schedule.team_id === null ? "Whole club" : (team?.name ?? "Team unavailable");
          const playerIds = feeScheduleTargets(
            schedule,
            club.teams,
            club.players.map((player) => player.id),
          );
          const charged = data.charges.filter(
            (charge) => charge.schedule_id === schedule.id,
          ).length;
          const amount = formatMoney(Number(schedule.amount_minor), schedule.currency);
          const charge = async () => {
            if (!playerIds.length || chargeLock.current) return;
            if (
              !window.confirm(
                `Apply ${schedule.name} (${amount} each) to ${playerIds.length} eligible players in ${target}?`,
              )
            )
              return;
            chargeLock.current = true;
            setCharging(schedule.id);
            try {
              await act(
                () => office.chargePlayers(schedule, playerIds),
                "Fee charge request completed. Check the updated charges.",
              );
            } finally {
              chargeLock.current = false;
              setCharging(null);
            }
          };
          return (
            <div key={schedule.id} className="office-row">
              <span className="min-w-0">
                <span className="font-bold">{schedule.name}</span>
                <span className="office-meta block">
                  {amount} · {target} · {charged} charged
                </span>
                {!schedule.active && <Pill>Inactive</Pill>}
                {schedule.team_id !== null && !team && (
                  <p className="office-meta text-amber-200">
                    Assigned team unavailable. Charging blocked.
                  </p>
                )}
              </span>
              <button
                type="button"
                className="app-chip-button"
                disabled={!playerIds.length || charging !== null}
                onClick={() => void charge()}
              >
                {charging === schedule.id ? "Charging…" : `Charge ${playerIds.length} players`}
              </button>
            </div>
          );
        })}
      </div>
    </OfficeCard>
  );
}

function Charges({ data, club, organisationId, act }: OfficeProps) {
  const [filter, setFilter] = useState<FeeReportFilter>("owed");
  const [search, setSearch] = useState("");
  const [currency, setCurrency] = useState("");
  const [paying, setPaying] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<string>("cash");
  const [reference, setReference] = useState("");
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const lock = useRef(false);
  const attempt = useRef<FeePaymentRequest | null>(null);
  const resetPayment = () => {
    attempt.current = null;
    setUncertain(false);
    setReference("");
    setMethod("cash");
  };
  const reportRows = data.charges.map((charge) => ({
    ...asCharge(charge),
    id: charge.id,
    playerName: nameOfPlayer(club, charge.player_id),
    description: charge.description,
  }));
  const filtered = filterFeeReport(reportRows, filter, currency, search, today());
  const ids = new Set(filtered.map((row) => row.id));
  const rows = data.charges.filter((charge) => ids.has(charge.id));
  const reportCurrencies = [...new Set(reportRows.map((row) => row.currency))].sort();
  return (
    <OfficeCard
      title="Fee register"
      description="Review loaded charges and payments. Each payment is logged with who recorded it."
      action={
        <button
          type="button"
          className="action-secondary min-h-11"
          disabled={!filtered.length}
          onClick={() => downloadCsv(`criclume-fees-${today()}.csv`, feeReportCsv(filtered))}
        >
          <Download className="size-4" aria-hidden="true" /> Export filtered CSV
        </button>
      }
    >
      <div className="mb-3 grid gap-3 sm:grid-cols-3">
        <OfficeField label="Find a player or fee">
          <input
            type="search"
            className="scorer-input min-h-11"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search fee register"
          />
        </OfficeField>
        <OfficeField label="Payment status">
          <select
            className="scorer-input min-h-11"
            value={filter}
            onChange={(event) => setFilter(event.target.value as FeeReportFilter)}
          >
            <option value="owed">Still owed</option>
            <option value="overdue">Overdue</option>
            <option value="paid">Paid</option>
            <option value="waived">Waived</option>
            <option value="all">All statuses</option>
          </select>
        </OfficeField>
        <OfficeField label="Currency">
          <select
            className="scorer-input min-h-11"
            value={currency}
            onChange={(event) => setCurrency(event.target.value)}
          >
            <option value="">All currencies</option>
            {reportCurrencies.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </OfficeField>
      </div>
      <p className="office-meta mb-3" role="status">
        Showing {rows.length} of {reportRows.length} loaded charges.
      </p>
      <p className="office-meta mb-3">
        Exports contain member financial information. Keep them private. This is a filtered register
        of loaded records, not a certified full ledger.
      </p>
      {rows.length === 0 ? (
        <Empty>No loaded charges match these filters.</Empty>
      ) : (
        <div className="space-y-2">
          {rows.map((charge) => {
            const left = maxPayment(asCharge(charge));
            const minor = toMinor(amount, charge.currency);
            const payments = data.payments.filter((payment) => payment.charge_id === charge.id);
            const pendingClaims = data.claims.filter(
              (claim) => claim.charge_id === charge.id && claim.status === "pending",
            ).length;
            const valid = Boolean(
              minor &&
              minor <= left &&
              methods.some(([value]) => value === method) &&
              charge.organisation_id === organisationId,
            );
            return (
              <div key={charge.id} className="office-row">
                <span className="min-w-0">
                  <span className="font-bold">{nameOfPlayer(club, charge.player_id)}</span>
                  <span className="office-meta block">
                    {charge.description} ·{" "}
                    {formatMoney(Number(charge.amount_minor), charge.currency)}
                    {payments.length
                      ? ` · ${payments.length} payment${payments.length === 1 ? "" : "s"}`
                      : ""}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  {left > 0 && (
                    <span className="text-xs font-bold">
                      {formatMoney(left, charge.currency)} left
                    </span>
                  )}
                  {statusPill(charge)}
                  {left > 0 && (
                    <button
                      type="button"
                      className="app-chip-button"
                      disabled={saving}
                      onClick={() => {
                        if (lock.current) return;
                        if (
                          attempt.current &&
                          !window.confirm(
                            "The previous payment outcome is uncertain. Check the payment register before discarding this request. Close or switch anyway?",
                          )
                        )
                          return;
                        resetPayment();
                        setPaying(paying === charge.id ? null : charge.id);
                        setAmount(String(left / 10 ** currencyDigits(charge.currency)));
                      }}
                    >
                      {paying === charge.id ? "Close payment form" : "Record payment"}
                    </button>
                  )}
                </span>
                {payments.length > 0 && (
                  <details className="w-full rounded-lg border border-border p-3">
                    <summary className="cursor-pointer text-xs font-semibold">
                      View loaded payment records ({payments.length})
                    </summary>
                    <ul className="mt-2 divide-y divide-border text-xs">
                      {payments.map((payment) => (
                        <li key={payment.id} className="flex flex-wrap justify-between gap-2 py-2">
                          <span>
                            {formatMoney(Number(payment.amount_minor), charge.currency)} ·{" "}
                            {methods.find(([value]) => value === payment.method)?.[1] ??
                              payment.method}
                          </span>
                          <span className="office-meta">
                            {day(payment.paid_on)}
                            {payment.reference ? ` · ${payment.reference}` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {paying === charge.id && (
                  <form
                    className="grid w-full gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto_auto]"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      if (lock.current) return;
                      let request = attempt.current;
                      if (!request) {
                        if (!valid || !minor) return;
                        if (
                          !window.confirm(
                            `Record ${formatMoney(minor, charge.currency)} for ${nameOfPlayer(club, charge.player_id)}?${pendingClaims ? " There are pending member payment claims. Confirm this is a separate payment." : ""}`,
                          )
                        )
                          return;
                        request = {
                          id: crypto.randomUUID(),
                          organisation_id: organisationId,
                          charge_id: charge.id,
                          amount_minor: minor,
                          method,
                          reference: reference.trim() || null,
                        };
                        attempt.current = request;
                      }
                      const submitted = request;
                      if (submitted.charge_id !== charge.id) return;
                      lock.current = true;
                      setSaving(true);
                      try {
                        const ok = await act(
                          () => office.recordPayment(submitted),
                          "Payment record confirmed",
                        );
                        if (ok) {
                          resetPayment();
                          setPaying(null);
                        } else {
                          setUncertain(true);
                        }
                      } finally {
                        lock.current = false;
                        setSaving(false);
                      }
                    }}
                  >
                    {pendingClaims > 0 && (
                      <p className="office-meta sm:col-span-2 lg:col-span-5">
                        {pendingClaims} pending member payment claim(s). Review the claims queue
                        before recording a separate payment.
                      </p>
                    )}
                    {uncertain && (
                      <p role="alert" className="office-meta sm:col-span-2 lg:col-span-5">
                        Payment outcome is unconfirmed. Retry the same request, or check the
                        register before closing. Do not create another payment for the same receipt.
                      </p>
                    )}
                    <input
                      aria-label="Amount paid"
                      inputMode="decimal"
                      className="scorer-input"
                      value={amount}
                      disabled={saving || uncertain}
                      onChange={(event) => setAmount(event.target.value)}
                    />
                    <select
                      aria-label="Paid by"
                      className="scorer-input"
                      value={method}
                      disabled={saving || uncertain}
                      onChange={(event) => setMethod(event.target.value)}
                    >
                      {methods.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label="Reference"
                      maxLength={120}
                      className="scorer-input"
                      placeholder="Receipt / ref (optional)"
                      value={reference}
                      disabled={saving || uncertain}
                      onChange={(event) => setReference(event.target.value)}
                    />
                    <button disabled={saving || (!uncertain && !valid)} className="action-primary">
                      {saving ? "Saving…" : uncertain ? "Retry same request" : "Save payment"}
                    </button>
                    <button
                      type="button"
                      className="action-secondary"
                      disabled={saving || uncertain || left <= 0 || pendingClaims > 0}
                      onClick={async () => {
                        if (lock.current || left <= 0 || pendingClaims > 0) return;
                        const reason = (
                          window.prompt("Why is the remaining balance being waived?") ?? ""
                        ).trim();
                        if (!reason) return;
                        if (
                          !window.confirm(
                            `Waive the remaining ${formatMoney(left, charge.currency)}? Recorded collections remain in the register.`,
                          )
                        )
                          return;
                        lock.current = true;
                        setSaving(true);
                        try {
                          const ok = await act(
                            () => office.waive(charge, reason),
                            "Outstanding balance waived",
                          );
                          if (ok) {
                            resetPayment();
                            setPaying(null);
                          }
                        } finally {
                          lock.current = false;
                          setSaving(false);
                        }
                      }}
                    >
                      Waive balance
                    </button>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}
    </OfficeCard>
  );
}
