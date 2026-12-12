import { useCallback, useEffect, useRef, useState } from "react";
import { Check, LoaderCircle, Mail, Search, Send, Trophy, Users, X } from "lucide-react";
import { toast } from "sonner";
import { getCloudClient } from "@/lib/cloud";
import { invitationTeamLimit } from "@/lib/invitation-response";
import {
  eligibleInvitationTeams,
  invitationSearchKey,
  invitationSummary,
  matchesInvitationFilter,
  requireInvitationCount,
  type InvitationFilter,
} from "@/lib/invitation-evidence";
import {
  answerInvite,
  findClubsToInvite,
  inviteClubs,
  inviteLeagueClubs,
  loadInvitesOverview,
  loadOrganisationPlace,
  withdrawInvite,
  type InvitableClub,
  type InvitesOverview,
  type ReceivedInvite,
} from "@/lib/club-network-cloud";
import { placeLine } from "@/lib/geo";
import { countryFlag, countryName, liveCountryCodes } from "@/lib/live-centre";
import { can, type PlatformRole } from "@/lib/platform";
import type { PlatformDashboardData } from "@/lib/platform-cloud";

type Kind = "club" | "league" | "school" | "academy";

const formatLabel: Record<string, string> = {
  league: "League",
  groups: "Groups",
  knockout: "Knockout",
  round_robin_knockout: "Round robin + knockout",
  friendly: "Friendlies",
};

const statusTone: Record<string, string> = {
  pending: "office-pill-warn",
  accepted: "office-pill-good",
  declined: "office-pill-bad",
  withdrawn: "",
};
const statusText: Record<string, string> = {
  pending: "Invited",
  accepted: "Entered",
  declined: "Declined",
  withdrawn: "Withdrawn",
};

/** Invitations to and from this club: answer invites with your teams, and invite other clubs to your competitions. */
type CompetitionNetworkProps = {
  data: PlatformDashboardData;
  kind: Kind;
  role: PlatformRole;
  onChanged: () => void;
};

export function CompetitionNetwork(props: CompetitionNetworkProps) {
  return (
    <ScopedCompetitionNetwork
      key={JSON.stringify([props.data.organisationId, props.role, props.kind])}
      {...props}
    />
  );
}

function ScopedCompetitionNetwork({ data, kind, role, onChanged }: CompetitionNetworkProps) {
  const [overview, setOverview] = useState<InvitesOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(true);
  const [writing, setWriting] = useState(false);
  const [receivedFilter, setReceivedFilter] = useState<InvitationFilter>("all");
  const scope = useRef({
    active: false,
    revision: 0,
    account: null as string | null,
    ready: false,
    writing: false,
  });

  const reload = useCallback(async () => {
    const current = scope.current;
    if (!current.active) return false;
    const revision = ++current.revision;
    const valid = () => current.active && current.revision === revision;
    current.ready = false;
    setRefreshing(true);
    try {
      const auth = await getCloudClient().auth.getUser();
      if (!valid()) return false;
      if (auth.error || !auth.data.user) throw new Error("Account unavailable");
      const account = auth.data.user.id;
      const result = await loadInvitesOverview(data.organisationId);
      const after = await getCloudClient().auth.getUser();
      if (!valid()) return false;
      if (after.error || after.data.user?.id !== account) throw new Error("Account changed");
      current.account = account;
      current.ready = true;
      setOverview(result);
      setError(null);
      return true;
    } catch {
      if (valid()) {
        setOverview(null);
        setError("Invitations could not be verified. Refresh to continue.");
      }
      return false;
    } finally {
      if (valid()) setRefreshing(false);
    }
  }, [data.organisationId]);

  useEffect(() => {
    const current = scope.current;
    current.active = true;
    const timer = window.setTimeout(() => void reload(), 0);
    let unsubscribe: (() => void) | undefined;
    try {
      const auth = getCloudClient().auth.onAuthStateChange((event, session) => {
        if (
          event === "SIGNED_OUT" ||
          event === "USER_UPDATED" ||
          (event === "SIGNED_IN" && current.account && session?.user.id !== current.account)
        ) {
          current.revision += 1;
          current.account = null;
          current.ready = false;
          setOverview(null);
          setError("Account changed. Refresh invitations after signing in.");
          setRefreshing(false);
        }
      });
      unsubscribe = () => auth.data.subscription.unsubscribe();
    } catch {
      // The verified reload will report an unavailable cloud connection.
    }
    return () => {
      current.active = false;
      current.ready = false;
      current.revision += 1;
      window.clearTimeout(timer);
      unsubscribe?.();
    };
  }, [reload]);

  const perform = async (action: () => Promise<unknown>, done: string): Promise<boolean> => {
    const current = scope.current;
    if (!current.active || !current.ready || current.writing || !current.account) return false;
    const account = current.account;
    const revision = current.revision;
    const valid = () => current.active && current.revision === revision;
    current.writing = true;
    setWriting(true);
    try {
      const before = await getCloudClient().auth.getUser();
      if (!valid()) return false;
      if (before.error || before.data.user?.id !== account) throw new Error("Account changed");
      await action();
      const after = await getCloudClient().auth.getUser();
      if (!valid()) return false;
      if (after.error || after.data.user?.id !== account) throw new Error("Account changed");
      const loaded = await reload();
      if (!current.active || current.account !== account) return false;
      if (!loaded) {
        toast.error("Request submitted, but the updated invitations could not be verified.");
        return false;
      }
      toast.success(done);
      onChanged();
      return true;
    } catch {
      if (valid()) {
        toast.error("Invitation change could not be confirmed. Refresh before retrying.");
        await reload();
      }
      return false;
    } finally {
      current.writing = false;
      if (current.active) setWriting(false);
    }
  };

  const canAnswer = ["owner", "club_admin", "team_manager"].includes(role);
  const canInvite = can(role, "competition.manage");
  const ownTeams = data.teams.filter((team) => !team.external);
  const received = overview?.received ?? [];
  const receivedCounts = invitationSummary(received);
  const visibleReceived = received.filter((invite) =>
    matchesInvitationFilter(invite.status, receivedFilter),
  );
  const disabled = refreshing || writing;

  return (
    <div className="space-y-5">
      <div className="broadcast-panel flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-xs text-slate-300">
          {writing
            ? "Confirming invitation change…"
            : refreshing
              ? "Checking competition invitations…"
              : overview
                ? `${overview.received.length} received · ${overview.sent.length} sent`
                : "Invitations not verified"}
        </p>
        <button
          type="button"
          className="action-secondary min-h-11"
          disabled={disabled}
          onClick={() => void reload()}
        >
          Refresh invitations
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      {overview && (overview.received.length > 0 || kind !== "league") && (
        <section
          className="rounded-xl border border-white/10 bg-white/[0.035] p-5 shadow-2xl shadow-black/10"
          aria-label="Invitations to your club"
        >
          <Heading
            icon={Mail}
            title="Invitations to your club"
            detail="Other clubs and leagues invite you to their tournaments and leagues. Accept with the teams you want to enter."
          />
          <div
            className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3"
            role="group"
            aria-label="Received invitation filters"
          >
            {(
              [
                ["all", "All invitations", received.length],
                ["pending", "Awaiting reply", receivedCounts.pending],
                ["accepted", "Entered", receivedCounts.accepted],
              ] as const
            ).map(([filter, label, count]) => (
              <button
                key={filter}
                type="button"
                aria-pressed={receivedFilter === filter}
                className={`min-h-16 rounded-xl border p-3 text-left ${receivedFilter === filter ? "border-gold bg-white/10" : "border-white/10 bg-black/10"}`}
                onClick={() => setReceivedFilter(filter)}
              >
                <span className="block text-xs text-slate-400">{label}</span>
                <strong className="block text-xl tabular-nums">{count}</strong>
              </button>
            ))}
          </div>
          {visibleReceived.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/10 p-3 text-center text-sm text-slate-400">
              {received.length ? "No invitations match this filter." : "No invitations yet."}
            </p>
          ) : (
            <ul className="space-y-3">
              {visibleReceived.map((invite) => (
                <ReceivedRow
                  key={invite.id}
                  invite={invite}
                  teams={ownTeams}
                  canAnswer={canAnswer}
                  disabled={disabled}
                  perform={perform}
                />
              ))}
            </ul>
          )}
          {overview.entered.length > 0 && (
            <div className="mt-5">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-slate-400">
                Competitions you're in
              </h3>
              <ul className="grid gap-2 md:grid-cols-2">
                {overview.entered.map((item) => (
                  <li
                    key={item.competitionId}
                    className="rounded-xl border border-white/10 bg-black/10 p-3"
                  >
                    <p className="font-bold">{item.competition}</p>
                    <p className="text-xs text-slate-400">
                      Run by {item.hostName} · {formatLabel[item.format] ?? item.format} ·{" "}
                      {item.season}
                    </p>
                    <p className="mt-1 text-xs text-slate-300">
                      {item.teams.join(", ")} · {item.fixtures} fixture
                      {item.fixtures === 1 ? "" : "s"}
                    </p>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-slate-400">
                Send your results from the results desk above once each match is played.
              </p>
            </div>
          )}
        </section>
      )}
      {overview && canInvite && data.competitions.length > 0 && (
        <InviteClubs
          data={data}
          kind={kind}
          overview={overview}
          disabled={disabled}
          perform={perform}
        />
      )}
    </div>
  );
}

function Heading({
  icon: Icon,
  title,
  detail,
}: {
  icon: typeof Mail;
  title: string;
  detail: string;
}) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <Icon className="mt-0.5 size-5 shrink-0 text-amber-300" aria-hidden="true" />
      <div>
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="mt-1 text-xs leading-5 text-slate-400">{detail}</p>
      </div>
    </div>
  );
}

type PerformInvitation = (action: () => Promise<unknown>, done: string) => Promise<boolean>;

function ReceivedRow({
  invite,
  teams,
  canAnswer,
  disabled,
  perform,
}: {
  invite: ReceivedInvite;
  teams: PlatformDashboardData["teams"];
  canAnswer: boolean;
  disabled: boolean;
  perform: PerformInvitation;
}) {
  const [picked, setPicked] = useState<string[]>(() =>
    teams.length === 1 && teams[0] ? [teams[0].id] : [],
  );
  const [busy, setBusy] = useState(false);
  const selected = eligibleInvitationTeams(picked, teams);
  const host = placeLine({ town: invite.hostTown ?? "", province: invite.hostRegion ?? "" });
  const answer = async (accept: boolean) => {
    if (disabled || busy || !canAnswer || invite.status !== "pending") return;
    if (accept && (selected.length === 0 || selected.length > invitationTeamLimit)) return;
    setBusy(true);
    try {
      await perform(
        () => answerInvite(invite.id, accept, accept ? selected : []),
        accept
          ? `Invitation response saved for ${invite.competition}.`
          : "Invitation response saved.",
      );
    } finally {
      setBusy(false);
    }
  };
  const enteredNames = teams
    .filter((team) => invite.teamIds.includes(team.id))
    .map((team) => team.name);
  return (
    <li className="rounded-xl border border-white/10 bg-black/10 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold">{invite.competition}</p>
          <p className="text-xs text-slate-400">
            {formatLabel[invite.format] ?? invite.format} · {invite.season} · from {invite.hostName}
            {host ? ` (${host})` : ""}
          </p>
        </div>
        <span className={`office-pill ${statusTone[invite.status] ?? ""}`}>
          {statusText[invite.status] ?? "Unverified"}
        </span>
      </div>
      {invite.message && (
        <p className="mt-2 rounded-lg bg-white/[0.04] px-3 py-2 text-sm text-slate-200">
          “{invite.message}”
        </p>
      )}
      {invite.status === "accepted" ? (
        <p className="mt-2 text-sm text-emerald-200">
          Entered: {enteredNames.join(", ") || "your teams"}
        </p>
      ) : canAnswer && invite.status === "pending" ? (
        <div className="mt-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">
            Which teams are entering?
          </p>
          <p role="status" className="mt-1 text-xs text-slate-300">
            {selected.length} / {invitationTeamLimit} teams selected
          </p>
          {teams.length === 0 ? (
            <p className="mt-1 text-sm text-slate-400">Register a team under Players first.</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {teams.map((team) => (
                <button
                  key={team.id}
                  type="button"
                  aria-pressed={selected.includes(team.id)}
                  disabled={
                    disabled ||
                    busy ||
                    (selected.length >= invitationTeamLimit && !selected.includes(team.id))
                  }
                  className="builder-team min-h-11 max-w-full whitespace-normal break-words"
                  onClick={() =>
                    setPicked((current) => {
                      const valid = eligibleInvitationTeams(current, teams);
                      if (valid.includes(team.id)) return valid.filter((id) => id !== team.id);
                      return valid.length < invitationTeamLimit ? [...valid, team.id] : valid;
                    })
                  }
                >
                  {team.name}
                </button>
              ))}
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="action-primary min-h-11"
              disabled={
                disabled || busy || selected.length === 0 || selected.length > invitationTeamLimit
              }
              onClick={() => void answer(true)}
            >
              {busy ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <Check className="size-4" aria-hidden="true" />
              )}{" "}
              Accept and enter {selected.length || ""} team{selected.length === 1 ? "" : "s"}
            </button>
            <button
              type="button"
              className="app-chip-button min-h-11"
              disabled={disabled || busy}
              onClick={() => void answer(false)}
            >
              <X className="size-4" aria-hidden="true" /> Decline
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-2 text-xs text-slate-400">
          Your club's owner, admins or team managers can answer this.
        </p>
      )}
    </li>
  );
}

function InviteClubs({
  data,
  kind,
  overview,
  disabled,
  perform,
}: {
  data: PlatformDashboardData;
  kind: Kind;
  overview: InvitesOverview;
  disabled: boolean;
  perform: PerformInvitation;
}) {
  const [competitionId, setCompetitionId] = useState(data.competitions[0]?.id ?? "");
  const [country, setCountry] = useState("");
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [snapshot, setSnapshot] = useState<{
    key: string;
    results: InvitableClub[];
    failed: boolean;
  } | null>(null);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [sentFilter, setSentFilter] = useState<InvitationFilter>("all");
  const countryEdited = useRef(false);
  const competition = data.competitions.find((item) => item.id === competitionId);
  const selectedCompetitionId = competition?.id ?? "";
  const key = JSON.stringify([invitationSearchKey(selectedCompetitionId, query, country), retry]);
  const enabled = Boolean(selectedCompetitionId && (query.trim().length >= 2 || country));
  const current = enabled && snapshot?.key === key ? snapshot : null;
  const results = current?.results ?? [];
  const searching = enabled && !current;
  const searchError = current?.failed === true;
  const locked = disabled || busy || !competition;

  useEffect(() => {
    let active = true;
    void loadOrganisationPlace(data.organisationId)
      .then((place) => {
        if (active && !countryEdited.current) setCountry(place.country);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [data.organisationId]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void findClubsToInvite(selectedCompetitionId, query.trim(), country)
        .then((results) => {
          if (active) setSnapshot({ key, results, failed: false });
        })
        .catch(() => {
          if (active) setSnapshot({ key, results: [], failed: true });
        });
    }, 300);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [enabled, key, selectedCompetitionId, query, country]);

  const run = async (action: () => Promise<unknown>, done: string) => {
    if (locked) return;
    setBusy(true);
    try {
      const saved = await perform(action, done);
      if (saved) setRetry((value) => value + 1);
    } finally {
      setBusy(false);
    }
  };

  const sent = overview.sent.filter((invite) => invite.competitionId === selectedCompetitionId);
  const sentCounts = invitationSummary(sent);
  const visibleSent = sent.filter((invite) => matchesInvitationFilter(invite.status, sentFilter));

  return (
    <section
      className="rounded-xl border border-white/10 bg-white/[0.035] p-5 shadow-2xl shadow-black/10"
      aria-label="Invite clubs"
    >
      <Heading
        icon={Send}
        title="Invite clubs to your competition"
        detail="Find clubs by name or town. They accept with the teams they want to enter, then their teams appear in your fixture builder and tables."
      />
      <div className="grid gap-3 md:grid-cols-3">
        <label className="block space-y-2">
          <span className="builder-label">Competition</span>
          <select
            className="scorer-input"
            value={selectedCompetitionId}
            disabled={disabled || busy}
            onChange={(event) => setCompetitionId(event.target.value)}
          >
            {!competition && <option value="">Choose a competition</option>}
            {data.competitions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.seasonName}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-2">
          <span className="builder-label">Country</span>
          <select
            className="scorer-input"
            value={country}
            disabled={disabled || busy}
            onChange={(event) => {
              countryEdited.current = true;
              setCountry(event.target.value);
            }}
          >
            <option value="">Any country</option>
            {[...liveCountryCodes]
              .map((code) => ({ code, name: countryName(code) }))
              .sort((a, b) => a.name.localeCompare(b.name))
              .map(({ code, name }) => (
                <option key={code} value={code}>
                  {countryFlag(code)} {name}
                </option>
              ))}
          </select>
        </label>
        <label className="block space-y-2">
          <span className="builder-label">Club or town</span>
          <span className="flex items-center gap-2">
            <Search className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
            <input
              className="scorer-input"
              type="search"
              value={query}
              disabled={disabled || busy}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="e.g. Kingsmead or Lahore"
            />
          </span>
        </label>
        <label className="block space-y-2 md:col-span-3">
          <span className="builder-label">Message with the invitation (optional)</span>
          <input
            className="scorer-input"
            maxLength={500}
            disabled={disabled || busy}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Saturday T20s from May, £150 entry per team"
          />
        </label>
      </div>
      {kind === "league" && competition && (
        <button
          type="button"
          className="action-secondary mt-3 min-h-11"
          disabled={locked}
          onClick={() => {
            if (!window.confirm("Invite all eligible member clubs to this competition?")) return;
            void run(async () => {
              requireInvitationCount(await inviteLeagueClubs(competition.id, message));
            }, "Member clubs invited.");
          }}
        >
          <Users className="size-4" aria-hidden="true" /> Invite all member clubs
        </button>
      )}
      <div className="mt-4">
        {searching ? (
          <p role="status" className="text-sm text-slate-400">
            <LoaderCircle className="mr-1 inline size-4 animate-spin" /> Searching…
          </p>
        ) : searchError ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-amber-200">
              Club search unavailable. Results have not been verified.
            </p>
            <button
              type="button"
              className="action-secondary min-h-11"
              disabled={locked}
              onClick={() => setRetry((value) => value + 1)}
            >
              Retry search
            </button>
          </div>
        ) : results.length > 0 ? (
          <ul className="grid gap-2 md:grid-cols-2">
            {results.map((club) => {
              const where = placeLine({
                town: club.town ?? "",
                district: club.district ?? "",
                province: club.province ?? "",
              });
              const invited = club.inviteStatus === "pending" || club.inviteStatus === "accepted";
              return (
                <li
                  key={club.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/10 p-3"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-bold">{club.name}</span>
                    <span className="block truncate text-xs text-slate-400">
                      {club.country ? `${countryFlag(club.country)} ` : ""}
                      {where || (club.country ? countryName(club.country) : "Location not set")}
                      {club.inLeague ? " · member club" : ""}
                    </span>
                  </span>
                  {invited ? (
                    <span className={`office-pill ${statusTone[club.inviteStatus ?? ""] ?? ""}`}>
                      {statusText[club.inviteStatus ?? ""]}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="app-chip-button min-h-11 shrink-0"
                      disabled={locked}
                      onClick={() =>
                        void run(
                          async () =>
                            requireInvitationCount(
                              await inviteClubs(competitionId, [club.id], message),
                            ),
                          `${club.name} invited.`,
                        )
                      }
                    >
                      Invite
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-slate-400">
            {query.trim().length < 2 && !country
              ? "Pick a country or type at least two letters."
              : "No clubs found."}
          </p>
        )}
      </div>
      <div className="mt-5">
        <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-slate-400">
          <Trophy className="size-3.5" aria-hidden="true" /> Invited to{" "}
          {competition?.name ?? "this competition"} ({sent.length})
        </h3>
        <div
          className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4"
          role="group"
          aria-label="Sent invitation filters"
        >
          {(
            [
              ["all", "All", sent.length],
              ["pending", "Awaiting reply", sentCounts.pending],
              ["accepted", "Entered", sentCounts.accepted],
              ["closed", "Closed", sentCounts.closed],
            ] as const
          ).map(([filter, label, count]) => (
            <button
              key={filter}
              type="button"
              aria-pressed={sentFilter === filter}
              className={`min-h-16 rounded-xl border p-3 text-left ${sentFilter === filter ? "border-gold bg-white/10" : "border-white/10 bg-black/10"}`}
              onClick={() => setSentFilter(filter)}
            >
              <span className="block text-xs text-slate-400">{label}</span>
              <strong className="block text-xl tabular-nums">{count}</strong>
            </button>
          ))}
        </div>
        {visibleSent.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/10 p-3 text-center text-sm text-slate-400">
            {sent.length ? "No invitations match this filter." : "No clubs invited yet."}
          </p>
        ) : (
          <ul className="space-y-2">
            {visibleSent.map((invite) => (
              <li
                key={invite.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/10 p-3"
              >
                <span className="min-w-0">
                  <span className="block truncate font-bold">{invite.clubName}</span>
                  <span className="block truncate text-xs text-slate-400">
                    {invite.status === "accepted" && invite.teams.length > 0
                      ? `Entered: ${invite.teams.join(", ")}`
                      : placeLine({
                          town: invite.clubTown ?? "",
                          province: invite.clubRegion ?? "",
                        }) || "—"}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <span className={`office-pill ${statusTone[invite.status] ?? ""}`}>
                    {statusText[invite.status]}
                  </span>
                  {invite.status === "pending" && (
                    <button
                      type="button"
                      className="app-chip-button min-h-11"
                      disabled={locked}
                      onClick={() =>
                        void run(() => withdrawInvite(invite.id), "Invitation withdrawn.")
                      }
                    >
                      Withdraw
                    </button>
                  )}
                  {(invite.status === "declined" || invite.status === "withdrawn") && (
                    <button
                      type="button"
                      className="app-chip-button min-h-11"
                      disabled={locked}
                      onClick={() =>
                        void run(
                          async () =>
                            requireInvitationCount(
                              await inviteClubs(competitionId, [invite.clubId], message),
                            ),
                          `${invite.clubName} invited again.`,
                        )
                      }
                    >
                      Invite again
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
