import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  BellRing,
  Banknote,
  Car,
  Coins,
  ClipboardList,
  CalendarRange,
  Gavel,
  HandHeart,
  History,
  Home,
  KeyRound,
  LoaderCircle,
  MapPin,
  RefreshCw,
  Shirt,
  Ticket,
  UserPlus,
  UsersRound,
} from "lucide-react";
import { can } from "@/lib/platform";
import type { PlatformRole } from "@/lib/platform";
import type { PlatformDashboardData } from "@/lib/platform-cloud";
import { friendly, loadClubOffice, type ClubOfficeData } from "@/lib/club-office-cloud";
import { createRefreshCoordinator } from "@/lib/refresh-coordinator";
import { officeNavigation } from "@/lib/office-navigation";
import { WorkspaceLauncher } from "@/components/WorkspaceLauncher";
import { AvailabilityPlanner } from "./AvailabilityPlanner";
import { EventsPanel } from "./EventsPanel";
import { MyMatchdayPanel } from "./MyMatchdayPanel";
import { SelectionPanel } from "./SelectionPanel";
import { FeesPanel } from "./FeesPanel";
import { BookingsPanel } from "./BookingsPanel";
import { TravelPanel } from "./TravelPanel";
import { StorePanel } from "./StorePanel";
import { AccessPanel } from "./AccessPanel";
import { AdEarningsPanel } from "./AdEarningsPanel";
import { ClubPromosPanel } from "./ClubPromosPanel";
import { UmpiresPanel } from "./UmpiresPanel";
import { VolunteersPanel } from "./VolunteersPanel";
import { ActivityPanel, PeoplePanel } from "./PeoplePanel";
import { RemindersPanel } from "./RemindersPanel";
import { TicketsPanel } from "./TicketsPanel";
import { isTicketGate } from "@/lib/tickets";
import type { OfficeProps } from "./ui";

const tabs = [
  ["myday", "My cricket", Home],
  ["planning", "Availability planner", CalendarRange],
  ["events", "Events", ClipboardList],
  ["selection", "Team selection", UsersRound],
  ["fees", "Fees", Banknote],
  ["bookings", "Bookings", MapPin],
  ["travel", "Travel", Car],
  ["store", "Kit and shop", Shirt],
  ["tickets", "Tickets", Ticket],
  ["volunteers", "Volunteers", HandHeart],
  ["umpires", "Umpires", Gavel],
  ["reminders", "Reminders", BellRing],
  ["people", "Join requests", UserPlus],
  ["ads", "Ad earnings", Coins],
  ["access", "Access", KeyRound],
  ["activity", "Activity", History],
] as const;
type Tab = (typeof tabs)[number][0];

const remindersVisible = (role: PlatformRole) =>
  role === "owner" ||
  role === "club_admin" ||
  role === "league_admin" ||
  can(role, "events.manage") ||
  can(role, "fees.manage") ||
  can(role, "umpires.manage");

type ClubOfficeProps = {
  organisationId: string;
  role: PlatformRole;
  club: PlatformDashboardData;
};

type OfficeScope = {
  coordinator: ReturnType<typeof createRefreshCoordinator>;
  ready: boolean;
  saving: boolean;
};

export function ClubOffice(props: ClubOfficeProps) {
  return <ScopedClubOffice key={`${props.organisationId}:${props.role}`} {...props} />;
}

function ScopedClubOffice({ organisationId, role, club }: ClubOfficeProps) {
  const personalHome = role === "player" || role === "viewer";
  const [tab, setTab] = useState<Tab>(personalHome ? "myday" : "events");
  const [selectionEventId, setSelectionEventId] = useState<string | undefined>();
  const [eventsFocus, setEventsFocus] = useState<string | undefined>();
  const [travelFocus, setTravelFocus] = useState<string | undefined>();
  const navigateOffice = (destination: Tab, eventId?: string) => {
    setSelectionEventId(destination === "selection" ? eventId : undefined);
    setEventsFocus(destination === "events" ? eventId : undefined);
    setTravelFocus(destination === "travel" ? eventId : undefined);
    setTab(destination);
  };
  const [data, setData] = useState<ClubOfficeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastLoaded, setLastLoaded] = useState<number | null>(null);
  const scopeRef = useRef<OfficeScope | null>(null);

  useEffect(() => {
    const coordinator = createRefreshCoordinator(async () => {
      if (!coordinator.isActive()) return;
      setRefreshing(true);
      try {
        const next = await loadClubOffice(organisationId);
        if (!coordinator.isActive()) return;
        scope.ready = true;
        setData(next);
        setError(null);
        setLastLoaded(Date.now());
      } catch (reason) {
        if (!coordinator.isActive()) return;
        scope.ready = false;
        setError(
          reason instanceof Error ? friendly(reason.message) : "The club office could not load.",
        );
      } finally {
        if (coordinator.isActive()) setRefreshing(false);
      }
    });
    const scope: OfficeScope = { coordinator, ready: false, saving: false };
    scopeRef.current = scope;
    const refresh = () => void coordinator.request();
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    refresh();
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      coordinator.dispose();
      if (scopeRef.current === scope) scopeRef.current = null;
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [organisationId]);

  const reload = useCallback(async () => {
    await scopeRef.current?.coordinator.request();
  }, []);

  const act = useCallback<OfficeProps["act"]>(async (action, done) => {
    const scope = scopeRef.current;
    if (!scope || !scope.coordinator.isActive()) return false;
    if (!scope.ready) {
      toast.error("Refresh the club office before making changes.");
      return false;
    }
    if (scope.saving) {
      toast.info("Another club office change is being saved.");
      return false;
    }
    scope.saving = true;
    setSaving(true);
    try {
      await action();
      if (scope.coordinator.isActive() && done) toast.success(done);
      await scope.coordinator.request();
      return true;
    } catch (reason) {
      if (scope.coordinator.isActive()) {
        toast.error(reason instanceof Error ? friendly(reason.message) : "That didn't work.");
      }
      await scope.coordinator.request();
      return false;
    } finally {
      scope.saving = false;
      if (scope.coordinator.isActive()) setSaving(false);
    }
  }, []);
  const props: OfficeProps | null = data ? { organisationId, role, data, club, act } : null;
  const visibleTabs = tabs.filter(
    ([value]) =>
      (value !== "planning" || can(role, "events.manage")) &&
      (value !== "myday" || personalHome || Boolean(data?.myPlayerIds.length)) &&
      (value !== "umpires" || can(role, "umpires.pay")) &&
      (value !== "reminders" || remindersVisible(role)) &&
      (value !== "tickets" || isTicketGate(role)),
  );
  const navigation = officeNavigation(visibleTabs, role);
  const sections = [{ label: "Quick access", items: navigation.primary }, ...navigation.secondary]
    .filter((group) => group.items.length > 0)
    .map((group) => ({
      label: group.label,
      items: group.items.map(([id, label, Icon]) => [id, Icon, label] as const),
    }));
  const activeTab = visibleTabs.some(([value]) => value === tab)
    ? tab
    : (navigation.primary[0]?.[0] ?? "events");
  return (
    <div className="space-y-4">
      <div>
        <p className="panel-kicker">Club office</p>
        <h2 className="text-2xl font-bold tracking-tight">
          {personalHome ? "My cricket club" : "Run the club"}
        </h2>
        <p className="office-meta">
          Events, availability, selection, fees, bookings, lifts, kit, tickets, volunteers and
          umpires — each person sees only what their role allows.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="office-meta" role="status">
          {saving
            ? "Saving changes…"
            : refreshing
              ? "Refreshing office records…"
              : lastLoaded
                ? `Last loaded ${new Date(lastLoaded).toLocaleTimeString()}`
                : "Waiting for club office records"}
        </p>
        <button
          type="button"
          className="action-secondary"
          disabled={refreshing || saving}
          onClick={() => void reload()}
        >
          <RefreshCw className="size-4" aria-hidden="true" /> Refresh office
        </button>
      </div>
      {error && data && (
        <p
          role="alert"
          className="rounded-xl border border-amber-300/30 p-3 text-sm text-amber-200"
        >
          Refresh failed. Displayed records may be out of date. Refresh before saving changes.
        </p>
      )}
      <nav className="space-y-3" aria-label="Club office">
        <div className="flex items-center justify-between gap-2">
          <p className="office-label">Quick access</p>
          <div className="w-fit">
            <WorkspaceLauncher sections={sections} current={activeTab} onChange={navigateOffice} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {navigation.primary.map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              aria-current={activeTab === value ? "page" : undefined}
              className="office-tab min-h-12 w-full justify-center whitespace-normal text-center"
              onClick={() => navigateOffice(value)}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
        {navigation.secondary.length > 0 && (
          <label className="block">
            <span className="office-label">More club tools</span>
            <select
              className="scorer-input min-h-11 w-full"
              value={navigation.primary.some(([value]) => value === activeTab) ? "" : activeTab}
              onChange={(event) => {
                const selected = visibleTabs.find(([value]) => value === event.target.value);
                if (selected) navigateOffice(selected[0]);
              }}
            >
              <option value="">Choose another section</option>
              {navigation.secondary.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.items.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        )}
      </nav>
      <h3 className="text-lg font-bold">
        {visibleTabs.find(([value]) => value === activeTab)?.[1] ?? "Club office"}
      </h3>
      {error && !data && (
        <div className="office-card">
          <p className="office-meta">{error}</p>
          <button type="button" className="action-secondary mt-3" onClick={() => void reload()}>
            Try again
          </button>
        </div>
      )}
      {!props && !error && (
        <div className="office-card flex items-center gap-2 text-sm">
          <LoaderCircle className="size-4 animate-spin" /> Loading the club office…
        </div>
      )}
      {props && (
        <div aria-busy={saving || refreshing}>
          {activeTab === "myday" && (
            <MyMatchdayPanel
              {...props}
              onNavigate={navigateOffice}
              writesDisabled={saving || refreshing || Boolean(error)}
            />
          )}
          {activeTab === "planning" && can(role, "events.manage") && (
            <AvailabilityPlanner
              {...props}
              recordsBusy={saving || refreshing || Boolean(error)}
              onSelectEvent={(eventId) => navigateOffice("selection", eventId)}
            />
          )}
          {activeTab === "events" && (
            <EventsPanel
              key={eventsFocus ?? "all-events"}
              {...props}
              initialEventId={eventsFocus}
              writesDisabled={saving || refreshing || Boolean(error)}
            />
          )}
          {activeTab === "selection" && (
            <SelectionPanel
              key={selectionEventId ?? "all-selections"}
              {...props}
              initialEventId={selectionEventId}
              writesDisabled={saving || refreshing || Boolean(error)}
            />
          )}
          {activeTab === "fees" && <FeesPanel {...props} />}
          {activeTab === "bookings" && (
            <BookingsPanel {...props} writesDisabled={saving || refreshing || Boolean(error)} />
          )}
          {activeTab === "travel" && (
            <TravelPanel
              key={travelFocus ?? "all-travel"}
              {...props}
              initialEventId={travelFocus}
              writesDisabled={saving || refreshing || Boolean(error)}
            />
          )}
          {activeTab === "store" && (
            <StorePanel {...props} writesDisabled={saving || refreshing || Boolean(error)} />
          )}
          {activeTab === "tickets" && isTicketGate(role) && (
            <TicketsPanel key={organisationId} {...props} />
          )}
          {activeTab === "volunteers" && <VolunteersPanel key={organisationId} {...props} />}
          {activeTab === "umpires" && can(role, "umpires.pay") && (
            <UmpiresPanel key={organisationId} {...props} />
          )}
          {activeTab === "ads" && (
            <div className="space-y-4">
              <AdEarningsPanel organisationId={organisationId} role={role} />
              <ClubPromosPanel organisationId={organisationId} role={role} />
            </div>
          )}
          {activeTab === "access" && (
            <AccessPanel {...props} writesDisabled={saving || refreshing || Boolean(error)} />
          )}
          {activeTab === "reminders" && remindersVisible(role) && (
            <RemindersPanel key={organisationId} {...props} />
          )}
          {activeTab === "people" && <PeoplePanel key={organisationId} {...props} />}
          {activeTab === "activity" && <ActivityPanel key={organisationId} {...props} />}
        </div>
      )}
    </div>
  );
}
