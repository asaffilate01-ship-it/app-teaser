import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  Coins,
  Download,
  Gauge,
  Globe,
  ImagePlus,
  LoaderCircle,
  MapPin,
  Megaphone,
  Pause,
  Play,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { AppHeader } from "@/components/app-shell/AppHeader";
import { GoogleButton } from "@/components/app-shell/GoogleButton";
import {
  StaffOperationsOverview,
  type StaffDestination,
} from "@/components/staff/StaffOperationsOverview";
import { useCloudSession } from "@/hooks/use-cloud-session";
import { currencies } from "@/components/office/ui";
import { adRevenueSharePercent } from "@/lib/plans";
import { campaignPlayLabel } from "@/lib/campaign-play-report";
import { creativeUploadProblem } from "@/lib/staff-campaign-writes";
import {
  campaignActivationError,
  campaignDraftError,
  filterCampaigns,
  validCampaignCountryInput,
  type CampaignFilter,
} from "@/lib/campaign-readiness";
import {
  confirmedStaffPlan,
  filterStaffOrganisations,
  staffPlanChange,
  staffPlanOverview,
  type StaffPlanFilter,
} from "@/lib/staff-organisation-control";
import { formatMoney, periodRange, type EarningsPeriod } from "@/lib/promo-earnings";
import { filterPayoutEstimates, payoutEstimatesCsv } from "@/lib/payout-estimates";
import { downloadCsv } from "@/lib/stats-export";
import {
  matchesTarget,
  parsePlaceList,
  slotArtwork,
  type PromoSlot,
  type PromoSurface,
} from "@/lib/promo-targeting";
import {
  deleteCampaign,
  deleteCreative,
  isPromoStaff,
  loadClubPlans,
  loadDesk,
  loadPayouts,
  previewLinks,
  saveCampaign,
  setCampaignStatus,
  setClubPlan,
  setCreativeActive,
  uploadCreative,
  type CampaignDraft,
  type ClubPlanRow,
  type PayoutRow,
  type PromoCampaign,
  type PromoCreative,
} from "@/lib/promo-desk-cloud";
import { staffDomainCloud, type StaffDomainRow } from "@/lib/club-domains-cloud";
import {
  domainLiveProblem,
  domainPatchMatches,
  filterStaffDomains,
  staffDomainSummary,
  type StaffDomainFilter,
  type StaffDomainPatch,
} from "@/lib/staff-domain-operations";
import {
  criclumeStaffRecords,
  domainStatusLabels,
  type DomainStatus,
} from "@/lib/club-domain-records";

export const Route = createFileRoute("/sponsor-desk")({
  head: () => ({
    meta: [
      { title: "Staff operations — CricLume" },
      {
        name: "description",
        content:
          "CricLume staff desk for booking rotating top and side ad banners, local targeting and club revenue share.",
      },
      { property: "og:title", content: "Staff operations — CricLume" },
      {
        property: "og:description",
        content: "Book image, GIF and video ads on CricLume big screens, scoreboards and apps.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: SponsorDesk,
});

type DeskTab = "overview" | StaffDestination;
const surfaceLabels: Record<PromoSurface, string> = {
  ground: "Ground big screen",
  scoreboard: "Public scoreboard",
  app: "App (phone & desktop)",
};
const statusTone: Record<PromoCampaign["status"], string> = {
  live: "office-pill-good",
  paused: "office-pill-warn",
  draft: "",
  ended: "office-pill-bad",
};

function friendly(reason: unknown): string {
  const message =
    reason instanceof Error
      ? reason.message
      : typeof reason === "object" && reason && "message" in reason
        ? String((reason as { message: unknown }).message)
        : "";
  if (/staff only|row-level security|permission/i.test(message))
    return "Only CricLume's ads team can do that.";
  return message || "That didn't work. Please try again.";
}

function SponsorDesk() {
  const { configured, session, loading, requestLink, signOut } = useCloudSession();
  const [staffCheck, setStaffCheck] = useState<{ userId: string; allowed: boolean } | null>(null);
  const [tab, setTab] = useState<DeskTab>("overview");
  const userId = session?.user.id ?? null;
  const staff = staffCheck?.userId === userId ? staffCheck?.allowed : null;

  useEffect(() => {
    if (!userId) {
      setStaffCheck(null);
      return;
    }
    let active = true;
    void isPromoStaff(userId)
      .then((allowed) => active && setStaffCheck({ userId, allowed }))
      .catch(() => active && setStaffCheck({ userId, allowed: false }));
    return () => {
      active = false;
    };
  }, [userId]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader
        area="Staff operations"
        right={
          session ? (
            <button type="button" className="app-chip-button" onClick={() => void signOut()}>
              Sign out
            </button>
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
        className="mx-auto max-w-6xl space-y-6 px-4 py-6 md:px-8 md:py-10"
      >
        {!configured ? (
          <section className="workspace-empty" role="alert">
            <h2>Staff workspace unavailable</h2>
            <p>The cloud connection is not configured for this application.</p>
            <Link to="/" className="action-secondary">
              Back to site
            </Link>
          </section>
        ) : loading || (session && staff === null) ? (
          <p className="office-meta flex items-center gap-2">
            <LoaderCircle className="size-4 animate-spin" /> Loading…
          </p>
        ) : !session ? (
          <SignIn requestLink={requestLink} />
        ) : !staff ? (
          <section className="workspace-empty">
            <h2>This workspace is restricted to CricLume staff</h2>
            <p>Club treasurers can see their ad earnings in Club office → Ad earnings.</p>
            <Link to="/platform" className="action-primary">
              Go to my club
            </Link>
          </section>
        ) : (
          <>
            <div>
              <p className="panel-kicker">CricLume · staff workspace</p>
              <h1 className="font-display text-3xl font-bold md:text-4xl">Staff operations</h1>
              <p className="office-meta mt-1">
                Manage campaigns, recorded plan allocations, club payout estimates and website
                requests. Starter clubs earn {adRevenueSharePercent("starter")}%, paid clubs{" "}
                {adRevenueSharePercent("club")}%, paid + video{" "}
                {adRevenueSharePercent("club", { videoAddon: true })}% of the ad money from their
                screens.
              </p>
            </div>
            <nav
              className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5"
              aria-label="Staff operations sections"
            >
              {(
                [
                  ["overview", "Overview", Gauge],
                  ["campaigns", "Campaigns", Megaphone],
                  ["payouts", "Club payouts", Coins],
                  ["plans", "Club plans", Users],
                  ["domains", "Club domains", Globe],
                ] as const
              ).map(([value, label, Icon]) => (
                <button
                  key={value}
                  type="button"
                  aria-current={tab === value ? "page" : undefined}
                  className={`workspace-nav-item min-h-11 justify-start ${tab === value ? "" : "border-border"}`}
                  onClick={() => setTab(value)}
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" /> {label}
                </button>
              ))}
            </nav>
            {tab === "overview" && <StaffOperationsOverview key={userId} onOpen={setTab} />}
            {tab === "campaigns" && <Campaigns key={userId} />}
            {tab === "payouts" && <Payouts key={userId} />}
            {tab === "plans" && <Plans key={userId} />}
            {tab === "domains" && <ClubDomains key={userId} />}
          </>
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
      await requestLink(email.trim(), `${window.location.origin}/sponsor-desk`);
      setSent(true);
    } catch (reason) {
      toast.error(friendly(reason));
    } finally {
      setBusy(false);
    }
  };
  const google = async () => {
    const { lovable } = await import("@/integrations/lovable");
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: `${window.location.origin}/sponsor-desk`,
    });
    if (result.error) toast.error("Google sign-in didn't finish. Please try again.");
  };
  return (
    <section className="office-card mx-auto max-w-md space-y-4">
      <h1 className="font-display text-2xl font-bold">Sign in to the ads desk</h1>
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
            placeholder="media@criclume.com"
          />
        </label>
        <button type="submit" className="action-primary w-full" disabled={busy}>
          {sent ? "Link sent — check your inbox" : "Email me a sign-in link"}
        </button>
      </form>
    </section>
  );
}

const blankDraft = (): CampaignDraft => ({
  advertiser: "",
  name: "",
  status: "draft",
  starts_on: new Date().toISOString().slice(0, 10),
  ends_on: null,
  price_amount: 0,
  currency: "PKR",
  click_url: null,
  countries: [],
  regions: [],
  cities: [],
  surfaces: ["ground", "scoreboard", "app"],
  weight: 1,
});

function Campaigns() {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadDesk>> | null>(null);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<PromoCampaign | "new" | null>(null);
  const createId = useRef<string | null>(null);
  const createAttempted = useRef(false);
  const [place, setPlace] = useState({ country: "", region: "", city: "" });

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<CampaignFilter>("all");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(true);
  const [error, setError] = useState("");
  const active = useRef(false);
  const lock = useRef(false);
  const requestId = useRef(0);
  const ready = useRef(false);

  const reload = useCallback(async () => {
    const request = ++requestId.current;
    ready.current = false;
    setRefreshing(true);
    try {
      const next = await loadDesk();
      const previews = await previewLinks(next.creatives.map((item) => item.media_path));
      if (!active.current || request !== requestId.current) return;
      setData(next);
      setLinks(previews);
      setError("");
      ready.current = true;
    } catch (reason) {
      if (active.current && request === requestId.current) setError(friendly(reason));
    } finally {
      if (active.current && request === requestId.current) setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    active.current = true;
    void reload();
    return () => {
      active.current = false;
      requestId.current += 1;
      ready.current = false;
    };
  }, [reload]);

  const run = async (action: () => Promise<unknown>, done: string): Promise<boolean> => {
    if (!active.current || lock.current || !ready.current) return false;
    lock.current = true;
    setBusy(true);
    try {
      await action();
      if (!active.current) return false;
      toast.success(done);
      await reload();
      return active.current;
    } catch (reason) {
      if (active.current) {
        toast.error(friendly(reason));
        await reload();
      }
      return false;
    } finally {
      lock.current = false;
      if (active.current) setBusy(false);
    }
  };

  const testing = place.country || place.region || place.city;
  const visitor = {
    country: place.country.trim().toUpperCase() || null,
    region: place.region || null,
    regionCode: null,
    city: place.city || null,
  };

  if (!data) {
    return error ? (
      <section className="office-card space-y-3" role="alert">
        <p>Campaign register could not be loaded. {error}</p>
        <button type="button" className="action-secondary" onClick={() => void reload()}>
          Try again
        </button>
      </section>
    ) : (
      <p className="office-meta flex items-center gap-2">
        <LoaderCircle className="size-4 animate-spin" /> Loading campaigns…
      </p>
    );
  }

  const disabled = busy || refreshing || Boolean(error);
  const filtered = filterCampaigns(data.campaigns, search, statusFilter);
  const staleEdit =
    editing !== null &&
    editing !== "new" &&
    (!editing.updated_at ||
      data.campaigns.find((row) => row.id === editing.id)?.updated_at !== editing.updated_at);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="space-y-4" aria-busy={busy || refreshing}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="office-meta">
          {data.campaigns.filter((item) => item.status === "live").length} enabled ·{" "}
          {data.campaigns.length} total
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="action-secondary min-h-11"
            disabled={busy || refreshing}
            onClick={() => void reload()}
          >
            {refreshing ? "Refreshing…" : "Refresh register"}
          </button>
          <button
            type="button"
            className="action-primary min-h-11"
            disabled={disabled || editing !== null}
            onClick={() => {
              createAttempted.current = false;
              createId.current = crypto.randomUUID();
              setEditing("new");
            }}
          >
            <Plus className="size-4" /> New campaign
          </button>
        </div>
      </div>

      {error && (
        <section className="office-card space-y-2" role="alert">
          <p>Campaign data could not be refreshed. Changes are paused. {error}</p>
        </section>
      )}
      {!error && !refreshing && data.plays === null && (
        <p className="office-meta" role="alert">
          Recorded play counts could not be verified. Creative management remains available.
        </p>
      )}
      <p className="office-meta">
        Play counts cover stored records, not independently verified impressions or settled revenue.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="office-label">Search advertiser or campaign</span>
          <input
            type="search"
            className="scorer-input min-h-11"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="block">
          <span className="office-label">Campaign status</span>
          <select
            className="scorer-input min-h-11"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as CampaignFilter)}
          >
            <option value="all">All statuses</option>
            <option value="draft">Draft</option>
            <option value="live">Enabled</option>
            <option value="paused">Paused</option>
            <option value="ended">Ended</option>
          </select>
        </label>
      </div>
      <p className="office-meta" role="status">
        Showing {filtered.length} of {data.campaigns.length} loaded campaigns.
      </p>
      {editing && (
        <CampaignForm
          key={editing === "new" ? "new" : editing.id}
          initial={editing === "new" ? blankDraft() : editing}
          locked={disabled || staleEdit}
          stale={staleEdit}
          onCancel={() => {
            if (
              editing === "new" &&
              createAttempted.current &&
              !window.confirm(
                "The campaign creation outcome may be uncertain. Review the register before starting another campaign. Close this form?",
              )
            )
              return;
            createAttempted.current = false;
            createId.current = null;
            setEditing(null);
          }}
          onSave={async (draft) => {
            if (disabled || staleEdit) return;
            if (editing === "new") createAttempted.current = true;
            const saved = await run(
              () => saveCampaign(editing === "new" ? null : editing, draft, createId.current),
              editing === "new" ? "Campaign created" : "Campaign saved",
            );
            if (saved) {
              createAttempted.current = false;
              createId.current = null;
              setEditing(null);
            }
          }}
        />
      )}

      <section className="office-card">
        <h3 className="flex items-center gap-2">
          <MapPin className="size-4 text-gold" /> Check a place
        </h3>
        <p className="office-meta mb-3">
          Check eligibility by location, campaign dates and enabled media. Actual rotation may
          differ.
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          <input
            className="scorer-input"
            placeholder="Country code (PK)"
            maxLength={2}
            value={place.country}
            onChange={(event) => setPlace({ ...place, country: event.target.value })}
          />
          <input
            className="scorer-input"
            placeholder="Region (Punjab)"
            value={place.region}
            onChange={(event) => setPlace({ ...place, region: event.target.value })}
          />
          <input
            className="scorer-input"
            placeholder="City (Lahore)"
            value={place.city}
            onChange={(event) => setPlace({ ...place, city: event.target.value })}
          />
        </div>
      </section>

      {data.campaigns.length === 0 && (
        <section className="workspace-empty">
          <h2>No campaigns yet</h2>
          <p>Create a campaign, then upload a top banner, a side banner, or both.</p>
        </section>
      )}

      {data.campaigns.length > 0 && filtered.length === 0 && (
        <p className="office-meta">No loaded campaigns match these filters.</p>
      )}
      {filtered.map((campaign) => {
        const creatives = data.creatives.filter((item) => item.campaign_id === campaign.id);
        const reaches = matchesTarget(campaign, visitor);
        const blocker = campaignActivationError(campaign, creatives, today);
        const eligible = !blocker && campaign.status === "live" && campaign.starts_on <= today;
        return (
          <section
            key={campaign.id}
            className={`office-card space-y-3 ${testing && !reaches ? "opacity-50" : ""}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3>{campaign.advertiser}</h3>
                  <span className={`office-pill ${statusTone[campaign.status]}`}>
                    {campaign.status === "live" ? "Enabled" : campaign.status}
                  </span>
                  {testing && (
                    <span
                      className={`office-pill ${reaches && eligible ? "office-pill-good" : ""}`}
                    >
                      {reaches && eligible ? "Eligible here" : "Not currently eligible"}
                    </span>
                  )}
                </div>
                <p className="office-meta">
                  {campaign.name} · {campaign.starts_on}
                  {campaign.ends_on ? ` to ${campaign.ends_on}` : " onwards"} ·{" "}
                  {formatMoney(Number(campaign.price_amount), campaign.currency)} ·{" "}
                  {campaignPlayLabel(error || refreshing ? null : data.plays, campaign.id)}
                </p>
                <p className="office-meta">
                  Where:{" "}
                  {[
                    campaign.countries.join(", "),
                    campaign.regions.join(", "),
                    campaign.cities.join(", "),
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Everywhere"}{" "}
                  · On: {campaign.surfaces.map((value) => surfaceLabels[value]).join(", ")}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {campaign.status === "live" ? (
                  <button
                    type="button"
                    className="action-secondary"
                    disabled={disabled}
                    onClick={() =>
                      void run(() => setCampaignStatus(campaign, "paused"), "Campaign paused")
                    }
                  >
                    <Pause className="size-4" /> Pause
                  </button>
                ) : (
                  <button
                    type="button"
                    className="action-primary"
                    disabled={disabled || Boolean(blocker)}
                    title={blocker ?? undefined}
                    onClick={() =>
                      void run(
                        () => setCampaignStatus(campaign, "live"),
                        "Campaign enabled — serving depends on dates and targeting",
                      )
                    }
                  >
                    <Play className="size-4" /> Enable
                  </button>
                )}
                <button
                  type="button"
                  className="action-secondary"
                  disabled={disabled || editing !== null}
                  onClick={() => setEditing(campaign)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="action-secondary"
                  disabled={disabled}
                  aria-label={`Delete ${campaign.name}`}
                  onClick={() => {
                    if (
                      window.confirm(
                        `Delete "${campaign.name}" and its banners? Play counts for it are removed too.`,
                      )
                    )
                      void run(
                        () =>
                          deleteCampaign(
                            campaign,
                            creatives.map((item) => item.media_path),
                          ),
                        "Campaign deleted",
                      );
                  }}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>
            {blocker && <p className="text-xs text-amber-200">{blocker}</p>}
            <div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              {(["top", "side"] as const).map((slot) => (
                <SlotCreatives
                  key={slot}
                  slot={slot}
                  creatives={creatives.filter((item) => item.slot === slot)}
                  links={links}
                  locked={disabled}
                  onUpload={(file, options) =>
                    run(() => uploadCreative(campaign.id, slot, file, options), "Banner uploaded")
                  }
                  onToggle={(item) =>
                    void run(
                      () => setCreativeActive(item, !item.active),
                      item.active ? "Banner switched off" : "Banner switched on",
                    )
                  }
                  onDelete={(item) => {
                    if (window.confirm("Remove this banner from the campaign?"))
                      void run(() => deleteCreative(item), "Banner removed");
                  }}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function SlotCreatives({
  slot,
  creatives,
  links,
  locked,
  onUpload,
  onToggle,
  onDelete,
}: {
  slot: PromoSlot;
  creatives: PromoCreative[];
  links: Record<string, string>;
  locked: boolean;
  onUpload: (file: File, options: { durationSeconds: number; altText: string }) => Promise<boolean>;
  onToggle: (item: PromoCreative) => void;
  onDelete: (item: PromoCreative) => void;
}) {
  const art = slotArtwork[slot];
  const [seconds, setSeconds] = useState(10);
  const [alt, setAlt] = useState("");
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [notice, setNotice] = useState("");
  const uploadLock = useRef(false);
  const options = { durationSeconds: seconds, altText: alt };
  const problem = file ? creativeUploadProblem(slot, file, options) : null;
  const upload = async () => {
    if (uploadLock.current || locked || !file || problem) return;
    uploadLock.current = true;
    setBusy(true);
    setNotice("");
    try {
      const saved = await onUpload(file, options);
      if (saved) setAlt("");
      else
        setNotice(
          "Upload not confirmed. Review the refreshed register before selecting the file again.",
        );
    } catch {
      setNotice("Upload not confirmed. Review the register before trying again.");
    } finally {
      setFile(null);
      uploadLock.current = false;
      setBusy(false);
    }
  };
  return (
    <div className="office-row flex-col items-stretch">
      <div className="flex items-center justify-between gap-2">
        <strong>{art.label}</strong>
        <span className="office-meta">{art.size}</span>
      </div>
      {creatives.map((item) => (
        <div key={item.id} className="flex flex-wrap items-center gap-2">
          <div
            className={`promo-slot promo-page promo-slot-${slot} shrink-0 max-w-full ${slot === "top" ? "!w-40" : "!w-16"}`}
          >
            {links[item.media_path] ? (
              item.media_kind === "video" ? (
                <video
                  className="promo-media object-contain"
                  src={links[item.media_path]}
                  muted
                  controls
                  preload="metadata"
                  playsInline
                />
              ) : (
                <img
                  className="promo-media object-contain"
                  src={links[item.media_path]}
                  alt={item.alt_text}
                />
              )
            ) : (
              <span className="office-meta p-2">Preview unavailable</span>
            )}
          </div>
          <span className="office-meta min-w-0 flex-1 truncate">
            {item.media_kind === "video" ? "MP4 · plays through" : `${item.duration_seconds}s`}{" "}
            {item.active ? "" : "· off"}
          </span>
          <button
            type="button"
            className="office-choice min-h-11"
            disabled={locked || busy}
            aria-pressed={item.active}
            onClick={() => onToggle(item)}
          >
            {item.active ? "On" : "Off"}
          </button>
          <button
            type="button"
            className="office-choice min-h-11"
            disabled={locked || busy}
            aria-label="Remove banner"
            onClick={() => onDelete(item)}
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      ))}
      <div className="grid gap-2 sm:grid-cols-[5rem_minmax(0,1fr)]">
        <label>
          <span className="office-label">Seconds</span>
          <input
            type="number"
            min={3}
            max={60}
            className="scorer-input"
            value={seconds}
            step={1}
            disabled={locked || busy}
            onChange={(event) => setSeconds(Number(event.target.value))}
          />
        </label>
        <label>
          <span className="office-label">Description (required)</span>
          <input
            className="scorer-input"
            maxLength={200}
            value={alt}
            disabled={locked || busy}
            onChange={(event) => setAlt(event.target.value)}
            placeholder="Ali Sports — 20% off bats"
          />
        </label>
      </div>
      <div className="space-y-2">
        <label className="block">
          <span className="office-label">Choose image, GIF or MP4 (max 50 MB)</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp,video/mp4"
            className="scorer-input min-h-11"
            disabled={busy || locked}
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              event.target.value = "";
            }}
          />
        </label>
        {file && <p className="office-meta break-all">Selected: {file.name}</p>}
        {problem && (
          <p className="office-meta" role="alert">
            {problem}
          </p>
        )}
        {notice && (
          <p className="office-meta" role="alert">
            {notice}
          </p>
        )}
        <button
          type="button"
          className="action-secondary min-h-11"
          disabled={busy || locked || !file || Boolean(problem)}
          onClick={() => void upload()}
        >
          {busy ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <ImagePlus className="size-4" />
          )}{" "}
          {busy ? "Uploading…" : "Upload creative"}
        </button>
      </div>
    </div>
  );
}

function CampaignForm({
  initial,
  locked,
  stale,
  onCancel,
  onSave,
}: {
  initial: CampaignDraft;
  locked: boolean;
  stale: boolean;
  onCancel: () => void;
  onSave: (draft: CampaignDraft) => Promise<void>;
}) {
  const [draft, setDraft] = useState<CampaignDraft>(initial);
  const [places, setPlaces] = useState({
    countries: initial.countries.join(", "),
    regions: initial.regions.join(", "),
    cities: initial.cities.join(", "),
  });
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const set = <K extends keyof CampaignDraft>(key: K, value: CampaignDraft[K]) =>
    setDraft((prev) => ({ ...prev, [key]: value }));
  const currencyOptions = useMemo(
    () => [...new Set([draft.currency, "PKR", "GBP", "USD", ...currencies])],
    [draft.currency],
  );
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (lock.current || locked) return;
    if (!validCampaignCountryInput(places.countries)) {
      toast.error("Enter two-letter country codes, or leave the field blank for all countries.");
      return;
    }
    const next = {
      ...draft,
      advertiser: draft.advertiser.trim(),
      name: draft.name.trim(),
      click_url: draft.click_url?.trim() || null,
      countries: parsePlaceList(places.countries, { countryCodes: true }),
      regions: parsePlaceList(places.regions),
      cities: parsePlaceList(places.cities),
    };
    const error = campaignDraftError(next);
    if (error) {
      toast.error(error);
      return;
    }
    lock.current = true;
    setBusy(true);
    try {
      await onSave(next);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return (
    <form onSubmit={(event) => void submit(event)} className="office-card space-y-3">
      <h3>{initial.advertiser ? "Edit campaign" : "New campaign"}</h3>
      {stale && (
        <p className="office-meta" role="alert">
          This campaign changed since opening the form. Close and reopen the current record before
          saving.
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <label>
          <span className="office-label">Advertiser</span>
          <input
            required
            maxLength={120}
            className="scorer-input"
            value={draft.advertiser}
            onChange={(event) => set("advertiser", event.target.value)}
            placeholder="Ali Sports, Lahore"
          />
        </label>
        <label>
          <span className="office-label">Campaign name</span>
          <input
            required
            maxLength={120}
            className="scorer-input"
            value={draft.name}
            onChange={(event) => set("name", event.target.value)}
            placeholder="Summer bat sale"
          />
        </label>
        <label>
          <span className="office-label">Starts</span>
          <input
            type="date"
            required
            className="scorer-input"
            value={draft.starts_on}
            onChange={(event) => set("starts_on", event.target.value)}
          />
        </label>
        <label>
          <span className="office-label">Ends (optional)</span>
          <input
            type="date"
            className="scorer-input"
            min={draft.starts_on}
            value={draft.ends_on ?? ""}
            onChange={(event) => set("ends_on", event.target.value || null)}
          />
        </label>
        <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
          <label>
            <span className="office-label">Advertiser pays</span>
            <input
              type="number"
              min={0}
              step="0.01"
              required
              className="scorer-input"
              value={draft.price_amount}
              onChange={(event) => set("price_amount", Number(event.target.value) || 0)}
            />
          </label>
          <label>
            <span className="office-label">Currency</span>
            <select
              className="scorer-input"
              value={draft.currency}
              onChange={(event) => set("currency", event.target.value)}
            >
              {currencyOptions.map((code) => (
                <option key={code}>{code}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          <span className="office-label">Link when tapped (https://…)</span>
          <input
            type="url"
            pattern="https://.*"
            className="scorer-input"
            value={draft.click_url ?? ""}
            onChange={(event) => set("click_url", event.target.value)}
            placeholder="https://alisports.pk"
          />
        </label>
        <label>
          <span className="office-label">Countries (codes, blank = all)</span>
          <input
            className="scorer-input"
            value={places.countries}
            onChange={(event) => setPlaces({ ...places, countries: event.target.value })}
            placeholder="PK, AE"
          />
        </label>
        <label>
          <span className="office-label">Regions (blank = all)</span>
          <input
            className="scorer-input"
            value={places.regions}
            onChange={(event) => setPlaces({ ...places, regions: event.target.value })}
            placeholder="Punjab, Sindh"
          />
        </label>
        <label>
          <span className="office-label">Cities (blank = all)</span>
          <input
            className="scorer-input"
            value={places.cities}
            onChange={(event) => setPlaces({ ...places, cities: event.target.value })}
            placeholder="Lahore, Karachi"
          />
        </label>
        <label>
          <span className="office-label">How often (1–10)</span>
          <input
            type="number"
            min={1}
            max={10}
            className="scorer-input"
            value={draft.weight}
            onChange={(event) =>
              set("weight", Math.max(1, Math.min(10, Number(event.target.value) || 1)))
            }
          />
        </label>
      </div>
      <fieldset>
        <legend className="office-label">Show on</legend>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(surfaceLabels) as PromoSurface[]).map((value) => {
            const on = draft.surfaces.includes(value);
            return (
              <button
                key={value}
                type="button"
                className="office-choice"
                aria-pressed={on}
                onClick={() =>
                  set(
                    "surfaces",
                    on
                      ? draft.surfaces.filter((item) => item !== value)
                      : [...draft.surfaces, value],
                  )
                }
              >
                {surfaceLabels[value]}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="flex justify-end gap-2">
        <button type="button" className="action-secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="action-primary" disabled={busy || locked}>
          {busy && <LoaderCircle className="size-4 animate-spin" />} Save campaign
        </button>
      </div>
    </form>
  );
}

function Payouts() {
  const [period, setPeriod] = useState<EarningsPeriod>("lastMonth");
  const [search, setSearch] = useState("");
  const [currency, setCurrency] = useState("");
  const [attempt, setAttempt] = useState(0);
  const { from, to } = periodRange(period);
  const scope = `${from}:${to}:${attempt}`;
  const [result, setResult] = useState<{
    scope: string;
    rows: PayoutRow[] | null;
    error: string;
  } | null>(null);
  useEffect(() => {
    let active = true;
    loadPayouts(from, to)
      .then((rows) => {
        if (active) setResult({ scope, rows, error: "" });
      })
      .catch((reason) => {
        if (active) setResult({ scope, rows: null, error: friendly(reason) });
      });
    return () => {
      active = false;
    };
  }, [from, to, scope]);
  const current = result?.scope === scope ? result : null;
  const rows = current?.rows ?? null;
  const filtered = filterPayoutEstimates(rows ?? [], search, currency);
  const codes = [...new Set((rows ?? []).map((row) => row.currency))].sort();
  return (
    <section className="office-card space-y-4" aria-busy={!current}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3>Club payout estimates</h3>
          <p className="office-meta">
            Campaign price × the club's share of recorded plays × its revenue share at the time.
            These are estimates, not approved or settled payments.
          </p>
          <p className="office-meta mt-1">
            {from} to {to} · UTC
          </p>
        </div>
        <button
          type="button"
          className="action-secondary min-h-11"
          onClick={() => setAttempt((value) => value + 1)}
          disabled={!current}
        >
          Refresh estimates
        </button>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Reporting period">
        {(
          [
            ["month", "This month"],
            ["lastMonth", "Last month"],
            ["year", "This year"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className="office-choice min-h-11"
            aria-pressed={period === value}
            onClick={() => {
              setPeriod(value);
              setCurrency("");
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {!current ? (
        <p className="office-meta flex items-center gap-2" role="status">
          <LoaderCircle className="size-4 animate-spin" /> Loading payout estimates…
        </p>
      ) : current.error ? (
        <p role="alert" className="rounded-lg border border-amber-300/30 p-3 text-sm">
          Payout estimates could not be verified. Refresh to try again. {current.error}
        </p>
      ) : rows && rows.length === 0 ? (
        <p className="office-meta">No club plays returned for this period.</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="office-label">Search organisation</span>
              <input
                type="search"
                className="scorer-input min-h-11"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="office-label">Currency</span>
              <select
                className="scorer-input min-h-11"
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
              >
                <option value="">All currencies</option>
                {codes.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
                {currency && !codes.includes(currency) && (
                  <option value={currency}>{currency} (unavailable)</option>
                )}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="office-meta" role="status">
              Showing {filtered.length} of {rows?.length ?? 0} loaded estimates.
            </p>
            <button
              type="button"
              className="action-secondary min-h-11"
              disabled={!filtered.length}
              onClick={() =>
                downloadCsv(
                  `criclume-payout-estimates-${from}-${to}.csv`,
                  payoutEstimatesCsv(filtered, from, to),
                )
              }
            >
              <Download className="size-4" aria-hidden="true" /> Export filtered estimates
            </button>
          </div>
          {filtered.length === 0 ? (
            <p className="office-meta">No loaded estimates match these filters.</p>
          ) : (
            <ul className="divide-y divide-border">
              {filtered.map((row) => (
                <li
                  key={`${row.organisation_id}-${row.currency}`}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-semibold">{row.organisation_name}</p>
                    <p className="office-meta">{row.plays.toLocaleString()} recorded plays</p>
                  </div>
                  <strong>{formatMoney(row.estimated_earnings, row.currency)}</strong>
                </li>
              ))}
            </ul>
          )}
          <p className="office-meta">
            Financial information is private. Exports cover loaded records only and do not
            constitute payment instructions, verified impression counts or a reconciled ledger.
          </p>
        </>
      )}
    </section>
  );
}

function Plans() {
  const [rows, setRows] = useState<ClubPlanRow[] | null>(null);
  const [search, setSearch] = useState("");
  const [planFilter, setPlanFilter] = useState<StaffPlanFilter>("all");
  const [kind, setKind] = useState("all");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(true);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const active = useRef(false);
  const generation = useRef(0);
  const ready = useRef(false);
  const reload = useCallback(async (): Promise<ClubPlanRow[] | null> => {
    const request = ++generation.current;
    const current = () => active.current && request === generation.current;
    ready.current = false;
    setRefreshing(true);
    try {
      const next = await loadClubPlans();
      if (!current()) return null;
      setRows(next);
      setError("");
      ready.current = true;
      return next;
    } catch (reason) {
      if (current()) {
        setRows(null);
        setError(friendly(reason));
      }
      return null;
    } finally {
      if (current()) setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    active.current = true;
    void reload();
    return () => {
      active.current = false;
      generation.current += 1;
      ready.current = false;
    };
  }, [reload]);

  const change = async (row: ClubPlanRow, plan: ClubPlanRow["plan"], video: boolean) => {
    if (lock.current || !ready.current || !active.current) return;
    const next = staffPlanChange(plan, video);
    if (
      !window.confirm(
        `Change ${row.organisation_name} to ${next.plan}, video ${next.video ? "on" : "off"}? This changes recorded plan access, not payment confirmation.`,
      )
    )
      return;
    lock.current = true;
    setBusy(true);
    try {
      await setClubPlan(row.organisation_id, next.plan, next.video);
      if (!active.current) return;
      const updated = await reload();
      if (!active.current) return;
      if (updated && confirmedStaffPlan(updated, row.organisation_id, next)) {
        toast.success("Recorded plan allocation confirmed.");
      } else {
        toast.error("Plan change could not be confirmed. Review the refreshed allocation.");
      }
    } catch (reason) {
      if (active.current) {
        toast.error(friendly(reason));
        await reload();
      }
    } finally {
      lock.current = false;
      if (active.current) setBusy(false);
    }
  };
  const disabled = busy || refreshing || Boolean(error);
  const summary = rows && !refreshing ? staffPlanOverview(rows) : null;
  const filtered = rows ? filterStaffOrganisations(rows, search, planFilter, kind) : [];
  const kinds = [...new Set((rows ?? []).map((row) => row.kind))].sort();

  return (
    <section className="office-card space-y-4" aria-busy={busy || refreshing}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3>Organisation plan register</h3>
          <p className="office-meta">
            Recorded plan allocations determine ad revenue share. They do not verify payment.
          </p>
        </div>
        <button
          type="button"
          disabled={busy || refreshing}
          className="action-secondary min-h-11"
          onClick={() => void reload()}
        >
          {refreshing ? "Refreshing…" : "Refresh register"}
        </button>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-amber-300/30 p-3 text-sm text-amber-200"
        >
          Register could not be verified. Refresh before changing a plan. {error}
        </p>
      )}
      {summary && (
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
          {[
            ["Organisations loaded", summary.organisations],
            ["Starter", summary.starter],
            ["Club", summary.club],
            ["League", summary.league],
            ["Video add-on", summary.video],
          ].map(([label, count]) => (
            <div key={label} className="office-stat">
              <span className="office-label">{label}</span>
              <strong className="tabular-nums">{count}</strong>
            </div>
          ))}
        </div>
      )}
      {rows && (
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="office-label">Find an organisation</span>
            <input
              type="search"
              className="scorer-input min-h-11"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <label className="block">
            <span className="office-label">Plan</span>
            <select
              className="scorer-input min-h-11"
              value={planFilter}
              onChange={(event) => setPlanFilter(event.target.value as StaffPlanFilter)}
            >
              <option value="all">All plans</option>
              <option value="starter">Starter</option>
              <option value="club">Club</option>
              <option value="league">League</option>
            </select>
          </label>
          <label className="block">
            <span className="office-label">Organisation type</span>
            <select
              className="scorer-input min-h-11"
              value={kind}
              onChange={(event) => setKind(event.target.value)}
            >
              <option value="all">All types</option>
              {kinds.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {!rows && !error ? (
        <p className="office-meta flex items-center gap-2">
          <LoaderCircle className="size-4 animate-spin" /> Loading…
        </p>
      ) : rows && filtered.length === 0 ? (
        <p className="office-meta">No loaded organisations match these filters.</p>
      ) : (
        <ul className="space-y-2">
          {filtered.map((row) => (
            <li key={row.organisation_id} className="office-row">
              <div className="min-w-0">
                <p className="font-semibold">{row.organisation_name}</p>
                <p className="office-meta">
                  {row.kind} · {row.status} · configured share{" "}
                  {adRevenueSharePercent(row.plan, { videoAddon: row.video_addon })}%
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  aria-label={`Plan for ${row.organisation_name}`}
                  className="scorer-input !h-11 !w-auto"
                  disabled={disabled}
                  value={row.plan}
                  onChange={(event) =>
                    void change(row, event.target.value as ClubPlanRow["plan"], row.video_addon)
                  }
                >
                  <option value="starter">Free</option>
                  <option value="club">Club</option>
                  <option value="league">League</option>
                </select>
                <button
                  type="button"
                  className="office-choice min-h-11"
                  aria-pressed={row.video_addon}
                  disabled={disabled || row.plan === "starter"}
                  onClick={() => void change(row, row.plan, !row.video_addon)}
                >
                  Video add-on
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {rows && (
        <p className="office-meta" role="status">
          Showing {filtered.length} of {rows.length} loaded organisations.
        </p>
      )}
    </section>
  );
}

const domainStatusOrder: DomainStatus[] = ["requested", "setting_up", "live", "paused", "declined"];

/**
 * League-plan clubs asking to run their website on their own domain. Staff first connect the
 * domain to CricLume's hosting (Project Settings → Domains), copy the records it shows here for
 * the club, then mark it live once hosting reports the domain active.
 */
function ClubDomains() {
  const [rows, setRows] = useState<StaffDomainRow[] | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StaffDomainFilter>("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const active = useRef(false);
  const generation = useRef(0);
  const lock = useRef(false);
  const ready = useRef(false);

  const reload = useCallback(async (): Promise<StaffDomainRow[] | null> => {
    const request = ++generation.current;
    const current = () => active.current && generation.current === request;
    ready.current = false;
    setLoading(true);
    try {
      const next = await staffDomainCloud.list();
      if (!current()) return null;
      setRows(next);
      setError("");
      ready.current = true;
      return next;
    } catch {
      if (current()) {
        setRows(null);
        setError("Domain requests could not be verified. Refresh before making changes.");
      }
      return null;
    } finally {
      if (current()) setLoading(false);
    }
  }, []);
  useEffect(() => {
    active.current = true;
    void reload();
    return () => {
      active.current = false;
      generation.current += 1;
      ready.current = false;
    };
  }, [reload]);

  const save = async (row: StaffDomainRow, patch: StaffDomainPatch): Promise<boolean> => {
    if (!active.current || lock.current || !ready.current) return false;
    if (patch.status === "live") {
      const problem = domainLiveProblem(row);
      if (problem) {
        toast.error(problem);
        return false;
      }
      if (
        !window.confirm(
          `Mark ${row.hostname} live only if you have independently checked hosting, DNS and HTTPS. Confirm the recorded status?`,
        )
      )
        return false;
    }
    lock.current = true;
    setSaving(true);
    try {
      await staffDomainCloud.update(row.id, patch);
      if (!active.current) return false;
      const next = await reload();
      if (!active.current) return false;
      const saved = next?.find((item) => item.id === row.id);
      if (!saved || !domainPatchMatches(saved, row.id, patch)) {
        toast.error("The requested changes could not be confirmed. Review the refreshed record.");
        return false;
      }
      toast.success("Recorded domain changes confirmed.");
      return true;
    } catch (reason) {
      if (active.current) {
        toast.error(friendly(reason));
        await reload();
      }
      return false;
    } finally {
      lock.current = false;
      if (active.current) setSaving(false);
    }
  };

  const summary = rows ? staffDomainSummary(rows) : null;
  const filtered = filterStaffDomains(rows ?? [], search, filter);
  const disabled = loading || saving || Boolean(error);
  return (
    <section className="office-card space-y-4" aria-busy={loading || saving}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3>Club website addresses</h3>
          <p className="office-meta">
            Review custom domains and CricLume addresses. Confirm hosting, DNS and HTTPS
            independently before recording a live status.
          </p>
        </div>
        <button
          type="button"
          className="action-secondary min-h-11"
          disabled={loading || saving}
          onClick={() => void reload()}
        >
          Refresh register
        </button>
      </div>
      {summary && (
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {[
            ["Requests loaded", summary.loaded],
            ["Needs review", summary.review],
            ["Recorded live", summary.live],
            ["Plan/site prerequisites missing", summary.blocked],
          ].map(([label, count]) => (
            <div key={label} className="office-stat">
              <span className="office-label">{label}</span>
              <strong className="tabular-nums">{count}</strong>
            </div>
          ))}
        </div>
      )}
      {rows && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="office-label">Find club or hostname</span>
            <input
              type="search"
              className="scorer-input min-h-11"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <label className="block">
            <span className="office-label">Review queue</span>
            <select
              className="scorer-input min-h-11"
              value={filter}
              onChange={(event) => setFilter(event.target.value as StaffDomainFilter)}
            >
              <option value="all">All requests</option>
              <option value="review">Needs review</option>
              {domainStatusOrder.map((status) => (
                <option key={status} value={status}>
                  {domainStatusLabels[status]}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {error ? (
        <p role="alert" className="office-meta">
          {error}
        </p>
      ) : !rows ? (
        <p className="office-meta flex items-center gap-2" role="status">
          <LoaderCircle className="size-4 animate-spin" /> Loading domain requests…
        </p>
      ) : (
        <>
          <p className="office-meta" role="status">
            Showing {filtered.length} of {rows.length} loaded requests. Recorded status is not
            independent DNS verification.
          </p>
          {filtered.length === 0 ? (
            <p className="office-meta">No loaded requests match these filters.</p>
          ) : (
            <ul className="space-y-3">
              {filtered.map((row) => (
                <DomainRequest
                  key={JSON.stringify([
                    row.id,
                    row.status,
                    row.dns_a_target,
                    row.dns_txt_value,
                    row.staff_note,
                  ])}
                  row={row}
                  disabled={disabled}
                  onSave={(patch) => save(row, patch)}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function DomainRequest({
  row,
  disabled,
  onSave,
}: {
  row: StaffDomainRow;
  disabled: boolean;
  onSave: (patch: StaffDomainPatch) => Promise<boolean>;
}) {
  const [status, setStatus] = useState<DomainStatus>(row.status as DomainStatus);
  const [aTarget, setATarget] = useState(row.dns_a_target ?? "");
  const [records, setRecords] = useState(row.dns_txt_value ?? "");
  const [note, setNote] = useState(row.staff_note ?? "");
  const liveProblem = status === "live" ? domainLiveProblem(row) : null;
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (disabled || liveProblem) return;
    await onSave({ status, aTarget, records, note });
  };
  return (
    <li className="office-row !block space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {row.hostname}
            <span className="office-pill">
              {row.kind === "criclume" ? "Free CricLume address" : "Own domain"}
            </span>
          </p>
          <p className="office-meta">
            {row.organisation_name} · /club/{row.site_slug} ·{" "}
            {row.site_published ? "site published" : "site not published"}
            {row.plan_allowed ? "" : " · not on League plan"}
          </p>
        </div>
        <span
          className={`office-pill ${row.status === "live" ? "office-pill-good" : row.status === "declined" || row.status === "paused" ? "office-pill-bad" : "office-pill-warn"}`}
        >
          {domainStatusLabels[row.status as DomainStatus]}
        </span>
      </div>
      <form
        className="grid gap-2 md:grid-cols-[10rem_12rem_1fr]"
        onSubmit={(event) => void save(event)}
      >
        <label className="grid gap-1 text-xs font-semibold">
          Status
          <select
            className="scorer-input !h-10"
            value={status}
            disabled={disabled}
            onChange={(e) => setStatus(e.target.value as DomainStatus)}
          >
            {domainStatusOrder.map((value) => (
              <option key={value} value={value}>
                {domainStatusLabels[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold">
          Address (A record)
          <input
            className="scorer-input !h-10"
            value={aTarget}
            disabled={disabled}
            onChange={(e) => setATarget(e.target.value)}
            placeholder="IP from hosting"
          />
        </label>
        <label className="grid gap-1 text-xs font-semibold">
          Note for the club
          <input
            className="scorer-input !h-10"
            value={note}
            disabled={disabled}
            maxLength={300}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <label className="grid gap-1 text-xs font-semibold md:col-span-3">
          Extra records (one per line)
          <textarea
            className="scorer-input min-h-20 py-2 font-mono text-xs"
            value={records}
            disabled={disabled}
            onChange={(e) => setRecords(e.target.value)}
            placeholder={"TXT _lovable lovable_verify=…\nTXT _lovable.www lovable_verify=…"}
          />
        </label>
        {row.kind === "criclume" &&
          criclumeStaffRecords(row.hostname, aTarget, records).length > 0 && (
            <div className="md:col-span-3 rounded-xl border border-border p-3 text-xs">
              <p className="mb-2 font-semibold">Add in criclume.com DNS</p>
              <ul className="space-y-1 font-mono">
                {criclumeStaffRecords(row.hostname, aTarget, records).map((record) => (
                  <li key={`${record.type}-${record.name}-${record.value}`}>
                    {record.type} {record.name} → {record.value}
                  </li>
                ))}
              </ul>
            </div>
          )}
        <div className="space-y-2 md:col-span-3">
          {liveProblem && (
            <p className="office-meta" role="alert">
              {liveProblem}
            </p>
          )}
          <button
            type="submit"
            className="action-primary min-h-11"
            disabled={disabled || Boolean(liveProblem)}
          >
            <Globe className="size-4" aria-hidden="true" /> Save recorded status
          </button>
        </div>
      </form>
    </li>
  );
}
