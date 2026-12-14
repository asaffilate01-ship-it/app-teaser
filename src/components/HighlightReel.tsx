import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Film, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { getCloudClient, isCloudConfigured } from "@/lib/cloud";
import {
  privateReplayDeadline,
  privateReplaySelectionCurrent,
  replaySeekPosition,
  type CameraClip,
} from "@/lib/camera-review";
import { loadClipOffsets, loadReelPlayerNames, signedRoomClipUrl } from "@/lib/camera-review-cloud";
import {
  buildHighlightReel,
  curatedReel,
  reelMomentKey,
  reelLength,
  type ReelDelivery,
  type ReelKind,
} from "@/lib/highlight-reel";

interface DeviceLabel {
  id: string;
  label: string;
  angle: string;
}

const kinds: Array<{ id: ReelKind; label: string }> = [
  { id: "boundaries", label: "Boundaries" },
  { id: "sixes", label: "Sixes" },
  { id: "wickets", label: "Wickets" },
  { id: "player", label: "Player reel" },
  { id: "review", label: "Coach selection" },
];

/** Plays an automatic reel of fours, sixes, wickets or one player's moments, cut from the room's recordings. */
export function HighlightReel({
  roomId,
  clips,
  deliveries,
  devices,
}: {
  roomId: string;
  clips: CameraClip[];
  deliveries: ReelDelivery[];
  devices: DeviceLabel[];
}) {
  const video = useRef<HTMLVideoElement>(null);
  const requestRef = useRef(0);
  const openingLock = useRef(false);
  const [kind, setKind] = useState<ReelKind>("boundaries");
  const [playerId, setPlayerId] = useState("");
  const [angle, setAngle] = useState("");
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [offsets, setOffsets] = useState<Record<string, number>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(-1);
  const [preview, setPreview] = useState<{
    url: string;
    clip: CameraClip;
    deadline: number;
    momentKey: string;
  } | null>(null);
  const [opening, setOpening] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void loadClipOffsets(
      roomId,
      clips.map((clip) => clip.id),
    )
      .then((value) => {
        if (active) setOffsets(value);
      })
      .catch(() => {
        if (active) setOffsets({});
      });
    return () => {
      active = false;
    };
  }, [roomId, clips]);

  const playerIds = useMemo(() => {
    const ids = new Set<string>();
    for (const ball of deliveries) {
      if (ball.striker_id) ids.add(ball.striker_id);
      if (ball.bowler_id) ids.add(ball.bowler_id);
    }
    return [...ids];
  }, [deliveries]);

  useEffect(() => {
    let active = true;
    void loadReelPlayerNames(playerIds)
      .then((value) => {
        if (active) setNames(value);
      })
      .catch(() => {
        if (active) setNames({});
      });
    return () => {
      active = false;
    };
  }, [playerIds]);

  const candidates = useMemo(
    () =>
      buildHighlightReel({
        clips,
        deliveries,
        kind,
        playerId: playerId || null,
        offsets,
        preferDeviceId: angle || null,
        nowMs: Date.now(),
      }),
    [clips, deliveries, kind, playerId, offsets, angle],
  );
  const curated = useMemo(
    () => curatedReel(candidates, clips, selectedKeys),
    [candidates, clips, selectedKeys],
  );
  const reel = kind === "review" ? curated.items : candidates;

  const closeReel = useCallback(() => {
    requestRef.current += 1;
    openingLock.current = false;
    video.current?.pause();
    setIndex(-1);
    setPreview(null);
    setPlaying(false);
    setOpening(false);
  }, []);

  useEffect(() => {
    if (!isCloudConfigured()) return;
    const subscription = getCloudClient().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" || event === "SIGNED_IN" || event === "USER_UPDATED") {
        closeReel();
        setSelectedKeys([]);
        setNames({});
      }
    });
    return () => subscription.data.subscription.unsubscribe();
  }, [closeReel]);

  // A new selection or refreshed library invalidates playback and pending URL requests.
  useEffect(() => {
    closeReel();
    return () => {
      requestRef.current += 1;
    };
  }, [reel, roomId, closeReel]);

  const current = index >= 0 ? reel[index] : undefined;
  const currentClip = clips.find((clip) => clip.id === current?.clipId);
  const source =
    preview &&
    current &&
    currentClip &&
    preview.momentKey === reelMomentKey(current, currentClip) &&
    privateReplaySelectionCurrent([preview.clip], [currentClip], preview.deadline, Date.now())
      ? preview.url
      : "";

  useEffect(() => {
    if (!preview) return;
    const expire = () => {
      if (Date.now() < preview.deadline) return;
      closeReel();
      setError("Private reel preview expired. Open the moment again to review access.");
    };
    const timer = window.setTimeout(expire, Math.max(0, preview.deadline - Date.now()));
    document.addEventListener("visibilitychange", expire);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", expire);
    };
  }, [preview, closeReel]);

  const goTo = useCallback(
    async (next: number) => {
      if (openingLock.current) return;
      const item = reel[next];
      if (!item) {
        closeReel();
        return;
      }
      const clip = clips.find((candidate) => candidate.id === item.clipId);
      const deadline = clip ? privateReplayDeadline(clip, Date.now()) : null;
      if (!clip || deadline === null) {
        closeReel();
        setError("This recording is no longer eligible for private review.");
        return;
      }
      closeReel();
      const request = ++requestRef.current;
      openingLock.current = true;
      setOpening(true);
      setError("");
      try {
        // Authorise each moment against its current clip and account. Never reuse private URLs.
        const client = getCloudClient();
        const auth = await client.auth.getUser();
        if (request !== requestRef.current) return;
        if (auth.error || !auth.data.user) throw new Error("Sign in to review this moment.");
        const url = await signedRoomClipUrl(clip);
        const after = await client.auth.getUser();
        if (request !== requestRef.current) return;
        if (after.error || after.data.user?.id !== auth.data.user.id)
          throw new Error("Account changed. Refresh the recording library.");
        if (deadline <= Date.now()) throw new Error("Preview expired. Open the moment again.");
        setIndex(next);
        setPreview({ url, clip, deadline, momentKey: reelMomentKey(item, clip) });
      } catch (reason) {
        if (request !== requestRef.current) return;
        setError(reason instanceof Error ? reason.message : "This clip could not be played.");
      } finally {
        if (request === requestRef.current) {
          openingLock.current = false;
          setOpening(false);
        }
      }
    },
    [clips, reel, closeReel],
  );

  useEffect(() => {
    const player = video.current;
    if (!player || !current || !source) return;
    const request = requestRef.current;
    const start = () => {
      const target = replaySeekPosition(current.startSeconds, player.duration);
      if (target === null || current.startSeconds >= player.duration) {
        closeReel();
        setError("This moment falls outside the playable recording.");
        return;
      }
      player.currentTime = target;
      void player.play().catch(() => {
        if (request === requestRef.current) setError("Playback was blocked. Press Resume.");
      });
    };
    const advance = () => {
      if (request !== requestRef.current || openingLock.current) return;
      player.pause();
      void goTo(index + 1);
    };
    const tick = () => {
      if (player.currentTime >= current.endSeconds) advance();
    };
    player.addEventListener("loadedmetadata", start);
    player.addEventListener("timeupdate", tick);
    player.addEventListener("ended", advance);
    if (player.readyState >= 1) start();
    return () => {
      player.removeEventListener("loadedmetadata", start);
      player.removeEventListener("timeupdate", tick);
      player.removeEventListener("ended", advance);
    };
  }, [source, current, index, goTo, closeReel]);

  const toggle = () => {
    if (openingLock.current) return;
    const player = video.current;
    if (!source || index < 0) return void goTo(Math.max(0, index));
    if (!player) return;
    if (player.paused) {
      const request = requestRef.current;
      void player.play().catch(() => {
        if (request === requestRef.current) setError("Playback was blocked. Press Resume.");
      });
    } else {
      player.pause();
    }
  };

  const deviceName = (id: string) =>
    devices.find((item) => item.id === id)?.label ?? "Camera " + id.slice(0, 6);
  const seconds = reelLength(reel);

  return (
    <section aria-label="Automatic highlight reels" className="reel-panel">
      <header className="reel-head">
        <div>
          <h3>
            <Film className="size-5" aria-hidden="true" /> Highlight reels
          </h3>
          <p>
            Built automatically from the scorer’s balls and your recordings — 5 seconds before and
            after each moment.
          </p>
        </div>
        <span className="hero-chip">
          {reel.length} clips · {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </span>
      </header>

      <div className="reel-controls">
        <div className="reel-kinds" role="radiogroup" aria-label="Reel type">
          {kinds.map((item) => (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={kind === item.id}
              className={kind === item.id ? "is-active" : ""}
              onClick={() => {
                closeReel();
                setSelectedKeys([]);
                setKind(item.id);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        {kind === "player" && (
          <label>
            Player
            <select
              value={playerId}
              onChange={(event) => {
                closeReel();
                setPlayerId(event.target.value);
              }}
            >
              <option value="">Choose a player</option>
              {playerIds
                .map((id) => ({ id, name: names[id] ?? "Player " + id.slice(0, 4) }))
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </select>
          </label>
        )}
        <label>
          Preferred angle
          <select
            value={angle}
            onChange={(event) => {
              closeReel();
              setSelectedKeys([]);
              setAngle(event.target.value);
            }}
          >
            <option value="">Any camera</option>
            {devices.map((device) => (
              <option key={device.id} value={device.id}>
                {device.label} · {device.angle.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
      </div>

      {kind === "review" && (
        <section className="mb-4 space-y-3 rounded-xl border border-border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-semibold">Choose moments for private coaching</h4>
            <button
              type="button"
              className="action-secondary min-h-11"
              disabled={selectedKeys.length === 0}
              onClick={() => {
                closeReel();
                setSelectedKeys([]);
              }}
            >
              Clear selection
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            Up to 40 recorded moments in the loaded window, including ordinary balls. Choose
            an earlier or narrower recording window to see other deliveries. Nothing is saved
            or published.
          </p>
          <p role="status" className="text-sm font-semibold">
            {curated.selected} selected
            {curated.missing > 0
              ? " · Some moments changed or are unavailable. Clear and choose again."
              : ""}
          </p>
          <div className="grid max-h-80 gap-2 overflow-y-auto sm:grid-cols-2">
            {candidates.map((item) => {
              const clip = clips.find((entry) => entry.id === item.clipId);
              if (!clip) return null;
              const key = reelMomentKey(item, clip);
              return (
                <label
                  key={item.deliveryId}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border p-3 text-sm"
                >
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-primary"
                    checked={selectedKeys.includes(key)}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      closeReel();
                      setSelectedKeys((previous) =>
                        checked ? [...new Set([...previous, key])] : previous.filter((id) => id !== key),
                      );
                    }}
                  />
                  <span className="min-w-0 break-words">
                    {item.label} · {deviceName(item.deviceId)}
                  </span>
                </label>
              );
            })}
          </div>
          {candidates.length === 0 && (
            <p className="text-sm text-muted-foreground">No reviewable delivery moments in this window.</p>
          )}
        </section>
      )}

      <div className="reel-body">
        <div className="reel-stage">
          {source ? (
            <video
              key={preview?.momentKey}
              ref={video}
              src={source}
              playsInline
              muted={false}
              controls={false}
              preload="metadata"
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onError={() => {
                closeReel();
                setError("Private video could not play. Reopen this moment.");
              }}
            />
          ) : (
            <div className="reel-empty">
              <Film className="size-9" aria-hidden="true" />
              {reel.length === 0
                ? kind === "player" && !playerId
                  ? "Choose a player to build their reel."
                  : kind === "review"
                    ? "Select current moments above to prepare a private reel."
                    : "No recorded moments match yet. Record with a camera while scoring to fill this reel."
                : "Press play to watch the reel."}
            </div>
          )}
          {current && (
            <div className={`reel-caption is-${current.tone}`}>
              <strong>{current.label}</strong>
              <span>
                {index + 1}/{reel.length} · {deviceName(current.deviceId)}
              </span>
            </div>
          )}
          <div className="reel-transport">
            <button
              type="button"
              aria-label="Previous clip"
              disabled={opening || index <= 0}
              onClick={() => void goTo(index - 1)}
            >
              <SkipBack className="size-4" />
            </button>
            <button
              type="button"
              className="action-primary"
              disabled={opening || reel.length === 0}
              onClick={toggle}
            >
              {playing ? <Pause className="size-4" /> : <Play className="size-4" />}{" "}
              {opening ? "Opening…" : playing ? "Pause" : index < 0 ? "Play reel" : "Resume"}
            </button>
            <button
              type="button"
              aria-label="Next clip"
              disabled={opening || index < 0 || index >= reel.length - 1}
              onClick={() => void goTo(index + 1)}
            >
              <SkipForward className="size-4" />
            </button>
          </div>
          {(preview || opening) && (
            <button type="button" className="action-secondary mt-2" onClick={closeReel}>
              Close private reel
            </button>
          )}
        </div>
        <ol className="reel-list" aria-label="Clips in this reel">
          {reel.map((item, position) => (
            <li key={item.deliveryId}>
              <button
                type="button"
                disabled={opening}
                aria-current={position === index}
                className={`is-${item.tone}`}
                onClick={() => void goTo(position)}
              >
                <span>{item.label}</span>
                <small>{deviceName(item.deviceId)}</small>
              </button>
            </li>
          ))}
        </ol>
      </div>
      {error && (
        <p role="alert" className="reel-error">
          {error}
        </p>
      )}
      <p className="reel-note">
        Cuts use each camera’s clock plus any timing correction saved below, so check a clip if it
        starts early or late. Player reels show recorded wicket events, not verified individual
        wicket attribution. Reels stay private to your club staff.
      </p>
    </section>
  );
}
