import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, Trash2 } from "lucide-react";
import { getCloudClient } from "@/lib/cloud";
import { slotArtwork, type PromoSlot } from "@/lib/promo-targeting";
import {
  clubPromoDraftError,
  clubPromoMediaKinds,
  confirmedClubPromoWrite,
  filterClubPromos,
  type ClubPromoStatus,
} from "@/lib/club-promo-admin";
import { requireDashboardCount } from "@/lib/dashboard-load";
import { Empty, OfficeCard, OfficeField, Pill, type OfficeProps } from "./ui";

const managerRoles = new Set(["owner", "club_admin", "league_admin"]);

interface ClubPromo {
  id: string;
  sponsor: string;
  slot: PromoSlot;
  media_path: string;
  media_kind: string;
  duration_seconds: number;
  click_url: string | null;
  active: boolean;
}

/** The club's own sponsor adverts: they run on the club's screens whenever no paid CricLume advert is booked. */
export function ClubPromosPanel({
  organisationId,
  role,
}: Pick<OfficeProps, "organisationId" | "role">) {
  if (!managerRoles.has(role)) return null;
  return <ScopedClubPromos key={`${organisationId}:${role}`} organisationId={organisationId} />;
}

function ScopedClubPromos({ organisationId }: { organisationId: string }) {
  const [rows, setRows] = useState<ClubPromo[] | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [previewWarning, setPreviewWarning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [sponsor, setSponsor] = useState("");
  const [slot, setSlot] = useState<PromoSlot>("top");
  const [seconds, setSeconds] = useState(10);
  const [link, setLink] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileVersion, setFileVersion] = useState(0);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ClubPromoStatus>("all");
  const [slotFilter, setSlotFilter] = useState<"all" | PromoSlot>("all");
  const mounted = useRef(false);
  const generation = useRef(0);
  const lock = useRef(false);
  const ready = useRef(false);

  const reload = useCallback(async () => {
    const request = ++generation.current;
    const current = () => mounted.current && request === generation.current;
    ready.current = false;
    setLoading(true);
    try {
      const client = getCloudClient();
      const result = await client
        .from("club_promos")
        .select("id, sponsor, slot, media_path, media_kind, duration_seconds, click_url, active", {
          count: "exact",
        })
        .eq("organisation_id", organisationId)
        .order("created_at", { ascending: false })
        .order("id");
      const count = requireDashboardCount(result);
      if (!Array.isArray(result.data) || result.data.length !== count)
        throw new Error("Sponsor inventory is incomplete.");
      const list = result.data as ClubPromo[];
      const map: Record<string, string> = {};
      let unavailable = false;
      if (list.length) {
        try {
          const { data: signed, error: failure } = await client.storage
            .from("club-promo-media")
            .createSignedUrls(
              list.map((row) => row.media_path),
              3600,
            );
          for (const item of signed ?? [])
            if (item.path && item.signedUrl) map[item.path] = item.signedUrl;
          unavailable = Boolean(failure) || list.some((row) => !map[row.media_path]);
        } catch {
          unavailable = true;
        }
      }
      if (!current()) return;
      setRows(list);
      setPreviews(map);
      setPreviewWarning(unavailable);
      setError("");
      ready.current = true;
    } catch {
      if (current()) {
        setRows(null);
        setPreviews({});
        setError("Your club adverts could not be verified. Refresh before making changes.");
      }
    } finally {
      if (current()) setLoading(false);
    }
  }, [organisationId]);

  useEffect(() => {
    mounted.current = true;
    void reload();
    return () => {
      mounted.current = false;
      generation.current += 1;
      ready.current = false;
    };
  }, [reload]);

  const run = async (action: () => Promise<string>) => {
    if (lock.current || !ready.current || !mounted.current) return;
    lock.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const outcome = await action();
      if (mounted.current) setMessage(outcome);
    } catch {
      if (mounted.current)
        setMessage("The change could not be confirmed. Check the refreshed list before retrying.");
    } finally {
      if (mounted.current) await reload();
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const add = async () => {
    if (!ready.current || lock.current) return;
    const failure = clubPromoDraftError({ sponsor, slot, seconds, link, file });
    if (failure) return setMessage(failure);
    if (!file) return;
    const kind = clubPromoMediaKinds[file.type];
    if (!kind) return;
    const selected = file;
    await run(async () => {
      const client = getCloudClient();
      const id = crypto.randomUUID();
      const extension =
        (selected.name.split(".").pop() ?? "bin").toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
      const path = `${organisationId}/${slot}-${id}.${extension}`;
      const upload = await client.storage
        .from("club-promo-media")
        .upload(path, selected, { contentType: selected.type, upsert: false });
      if (upload.error) throw upload.error;
      if (!mounted.current) throw new Error("Workspace changed during upload.");
      const { data, error } = await client
        .from("club_promos")
        .insert({
          id,
          organisation_id: organisationId,
          sponsor: sponsor.trim(),
          slot,
          media_path: path,
          media_kind: kind,
          duration_seconds: seconds,
          alt_text: `Advert: ${sponsor.trim()}`.slice(0, 200),
          click_url: link.trim() || null,
        })
        .select("id,organisation_id")
        .maybeSingle();
      // Do not delete uploaded media on an ambiguous insert response: the row may exist.
      if (error || !confirmedClubPromoWrite(data, organisationId, { id }))
        return "Media was uploaded, but the advert could not be confirmed. Check the refreshed list before retrying.";
      if (mounted.current) {
        setSponsor("");
        setLink("");
        setFile(null);
        setFileVersion((value) => value + 1);
      }
      return "Club advert added.";
    });
  };

  const toggle = async (row: ClubPromo) => {
    await run(async () => {
      const { data, error } = await getCloudClient()
        .from("club_promos")
        .update({ active: !row.active })
        .eq("organisation_id", organisationId)
        .eq("id", row.id)
        .eq("active", row.active)
        .select("id,organisation_id,active")
        .maybeSingle();
      if (
        error ||
        !confirmedClubPromoWrite(data, organisationId, { id: row.id, active: !row.active })
      )
        throw new Error("Advert update not confirmed.");
      return row.active ? "Advert paused." : "Advert enabled.";
    });
  };

  const remove = async (row: ClubPromo) => {
    if (!ready.current || lock.current) return;
    if (!window.confirm(`Remove the advert for ${row.sponsor}?`)) return;
    await run(async () => {
      const client = getCloudClient();
      const { data, error } = await client
        .from("club_promos")
        .delete()
        .eq("organisation_id", organisationId)
        .eq("id", row.id)
        .select("id,organisation_id")
        .maybeSingle();
      if (error || !confirmedClubPromoWrite(data, organisationId, { id: row.id }))
        throw new Error("Advert deletion not confirmed.");
      if (!mounted.current) return "Advert removed; media cleanup not verified.";
      try {
        const cleanup = await client.storage.from("club-promo-media").remove([row.media_path]);
        if (cleanup.error) return "Advert removed; media cleanup could not be confirmed.";
      } catch {
        return "Advert removed; media cleanup could not be confirmed.";
      }
      return "Advert removed.";
    });
  };

  const disabled = busy || loading || Boolean(error);
  const filtered = filterClubPromos(rows ?? [], search, status, slotFilter);

  return (
    <OfficeCard
      title="Your club adverts"
      description="Add your own sponsors' banners. They run on your big screen, public scoreboard and app whenever no paid CricLume advert is booked. You keep any money you agree with your sponsors; CricLume takes nothing and pays no share on these."
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="office-meta" role="status">
          {loading
            ? "Refreshing sponsor inventory…"
            : rows
              ? `${rows.length} loaded adverts`
              : "Sponsor inventory unavailable"}
        </p>
        <button
          type="button"
          disabled={busy || loading}
          className="action-secondary min-h-11"
          onClick={() => void reload()}
        >
          Refresh adverts
        </button>
      </div>
      {error && (
        <p role="alert" className="office-meta mb-4">
          {error}
        </p>
      )}
      {previewWarning && !error && (
        <p className="office-meta mb-4">
          Some media previews could not load. Refresh to try again.
        </p>
      )}
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void add();
        }}
      >
        <OfficeField label="Sponsor name">
          <input
            className="scorer-input"
            maxLength={120}
            required
            disabled={disabled}
            placeholder="Riverside Motors"
            value={sponsor}
            onChange={(e) => setSponsor(e.target.value)}
          />
        </OfficeField>
        <OfficeField label="Banner">
          <select
            className="scorer-input"
            value={slot}
            disabled={disabled}
            onChange={(e) => setSlot(e.target.value === "side" ? "side" : "top")}
          >
            {(["top", "side"] as const).map((value) => (
              <option key={value} value={value}>
                {slotArtwork[value].label} ({slotArtwork[value].size})
              </option>
            ))}
          </select>
        </OfficeField>
        <OfficeField label="Image, GIF or MP4 (up to 50 MB)">
          <input
            className="scorer-input"
            type="file"
            key={fileVersion}
            disabled={disabled}
            accept="image/png,image/jpeg,image/gif,image/webp,video/mp4"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </OfficeField>
        <OfficeField label="Seconds on screen (images)">
          <input
            className="scorer-input"
            type="number"
            min={3}
            disabled={disabled}
            step={1}
            max={60}
            value={seconds}
            onChange={(e) => setSeconds(Number(e.target.value) || 10)}
          />
        </OfficeField>
        <OfficeField label="Link when tapped (optional)" className="sm:col-span-2">
          <input
            className="scorer-input"
            type="url"
            disabled={disabled}
            placeholder="https://"
            value={link}
            onChange={(e) => setLink(e.target.value)}
          />
        </OfficeField>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button className="action-primary" disabled={disabled}>
            {busy && <LoaderCircle className="mr-1 inline size-4 animate-spin" />}Add advert
          </button>
          {message && (
            <p className="office-meta" role="status">
              {message}
            </p>
          )}
        </div>
      </form>

      <div className="mt-4">
        {!rows && loading && (
          <p className="office-meta flex items-center gap-2">
            <LoaderCircle className="size-4 animate-spin" /> Loading…
          </p>
        )}
        {rows && rows.length === 0 && (
          <Empty>
            No club adverts yet. Until you add some, empty banners show CricLume adverts.
          </Empty>
        )}
        {rows && rows.length > 0 && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <OfficeField label="Search sponsor">
                <input
                  type="search"
                  className="scorer-input min-h-11"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </OfficeField>
              <OfficeField label="Status">
                <select
                  className="scorer-input min-h-11"
                  value={status}
                  onChange={(event) => setStatus(event.target.value as ClubPromoStatus)}
                >
                  <option value="all">All statuses</option>
                  <option value="enabled">Enabled</option>
                  <option value="paused">Paused</option>
                </select>
              </OfficeField>
              <OfficeField label="Placement">
                <select
                  className="scorer-input min-h-11"
                  value={slotFilter}
                  onChange={(event) => setSlotFilter(event.target.value as typeof slotFilter)}
                >
                  <option value="all">All banners</option>
                  <option value="top">Top</option>
                  <option value="side">Side</option>
                </select>
              </OfficeField>
            </div>
            <p className="office-meta" role="status">
              Showing {filtered.length} of {rows.length} loaded adverts.
            </p>
            {!filtered.length && <Empty>No adverts match these filters.</Empty>}
            <ul className="divide-y divide-border">
              {filtered.map((row) => {
                const preview = previews[row.media_path];
                return (
                  <li key={row.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                    <div className="h-12 w-24 flex-none overflow-hidden rounded-md border border-border bg-muted">
                      {preview &&
                        (row.media_kind === "video" ? (
                          <video
                            src={preview}
                            muted
                            playsInline
                            className="size-full object-contain"
                          />
                        ) : (
                          <img src={preview} alt="" className="size-full object-contain" />
                        ))}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{row.sponsor}</p>
                      <p className="office-meta">
                        {slotArtwork[row.slot].label} ·{" "}
                        {row.media_kind === "video" ? "Video" : `${row.duration_seconds}s`}
                      </p>
                    </div>
                    <Pill tone={row.active ? "good" : undefined}>
                      {row.active ? "Enabled" : "Paused"}
                    </Pill>
                    <button
                      type="button"
                      className="action-secondary"
                      disabled={disabled}
                      onClick={() => void toggle(row)}
                    >
                      {row.active ? "Pause" : "Enable"}
                    </button>
                    <button
                      type="button"
                      className="action-secondary"
                      disabled={disabled}
                      aria-label={`Remove ${row.sponsor}`}
                      onClick={() => void remove(row)}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </OfficeCard>
  );
}
