import { useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Building2,
  CalendarDays,
  CircleDollarSign,
  ClipboardCheck,
  Gauge,
  Package,
  RotateCcw,
} from "lucide-react";
import { AppHeader } from "@/components/app-shell/AppHeader";
import { SectionNavigation } from "@/components/SectionNavigation";
import { ScorecardView } from "@/components/scorer/ScorecardView";
import { currentInnings, deliveryLabel, findTeam, summarizeInnings } from "@/lib/cricket";
import { can, roleLabels, type PlatformRole } from "@/lib/platform";
import { demoRoles, demoRoleLabels, type DemoRole } from "@/lib/demo-commerce";
import { DemoCommerceDesk } from "@/components/demo/DemoCommerceDesk";
import { DemoResultsDesk } from "@/components/demo/DemoResultsDesk";
import { DemoCupDesk } from "@/components/demo/DemoCupDesk";
import { DemoScoringBrief, DemoScoringControls } from "@/components/demo/DemoScoringBrief";
import { DemoFinanceDesk } from "@/components/demo/DemoFinanceDesk";
import { DemoMatchdayDesk } from "@/components/demo/DemoMatchdayDesk";
import { DemoStoreDesk } from "@/components/demo/DemoStoreDesk";
import { DemoTravelDesk } from "@/components/demo/DemoTravelDesk";
import { DemoBookingsDesk } from "@/components/demo/DemoBookingsDesk";
import { DemoCoachingDesk } from "@/components/demo/DemoCoachingDesk";
import { DemoFamilyDesk } from "@/components/demo/DemoFamilyDesk";
import { DemoOfficialsDesk, DemoOfficialSelfDesk } from "@/components/demo/DemoOfficialsDesk";
import { canViewDemoOfficials } from "@/lib/demo-officials";
import { demoMobilePriority } from "@/lib/demo-navigation";
import { AcademyDashboard } from "@/components/AcademyDashboard";
import { SafeguardingWorkspace } from "@/components/office/SafeguardingWorkspace";
import { canViewDemoCoaching } from "@/lib/demo-coaching";
import { canViewDemoSafety } from "@/lib/demo-consent";
import { projectDemoOffice } from "@/lib/demo-matchday";
import { useMatchdayClock } from "@/hooks/use-matchday-clock";
import { practiceCalendarAnchor, practiceScopeCurrent } from "@/lib/practice-calendar";
import { canViewDemoBookings, projectDemoBookings } from "@/lib/demo-bookings";
import { DemoTrainingEvidence } from "@/components/demo/DemoTrainingEvidence";
import { demoAssessments } from "@/lib/demo-assessments";
import { localPaymentDay } from "@/lib/club-office";
import { FixtureBuilderView, type FixtureBatchInput } from "@/components/league/FixtureBuilderView";
import { demoFixtureBuilderData, demoFixtureCapacity } from "@/lib/demo-fixtures";
import { demoMatchdayEnabled } from "@/lib/demo-matchday";
import { canViewDemoFinance } from "@/lib/demo-finance";
import {
  applyDemoCommand,
  applyDemoFixtureBatch,
  createDemoState,
  demoActivity,
  demoCode,
  demoCommandLimit,
  demoKinds,
  demoStorageKey,
  restoreDemo,
  supplierCategories,
  validDemoCode,
  type DemoCommand,
  type DemoState,
  type DemoWorkspace,
} from "@/lib/demo-training";

export const Route = createFileRoute("/demo")({
  head: () => ({
    meta: [
      { title: "CricLume — Demo & training centre" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: DemoRoute,
});

const destinations = [
  ["overview", Gauge, "Dashboard"],
  ["teams", Building2, "Clubs & teams"],
  ["matches", CalendarDays, "Matches"],
  ["matchday", ClipboardCheck, "Match-day office"],
  ["training", ClipboardCheck, "Practical training"],
  ["academy", Building2, "Academy"],
  ["coaching", ClipboardCheck, "Coaching & sessions"],
  ["safety", ClipboardCheck, "Safeguarding"],
  ["access", Building2, "Family access"],
  ["suppliers", Package, "Suppliers"],
  ["store", Package, "Club shop & kit"],
  ["travel", CalendarDays, "Travel & lifts"],
  ["bookings", CalendarDays, "Ground bookings"],
  ["fees", CircleDollarSign, "Fees"],
  ["officials", ClipboardCheck, "Match officials"],
] as const;
type Destination = (typeof destinations)[number][0];
type Dispatch = (action: string, target?: string, value?: string, other?: string) => boolean;
const objectives: Record<PlatformRole, string> = {
  owner: "Add a practice organisation, review the roster and coordinate the full handover.",
  league_admin: "Create a fixture, review the competition and allocate an official.",
  club_admin: "Add a team, review member records and prepare the club announcement.",
  safeguarding_officer:
    "Record and revise a fictional consent decision, then practise junior travel approval.",
  treasurer: "Record a practice match fee and review the equipment request.",
  team_manager: "Request a ground and publish a sample team sheet for members.",
  scorer: "Start a two-over practice match, record extras and undo a delivery.",
  coach: "Plan a drill session, mark attendance and review a player’s development records.",
  player: "Reply to availability and respond to the published practice selection.",
  viewer: "Practise availability and selection responses for your linked fictional child.",
};
const button = "action-secondary min-h-11";
const panel = "space-y-3 rounded-xl border border-border bg-card p-4";

function DemoRoute() {
  const [state, setState] = useState<DemoState | null>(null);
  const currentState = useRef<DemoState | null>(null);
  const [ready, setReady] = useState(false);
  const [code, setCode] = useState(demoCode);
  const [message, setMessage] = useState("");
  const [storageFailed, setStorageFailed] = useState(false);
  const now = useMatchdayClock();

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(demoStorageKey);
      if (raw) {
        const restored = restoreDemo(raw);
        if (restored) {
          currentState.current = restored;
          setState(restored);
        } else setMessage("The previous practice session could not be restored. Start a new one.");
      }
    } catch {
      setStorageFailed(true);
    }
    setReady(true);
  }, []);

  function save(next: DemoState | null) {
    currentState.current = next;
    setState(next);
    try {
      if (next) sessionStorage.setItem(demoStorageKey, JSON.stringify(next.journal));
      else sessionStorage.removeItem(demoStorageKey);
      setStorageFailed(false);
    } catch {
      setStorageFailed(true);
    }
  }

  function enter(event: FormEvent) {
    event.preventDefault();
    if (!validDemoCode(code)) {
      setMessage("Enter the public practice code shown above.");
      return;
    }
    setMessage("");
    save(createDemoState());
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader
        area="Training centre"
        right={
          state && (
            <button
              type="button"
              className="app-icon-button"
              onClick={() => {
                if (window.confirm("End this practice session and clear its changes?")) save(null);
              }}
            >
              End demo
            </button>
          )
        }
      />
      {!ready || now === null ? (
        <main id="main-content" tabIndex={-1} className="mx-auto max-w-lg p-6">
          Loading training centre…
        </main>
      ) : state ? (
        <DemoWorkspaceView
          state={state}
          now={now}
          save={save}
          readCurrent={() => currentState.current}
          storageFailed={storageFailed}
        />
      ) : (
        <main id="main-content" tabIndex={-1} className="mx-auto max-w-2xl space-y-5 px-4 py-10">
          <p className="panel-kicker">CricLume practice ground</p>
          <h1 className="font-display text-4xl font-bold">Choose your cricket practice</h1>
          <p className="text-muted-foreground">
            Explore five fictional cricket organisations, try ten club roles plus supplier and match
            official personas, and practise connected workflows without touching a real account.
          </p>
          <form className={panel} onSubmit={enter}>
            <p className="text-sm">
              The public practice code is already filled in: <strong>{demoCode}</strong>
            </p>
            <label className="block">
              <span className="office-label">Demo code</span>
              <input
                className="scorer-input"
                value={code}
                maxLength={40}
                onChange={(event) => setCode(event.target.value)}
                required
                autoComplete="off"
              />
            </label>
            <button type="submit" className="action-primary min-h-12 w-full justify-center">
              Enter training centre
            </button>
            {message && (
              <p role="alert" className="text-sm text-foreground">
                {message}
              </p>
            )}
          </form>
          <p className="text-sm text-muted-foreground">
            Choose your role and fictional organisation after entering. This is a public practice
            code, not a password or real account login. Use invented information only. Changes
            remain in this browser tab; no payments or messages are sent.
          </p>
          <Link to="/" className={button}>
            Return to CricLume
          </Link>
        </main>
      )}
    </div>
  );
}

function DemoWorkspaceView({
  state,
  now,
  save,
  readCurrent,
  storageFailed,
}: {
  state: DemoState;
  now: number;
  save: (state: DemoState) => void;
  readCurrent: () => DemoState | null;
  storageFailed: boolean;
}) {
  const [role, setRole] = useState<DemoRole>("owner");
  const [officialMode, setOfficialMode] = useState(false);
  const [officialId, setOfficialId] = useState("official-1");
  const [supplierId, setSupplierId] = useState("supplier-1");
  const [workspaceId, setWorkspaceId] = useState(state.workspaces[0]!.id);
  const [tab, setTab] = useState<Destination>("overview");
  const [feedback, setFeedback] = useState("");
  const scopeVersion = useRef(0);
  const [renderVersion, setRenderVersion] = useState(0);
  const advanceScope = () => {
    scopeVersion.current += 1;
    setRenderVersion(scopeVersion.current);
  };
  const currentScope = () =>
    practiceScopeCurrent(readCurrent(), state, scopeVersion.current, renderVersion);
  const practiceNow = practiceCalendarAnchor(now);
  const workspace =
    state.workspaces.find((item) => item.id === workspaceId) ?? state.workspaces[0]!;
  const activeOfficial =
    workspace.officials.umpires.find((item) => item.id === officialId)?.id ??
    workspace.officials.umpires[0]?.id ??
    "";
  const activity = demoActivity(state, workspace.id).filter(
    (item) =>
      (role !== "supplier" && can(role, "audit.review")) ||
      (!item.officialId && item.role === role),
  );
  const activeSupplier =
    workspace.suppliers.find((item) => item.id === supplierId)?.id ?? workspace.suppliers[0]!.id;
  const academyClub =
    role !== "supplier" ? projectDemoOffice(workspace, role, practiceNow).club : null;
  const assessments = demoAssessments(
    workspace,
    role,
    state.journal,
    localPaymentDay(new Date(now)),
    activeSupplier,
    projectDemoBookings(state.workspaces, workspace, role).bookings,
  );
  const dispatch: Dispatch = (action, target = "", value = "", other = "") => {
    if (!currentScope()) {
      setFeedback(
        "The practice session or role changed. Reopen the current workspace before retrying.",
      );
      return false;
    }
    const command: DemoCommand = {
      workspaceId: workspace.id,
      role,
      ...(role === "supplier" ? { supplierId: activeSupplier } : {}),
      ...(officialMode ? { officialId: activeOfficial } : {}),
      action,
      target,
      value,
      other,
    };
    const next = applyDemoCommand(state, command);
    if (next === state) {
      setFeedback(
        "This practice action is unavailable, unchanged, invalid or the session limit was reached.",
      );
      return false;
    }
    save(next);
    setFeedback("Practice change recorded. Switch roles to see the handover.");
    if (action === "workspace") {
      advanceScope();
      setWorkspaceId(next.workspaces.at(-1)!.id);
      setSupplierId("supplier-1");
      setOfficialId("official-1");
      setTab("overview");
    }
    return true;
  };
  const createPracticeFixtures = async ({ competition, fixtures }: FixtureBatchInput) => {
    if (!currentScope())
      throw new Error("The practice workspace changed. Preview the fixtures again.");
    const next = applyDemoFixtureBatch(state, workspace.id, role, competition.id, fixtures);
    if (!next)
      throw new Error("The practice fixture batch was rejected. Check dates, teams and capacity.");
    save(next);
    setFeedback("Practice fixtures saved. Choose a new fixture in Matches to score it.");
    return fixtures.length;
  };
  const reset = () => {
    if (!window.confirm("Reset all five practice organisations and remove added records?")) return;
    advanceScope();
    save(createDemoState());
    setWorkspaceId("demo-1");
    setRole("owner");
    setOfficialMode(false);
    setOfficialId("official-1");
    setSupplierId("supplier-1");
    setTab("overview");
    setFeedback("Training environment reset.");
  };

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto max-w-7xl space-y-4 px-4 pb-28 pt-5 md:px-6 lg:pb-10"
    >
      <div className="rounded-xl border border-primary/40 bg-primary/10 p-3 text-sm">
        <strong>Training mode</strong> — fictional data only. Role switching grants no production
        access.
        {storageFailed && (
          <p role="alert">Browser storage unavailable. Changes may be lost when you leave.</p>
        )}
        {state.journal.length >= demoCommandLimit && (
          <p role="alert">Session limit reached. Reset to continue practising.</p>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block min-w-0">
          <span className="office-label">Practice organisation</span>
          <select
            className="scorer-input"
            value={workspace.id}
            onChange={(event) => {
              advanceScope();
              setWorkspaceId(event.target.value);
              setSupplierId("supplier-1");
              setOfficialId("official-1");
              setFeedback("");
            }}
          >
            {state.workspaces.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.kind}
              </option>
            ))}
          </select>
        </label>
        <label className="block min-w-0">
          <span className="office-label">Practice as</span>
          <select
            className="scorer-input"
            value={officialMode ? "official" : role}
            onChange={(event) => {
              if (event.target.value === "official") {
                advanceScope();
                setRole("viewer");
                setOfficialMode(true);
                setFeedback("");
                return;
              }
              const next = demoRoles.find((item) => item === event.target.value);
              if (!next) return;
              advanceScope();
              setRole(next);
              setOfficialMode(false);
              setTab(
                next === "supplier"
                  ? "suppliers"
                  : next === "scorer"
                    ? "matches"
                    : next === "treasurer"
                      ? "fees"
                      : "overview",
              );
              setFeedback("");
            }}
          >
            <option value="official">Match official (practice)</option>
            {demoRoles.map((item) => (
              <option key={item} value={item}>
                {demoRoleLabels[item]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="panel-kicker">
            {workspace.kind} · {officialMode ? "Match official (practice)" : demoRoleLabels[role]}
          </p>
          <h1 className="break-words font-display text-3xl font-bold">{workspace.name}</h1>
        </div>
        <button type="button" className={button} onClick={reset}>
          <RotateCcw className="size-4" aria-hidden="true" /> Reset practice
        </button>
      </div>
      {feedback && (
        <p role="status" className="text-sm text-muted-foreground">
          {feedback}
        </p>
      )}
      {officialMode ? (
        <>
          <label className="block">
            <span className="office-label">Select fictional official</span>
            <select
              className="scorer-input"
              value={activeOfficial}
              onChange={(event) => {
                advanceScope();
                setOfficialId(event.target.value);
                setFeedback("");
              }}
            >
              {workspace.officials.umpires.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.display_name} ({item.grade})
                </option>
              ))}
            </select>
          </label>
          <DemoOfficialSelfDesk
            key={workspace.id + activeOfficial}
            workspace={workspace}
            officialId={activeOfficial}
            dispatch={dispatch}
            journal={state.journal}
          />
        </>
      ) : role === "supplier" ? (
        <>
          <DemoCommerceDesk
            key={"DemoCommerceDesk-" + workspace.id + role}
            workspace={workspace}
            role={role}
            supplierId={activeSupplier}
            onSelectSupplier={(id) => {
              advanceScope();
              setSupplierId(id);
            }}
            dispatch={dispatch}
          />
          <DemoTrainingEvidence key={workspace.id + activeSupplier} tasks={assessments} />
        </>
      ) : (
        <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-6">
          <SectionNavigation
            label="Training navigation"
            value={tab}
            onChange={setTab}
            items={destinations.filter(
              ([id]) =>
                (id !== "fees" || canViewDemoFinance(role)) &&
                (id !== "matchday" || demoMatchdayEnabled(role)) &&
                (id !== "bookings" || canViewDemoBookings(role)) &&
                (id !== "academy" || can(role, "player.manage")) &&
                (id !== "coaching" || canViewDemoCoaching(role)) &&
                (id !== "safety" || canViewDemoSafety(role)) &&
                (id !== "officials" || canViewDemoOfficials(role)),
            )}
            layout="rail"
            mobilePrimary={demoMobilePriority(role)}
            groups={[
              {
                label: "People & coaching",
                sections: ["academy", "coaching", "safety", "access", "training"],
              },
              {
                label: "Club operations",
                sections: ["suppliers", "fees", "store", "travel", "bookings", "officials"],
              },
            ]}
          />
          <div className="min-w-0 space-y-4">
            {tab === "overview" && (
              <>
                <section className={panel}>
                  <h2 className="font-display text-xl font-bold">{roleLabels[role]} dashboard</h2>
                  <p className="text-sm text-muted-foreground">{objectives[role]}</p>
                  <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
                    {[
                      ["Teams", workspace.teams.length],
                      ["Fixtures", workspace.fixtures.length],
                      ["Suppliers", workspace.suppliers.length],
                      [
                        "Players",
                        workspace.teams.reduce((sum, team) => sum + team.players.length, 0),
                      ],
                      [
                        "Practical tasks complete",
                        assessments.filter((item) => item.complete).length +
                          "/" +
                          assessments.length,
                      ],
                    ].map(([label, value]) => (
                      <div className="office-stat" key={label}>
                        <span className="office-label">{label}</span>
                        <strong className="tabular-nums">{value}</strong>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="action-primary min-h-11"
                      onClick={() =>
                        setTab(
                          assessments.find((item) => !item.complete)?.destination ?? "training",
                        )
                      }
                    >
                      Start role exercise
                    </button>
                    {canViewDemoOfficials(role) && (
                      <button type="button" className={button} onClick={() => setTab("officials")}>
                        Match officials
                      </button>
                    )}
                    {canViewDemoCoaching(role) && (
                      <button type="button" className={button} onClick={() => setTab("coaching")}>
                        Coaching &amp; player development
                      </button>
                    )}
                    <button type="button" className={button} onClick={() => setTab("access")}>
                      Family access
                    </button>
                    {canViewDemoSafety(role) && (
                      <button type="button" className={button} onClick={() => setTab("safety")}>
                        Consent register
                      </button>
                    )}
                    {canViewDemoBookings(role) && (
                      <button type="button" className={button} onClick={() => setTab("bookings")}>
                        Ground calendar &amp; bookings
                      </button>
                    )}
                    <button type="button" className={button} onClick={() => setTab("suppliers")}>
                      Supplier and order desk
                    </button>
                    {demoMatchdayEnabled(role) && (
                      <button type="button" className={button} onClick={() => setTab("matchday")}>
                        Open match-day office
                      </button>
                    )}
                    {canViewDemoFinance(role) && (
                      <button type="button" className={button} onClick={() => setTab("fees")}>
                        Practice fees &amp; receipts
                      </button>
                    )}
                    <button type="button" className={button} onClick={() => setTab("teams")}>
                      Explore clubs & teams
                    </button>
                  </div>
                </section>
                {demoMatchdayEnabled(role) && (
                  <section className={panel}>
                    <h2 className="font-semibold">Connected match-day practice</h2>
                    {can(role, "events.manage") && (
                      <p className="text-sm">
                        {Object.keys(workspace.matchday.published).length} published practice team
                        sheets.
                      </p>
                    )}
                    <p className="office-meta">
                      Manage the actual fixture records or respond as a linked member. The shared
                      match-day screens display the current lineup, not walkthrough completion.
                    </p>
                    <button type="button" className={button} onClick={() => setTab("matchday")}>
                      Open match-day office
                    </button>
                  </section>
                )}
                <section className={panel}>
                  <h2 className="font-semibold">Activity history</h2>
                  <p className="office-meta">
                    {activity.length} practice actions in this organisation
                  </p>
                  {activity
                    .slice(-8)
                    .reverse()
                    .map((item, index) => (
                      <div className="office-row flex-wrap" key={index}>
                        <strong className="text-sm">
                          {item.officialId
                            ? (workspace.officials.umpires.find((row) => row.id === item.officialId)
                                ?.display_name ?? "Practice official")
                            : demoRoleLabels[item.role]}
                          {item.supplierId
                            ? " · " +
                              (workspace.suppliers.find(
                                (supplier) => supplier.id === item.supplierId,
                              )?.name ?? "Practice supplier")
                            : ""}
                        </strong>
                        <span className="break-words text-sm">
                          {item.action}{" "}
                          {can(role, "audit.review") ? item.target + " " + item.value : ""}
                        </span>
                      </div>
                    ))}
                </section>
              </>
            )}
            {tab === "teams" && (
              <TeamsDesk
                key={"TeamsDesk-" + workspace.id + role}
                workspace={workspace}
                role={role}
                dispatch={dispatch}
              />
            )}
            {tab === "suppliers" && (
              <>
                <DemoCommerceDesk
                  key={"DemoCommerceDesk-" + workspace.id + role}
                  workspace={workspace}
                  role={role}
                  supplierId={activeSupplier}
                  onSelectSupplier={(id) => {
                    advanceScope();
                    setSupplierId(id);
                  }}
                  dispatch={dispatch}
                />
                <SuppliersDesk
                  key={"directory-" + workspace.id + role}
                  workspace={workspace}
                  role={role}
                  dispatch={dispatch}
                />
              </>
            )}
            {tab === "matches" && (
              <MatchesDesk
                key={workspace.id}
                workspace={workspace}
                role={role}
                dispatch={dispatch}
                createFixtures={createPracticeFixtures}
                journal={state.journal}
              />
            )}
            {tab === "matchday" && demoMatchdayEnabled(role) && (
              <DemoMatchdayDesk
                practiceNow={practiceNow}
                key={"DemoMatchdayDesk-" + workspace.id + role}
                workspace={workspace}
                role={role}
                dispatch={dispatch}
                onFees={() => setTab("fees")}
                onStore={() => setTab("store")}
                onTravel={() => setTab("travel")}
              />
            )}
            {tab === "officials" && canViewDemoOfficials(role) && (
              <DemoOfficialsDesk
                key={"DemoOfficialsDesk-" + workspace.id + role}
                workspace={workspace}
                role={role}
                dispatch={dispatch}
              />
            )}
            {tab === "access" && (
              <DemoFamilyDesk
                practiceNow={practiceNow}
                key={"DemoFamilyDesk-" + workspace.id + role}
                workspace={workspace}
                role={role}
                dispatch={dispatch}
              />
            )}
            {tab === "academy" && academyClub && can(role, "player.manage") && (
              <AcademyDashboard
                data={academyClub}
                role={role}
                onOpenPlayers={() => setTab("teams")}
                onOpenCompetitions={() => setTab("matches")}
                onOpenTraining={() => setTab("coaching")}
                onOpenSafeguarding={() => setTab("safety")}
              />
            )}
            {tab === "coaching" && canViewDemoCoaching(role) && (
              <DemoCoachingDesk
                practiceNow={practiceNow}
                key={"DemoCoachingDesk-" + workspace.id + role}
                workspace={workspace}
                role={role}
                dispatch={dispatch}
                readCurrent={readCurrent}
              />
            )}
            {tab === "safety" && academyClub && canViewDemoSafety(role) && (
              <SafeguardingWorkspace
                key={"SafeguardingWorkspace-" + workspace.id + role}
                data={academyClub}
                role={role}
                practice
                onSave={async (decision) => {
                  if (
                    !dispatch(
                      "consent:record",
                      decision.playerId,
                      JSON.stringify([
                        decision.recording,
                        decision.coachingAnalysis,
                        decision.publicHighlights,
                        decision.biometricAnalysis,
                      ]),
                      new Date().toISOString(),
                    )
                  )
                    throw new Error("Practice consent decision rejected.");
                }}
              />
            )}
            {tab === "bookings" && canViewDemoBookings(role) && (
              <DemoBookingsDesk
                practiceNow={practiceNow}
                key={"DemoBookingsDesk-" + workspace.id + role}
                workspaces={state.workspaces}
                workspace={workspace}
                role={role}
                dispatch={dispatch}
              />
            )}
            {tab === "travel" && (
              <DemoTravelDesk
                practiceNow={practiceNow}
                key={"DemoTravelDesk-" + workspace.id + role}
                workspace={workspace}
                role={role}
                dispatch={dispatch}
              />
            )}
            {tab === "store" && (
              <DemoStoreDesk
                practiceNow={practiceNow}
                key={"DemoStoreDesk-" + workspace.id + role}
                workspace={workspace}
                role={role}
                dispatch={dispatch}
              />
            )}
            {tab === "fees" && canViewDemoFinance(role) && (
              <DemoFinanceDesk
                key={"DemoFinanceDesk-" + workspace.id + role}
                workspace={workspace}
                role={role}
                dispatch={dispatch}
              />
            )}
            {((tab === "fees" && !canViewDemoFinance(role)) ||
              (tab === "matchday" && !demoMatchdayEnabled(role)) ||
              (tab === "bookings" && !canViewDemoBookings(role)) ||
              (tab === "academy" && !can(role, "player.manage")) ||
              (tab === "coaching" && !canViewDemoCoaching(role)) ||
              (tab === "safety" && !canViewDemoSafety(role)) ||
              (tab === "officials" && !canViewDemoOfficials(role))) && (
              <section className={panel} role="status">
                <h2 className="font-semibold">This workspace requires a different role</h2>
                <p className="office-meta">
                  Switch to an authorised practice role using the selector above, or return to your
                  dashboard. Your practice records are preserved.
                </p>
                <button type="button" className={button} onClick={() => setTab("overview")}>
                  Return to dashboard
                </button>
              </section>
            )}
            {tab === "training" && (
              <>
                <DemoTrainingEvidence
                  key={"DemoTrainingEvidence-" + workspace.id + role}
                  tasks={assessments}
                  onNavigate={setTab}
                />
                <section className={panel}>
                  <h3 className="font-semibold">Production coverage still to complete</h3>
                  <p className="office-meta">
                    Guardian account invitations, full safeguarding evidence, live cameras,
                    notifications, website publishing and AI/MCP integrations are not practical
                    training modules yet. The old walkthrough buttons have been removed rather than
                    counting them as completed workflows.
                  </p>
                </section>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

function TeamsDesk({
  workspace,
  role,
  dispatch,
}: {
  workspace: DemoWorkspace;
  role: PlatformRole;
  dispatch: Dispatch;
}) {
  const [teamName, setTeamName] = useState("");
  const [rosterTeamId, setRosterTeamId] = useState(workspace.teams[0]!.id);
  const [playerName, setPlayerName] = useState("");
  const [junior, setJunior] = useState(false);
  const roster = workspace.teams.find((team) => team.id === rosterTeamId);
  const [clubName, setClubName] = useState("");
  const [kind, setKind] = useState<string>("club");
  return (
    <>
      <section className={panel}>
        <h2 className="font-display text-xl font-bold">Teams</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {workspace.teams.map((team) => (
            <div
              key={team.id}
              className="rounded-lg border border-border p-3 text-sm font-semibold break-words"
            >
              {team.name}
            </div>
          ))}
        </div>
        {can(role, "team.manage") && (
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (dispatch("team", "", teamName)) setTeamName("");
            }}
          >
            <label className="block">
              <span className="office-label">New practice team</span>
              <input
                className="scorer-input"
                value={teamName}
                maxLength={80}
                onChange={(event) => setTeamName(event.target.value)}
                required
              />
            </label>
            <button type="submit" className="action-primary min-h-11">
              Add team
            </button>
          </form>
        )}
      </section>
      <section className={panel}>
        <h2 className="font-semibold">Practice player roster</h2>
        <p className="office-meta">
          The roster is used when a new practice match starts. Existing match scorecards retain
          their original players.
        </p>
        <label className="block">
          <span className="office-label">Team squad</span>
          <select
            className="scorer-input"
            value={rosterTeamId}
            onChange={(event) => setRosterTeamId(event.target.value)}
          >
            {workspace.teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {roster?.players.map((player) => (
            <div
              key={player.id}
              className="break-words rounded-lg border border-border p-3 text-sm"
            >
              {player.name}
              {player.isJunior ? " (junior)" : ""}
            </div>
          ))}
        </div>
        {can(role, "player.manage") && (
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (dispatch("player", rosterTeamId, playerName, junior ? "junior" : "")) {
                setPlayerName("");
                setJunior(false);
              }
            }}
          >
            <label className="block">
              <span className="office-label">Add fictional player</span>
              <input
                className="scorer-input"
                maxLength={80}
                required
                value={playerName}
                onChange={(event) => setPlayerName(event.target.value)}
              />
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={junior}
                onChange={(event) => setJunior(event.target.checked)}
              />{" "}
              Fictional junior player
            </label>
            <button type="submit" className="action-primary min-h-11">
              Add player
            </button>
          </form>
        )}
      </section>
      {can(role, "organisation.manage") && (
        <form
          className={panel}
          onSubmit={(event) => {
            event.preventDefault();
            if (dispatch("workspace", "", clubName, kind)) setClubName("");
          }}
        >
          <h2 className="font-semibold">Add a practice organisation</h2>
          <p className="office-meta">
            Creates another isolated scenario with seeded teams, suppliers and exercises.
          </p>
          <label className="block">
            <span className="office-label">Organisation name</span>
            <input
              className="scorer-input"
              value={clubName}
              maxLength={80}
              onChange={(event) => setClubName(event.target.value)}
              required
            />
          </label>
          <label className="block">
            <span className="office-label">Organisation type</span>
            <select
              className="scorer-input"
              value={kind}
              onChange={(event) => setKind(event.target.value)}
            >
              {demoKinds.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="action-primary min-h-11">
            Add organisation
          </button>
        </form>
      )}
    </>
  );
}

function SuppliersDesk({
  workspace,
  role,
  dispatch,
}: {
  workspace: DemoWorkspace;
  role: PlatformRole;
  dispatch: Dispatch;
}) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("Equipment");
  const [filter, setFilter] = useState("");
  return (
    <section className={panel}>
      <h2 className="font-display text-xl font-bold">Practice supplier directory</h2>
      <label className="block">
        <span className="office-label">Category</span>
        <select
          className="scorer-input"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        >
          <option value="">All suppliers</option>
          {supplierCategories.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        {workspace.suppliers
          .filter((item) => !filter || item.category === filter)
          .map((item) => (
            <div key={item.id} className="rounded-lg border border-border p-3">
              <p className="office-label">{item.category}</p>
              <p className="break-words font-semibold">{item.name}</p>
            </div>
          ))}
      </div>
      {can(role, "store.manage") && (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (dispatch("supplier", "", name, category)) setName("");
          }}
        >
          <h3 className="font-semibold">Add supplier</h3>
          <label className="block">
            <span className="office-label">Supplier name</span>
            <input
              className="scorer-input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              required
            />
          </label>
          <label className="block">
            <span className="office-label">Supplier type</span>
            <select
              className="scorer-input"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {supplierCategories.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="action-primary min-h-11">
            Save practice supplier
          </button>
        </form>
      )}
    </section>
  );
}

function MatchesDesk({
  workspace,
  role,
  dispatch,
  createFixtures,
  journal,
}: {
  workspace: DemoWorkspace;
  role: PlatformRole;
  dispatch: Dispatch;
  createFixtures: (input: FixtureBatchInput) => Promise<number>;
  journal: readonly DemoCommand[];
}) {
  const [fixtureId, setFixtureId] = useState(workspace.fixtures[0]!.id);
  const [home, setHome] = useState(workspace.teams[0]!.id);
  const [away, setAway] = useState(workspace.teams[1]!.id);
  const [groundName, setGroundName] = useState("");
  const builderData = demoFixtureBuilderData(workspace);
  const fixture = workspace.fixtures.find((item) => item.id === fixtureId);
  const name = (id: string) => workspace.teams.find((item) => item.id === id)?.name ?? "Team";
  const match = fixture && workspace.matches[fixture.id];
  const innings = match && currentInnings(match);
  const summary = match && innings && summarizeInnings(innings, match.settings.ballsPerOver);
  const reviewed = fixture ? workspace.reviewedResults.includes(fixture.id) : false;
  const scorer = can(role, "match.score") && !reviewed;
  return (
    <>
      <section className={panel}>
        <h2 className="font-display text-xl font-bold">Practice matches</h2>
        <label className="block">
          <span className="office-label">Fixture</span>
          <select
            id="practice-fixture-select"
            className="scorer-input scroll-mt-24"
            value={fixtureId}
            onChange={(event) => setFixtureId(event.target.value)}
          >
            {workspace.fixtures.map((item) => (
              <option key={item.id} value={item.id}>
                {name(item.home)} v {name(item.away)}
                {item.roundName ? " — " + item.roundName : ""}
                {item.startsAt ? " — " + new Date(item.startsAt).toLocaleDateString() : " — draft"}
              </option>
            ))}
          </select>
        </label>
        {can(role, "fixtures.manage") && (
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              dispatch("fixture", home, "", away);
            }}
          >
            <h3 className="font-semibold">Create fixture</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block">
                <span className="office-label">Home team</span>
                <select
                  className="scorer-input"
                  value={home}
                  onChange={(event) => setHome(event.target.value)}
                >
                  {workspace.teams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="office-label">Away team</span>
                <select
                  className="scorer-input"
                  value={away}
                  onChange={(event) => setAway(event.target.value)}
                >
                  {workspace.teams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button type="submit" disabled={home === away} className="action-primary min-h-11">
              Add fixture
            </button>
          </form>
        )}
      </section>
      {can(role, "bookings.manage") && (
        <form
          className={panel}
          onSubmit={(event) => {
            event.preventDefault();
            if (dispatch("ground", "", groundName)) setGroundName("");
          }}
        >
          <h2 className="font-semibold">Practice grounds</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {workspace.grounds.map((ground) => (
              <div key={ground.id} className="break-words rounded-lg border border-border p-3">
                {ground.name}
              </div>
            ))}
          </div>
          <label className="block">
            <span className="office-label">New fictional ground</span>
            <input
              className="scorer-input"
              maxLength={80}
              required
              value={groundName}
              onChange={(event) => setGroundName(event.target.value)}
            />
          </label>
          <button type="submit" className="action-primary min-h-11">
            Add practice ground
          </button>
        </form>
      )}
      {can(role, "fixtures.manage") && (
        <FixtureBuilderView
          data={builderData}
          maxFixtures={demoFixtureCapacity(workspace)}
          onCreate={createFixtures}
        />
      )}
      {fixture && !match && (
        <section className={panel}>
          <h2 className="font-semibold">Two-over scoring exercise</h2>
          <p className="office-meta">
            Real scoring engine with the current fictional team rosters, no external score
            publication.
          </p>
          {scorer ? (
            <button
              type="button"
              className="action-primary min-h-11"
              onClick={() => dispatch("start", fixture.id)}
            >
              Start practice match
            </button>
          ) : (
            <p className="office-meta">Switch to scorer to start this exercise.</p>
          )}
        </section>
      )}
      {match && innings && summary && fixture && (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <section className={panel}>
            <p className="panel-kicker">
              {innings.kind === "super-over"
                ? "Practice Super Over"
                : "Practice innings " + innings.number}
            </p>
            {reviewed && (
              <p className="office-meta">
                Result signed off. An organiser must reopen it before corrections.
              </p>
            )}
            <h2 className="break-words font-semibold">
              {findTeam(match, innings.battingTeamId).name}
            </h2>
            <p className="font-display text-5xl font-bold tabular-nums">
              {summary.runs}/{summary.wickets}
            </p>
            <p className="text-sm text-muted-foreground">
              {summary.overs} overs · {match.status}
            </p>
            <div className="flex flex-wrap gap-2">
              {innings.deliveries.slice(-12).map((delivery) => (
                <span
                  key={delivery.id}
                  className="rounded-lg border border-border px-3 py-2 text-sm font-bold"
                >
                  {deliveryLabel(delivery)}
                </span>
              ))}
            </div>
            <DemoScoringBrief match={match} />
            {scorer && (
              <DemoScoringControls
                match={match}
                onBall={(value) => dispatch("ball", fixture.id, value)}
                onUndo={() => dispatch("undo", fixture.id)}
                onContinue={() => dispatch("next", fixture.id)}
              />
            )}
          </section>
          <ScorecardView key={match.id} match={match} shareable={false} />
        </div>
      )}
      <details className={panel} open={role !== "scorer"}>
        <summary className="min-h-10 cursor-pointer font-semibold">Fixture schedule</summary>
        <div className="grid gap-2 xl:grid-cols-2">
          {workspace.fixtures.map((item) => (
            <article
              id={"fixture-" + item.id}
              key={item.id}
              className="scroll-mt-24 space-y-1 rounded-lg border border-border p-3"
            >
              <p className="office-label">{item.roundName ?? "Practice fixture"}</p>
              <h3 className="break-words font-semibold">
                {name(item.home)} v {name(item.away)}
              </h3>
              <p className="office-meta">
                {item.startsAt ? new Date(item.startsAt).toLocaleString() : "Undated draft"}
              </p>
              <p className="office-meta">
                {workspace.grounds.find((ground) => ground.id === item.groundId)?.name ??
                  "Ground not assigned"}
              </p>
              <button
                type="button"
                className={button}
                aria-pressed={fixtureId === item.id}
                onClick={() => setFixtureId(item.id)}
              >
                Open fixture
              </button>
            </article>
          ))}
        </div>
      </details>
      <details className={panel} open={role !== "scorer"}>
        <summary className="min-h-10 cursor-pointer font-semibold">
          Competition and result review
        </summary>
        <DemoCupDesk
          key={"DemoCupDesk-" + workspace.id + role}
          workspace={workspace}
          role={role}
          dispatch={dispatch}
          onOpenFixture={(id) => {
            setFixtureId(id);
            document.getElementById("practice-fixture-select")?.focus();
          }}
        />
        <DemoResultsDesk
          key={"DemoResultsDesk-" + workspace.id + role}
          workspace={workspace}
          role={role}
          dispatch={dispatch}
          journal={journal}
        />
      </details>
    </>
  );
}
