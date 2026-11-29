import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { lockDarkWhileMounted } from "@/lib/theme";
import {
  ArrowLeft,
  Camera,
  Check,
  CircleStop,
  Maximize2,
  Radio,
  RefreshCw,
  ShieldCheck,
  Video,
} from "lucide-react";
import { useCloudSession } from "@/hooks/use-cloud-session";
import { CameraReplayLibrary } from "@/components/CameraReplayLibrary";
import { CameraCommandConfirmations } from "@/components/CameraCommandConfirmations";
import { CameraCloudRecordingPanel } from "@/components/CameraCloudRecordingPanel";
import { Cloud } from "lucide-react";
import { directorGridClass, directorVisibleDevices } from "@/lib/camera-limits";
import { freshCameraPresence } from "@/lib/camera-command-receipts";
import { createDirectorConnections } from "@/lib/director-connections";
import { getCloudClient, isCloudConfigured, type CameraPresence } from "@/lib/cloud";
import {
  connectLiveCamera,
  type LiveCameraSession,
  type LiveConnectionState,
} from "@/lib/camera-live";

export const Route = createFileRoute("/director/$roomId")({
  head: () => ({
    meta: [
      { title: "CricLume | Live camera director" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: CameraDirector,
});

interface RoomRecord {
  id: string;
  name: string;
  status: string;
  match_id: string;
}
interface DeviceRecord {
  id: string;
  label: string;
  angle: string;
}
interface RecordingArm {
  device_id: string;
  armed: boolean;
  consent_confirmed: boolean;
}
type ViewMode = "one" | "two" | "four";

function CameraDirector() {
  const { roomId } = Route.useParams();
  const cloud = useCloudSession();
  return (
    <ScopedCameraDirector
      key={`${roomId}:${cloud.session?.user.id ?? "guest"}`}
      roomId={roomId}
      cloud={cloud}
    />
  );
}

function ScopedCameraDirector({
  roomId,
  cloud,
}: {
  roomId: string;
  cloud: ReturnType<typeof useCloudSession>;
}) {
  // Broadcast and camera screens always stay dark, whatever look the visitor picked.
  useEffect(() => lockDarkWhileMounted(), []);
  const { session, configured, loading, requestLink } = cloud;
  const [email, setEmail] = useState("");
  const [room, setRoom] = useState<RoomRecord | null>(null);
  const [authorised, setAuthorised] = useState<boolean | null>(null);
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [arms, setArms] = useState<RecordingArm[]>([]);
  const [streams, setStreams] = useState<Record<string, MediaStream>>({});
  const [states, setStates] = useState<Record<string, LiveConnectionState>>({});
  const [presence, setPresence] = useState<Record<string, CameraPresence>>({});
  const [presenceNow, setPresenceNow] = useState(() => Date.now());
  const commandLock = useRef(false);
  useEffect(() => {
    const tick = () => setPresenceNow(Date.now());
    const interval = window.setInterval(tick, 5_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const [view, setView] = useState<ViewMode>("four");
  const [focus, setFocus] = useState<string | null>(null);
  const [secondary, setSecondary] = useState<string | null>(null);
  const [soundDevice, setSoundDevice] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [cloudRecordingOpen, setCloudRecordingOpen] = useState(false);
  const [commandRefreshKey, setCommandRefreshKey] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const connections = useRef(createDirectorConnections<LiveCameraSession>()).current;
  const activeRef = useRef(false);
  const scopeRef = useRef(0);
  const refreshLock = useRef(false);
  const sessionUserId = session?.user.id;

  const applyDevices = useCallback(
    (next: DeviceRecord[], open: boolean) => {
      const ids = new Set(next.map((device) => device.id));
      const visible = open ? ids : new Set<string>();
      connections.retain([...visible]);
      setDevices(next);
      setStreams((previous) =>
        Object.fromEntries(Object.entries(previous).filter(([id]) => visible.has(id))),
      );
      setStates((previous) =>
        Object.fromEntries(Object.entries(previous).filter(([id]) => visible.has(id))),
      );
      setPresence((previous) =>
        Object.fromEntries(Object.entries(previous).filter(([id]) => ids.has(id))),
      );
      setSoundDevice((previous) => (previous && visible.has(previous) ? previous : null));
    },
    [connections],
  );

  const connectDevice = useCallback(
    async (deviceId: string) => {
      if (!activeRef.current) return;
      const attempt = connections.begin(deviceId);
      if (!attempt) return;
      const current = () => activeRef.current && connections.current(deviceId, attempt);
      const fail = (error: unknown) => {
        if (!current() || !connections.fail(deviceId, attempt)) return;
        setStreams((previous) => {
          const next = { ...previous };
          delete next[deviceId];
          return next;
        });
        setStates((previous) => ({ ...previous, [deviceId]: "failed" }));
        setMessage(error instanceof Error ? error.message : "Private camera stream failed.");
      };
      setStates((previous) => ({ ...previous, [deviceId]: "connecting" }));
      try {
        const connection = await connectLiveCamera({
          roomId,
          cameraId: deviceId,
          identity: "director:" + crypto.randomUUID(),
          mode: "director",
          onReady: (from) => {
            if (current() && from === deviceId) {
              void connections.get(deviceId)?.watch(deviceId).catch(fail);
            }
          },
          onStream: (from, stream) => {
            if (!current() || from !== deviceId) return;
            setStreams((previous) => {
              const next = { ...previous };
              if (stream) next[deviceId] = stream;
              else delete next[deviceId];
              return next;
            });
          },
          onStatus: (from, state) => {
            if (!current() || from !== deviceId) return;
            if (state === "failed") {
              fail(new Error("Live camera connection failed. Reconnect to try again."));
              return;
            }
            if (state === "disconnected") {
              setStreams((previous) => {
                const next = { ...previous };
                delete next[deviceId];
                return next;
              });
            }
            setStates((previous) => ({ ...previous, [deviceId]: state }));
          },
          onError: (error) => {
            if (current()) setMessage(error);
          },
        });
        if (!connections.attach(deviceId, attempt, connection)) return;
        await connection.watch(deviceId);
      } catch (error) {
        fail(error);
      }
    },
    [connections, roomId],
  );

  const loadRoom = useCallback(
    async (current: () => boolean) => {
      const client = getCloudClient();
      const access = await client.rpc("can_direct_camera_room", { p_room_id: roomId });
      if (access.error) throw access.error;
      if (!current()) return false;
      if (access.data !== true) {
        connections.clear();
        applyDevices([], false);
        setArms([]);
        setRoom(null);
        setAuthorised(false);
        return false;
      }
      const [roomResult, deviceResult, armResult] = await Promise.all([
        client.from("camera_rooms").select("id,name,status,match_id").eq("id", roomId).single(),
        client
          .from("camera_devices")
          .select("id,label,angle")
          .eq("room_id", roomId)
          .is("removed_at", null),
        client
          .from("camera_recording_arms")
          .select("device_id,armed,consent_confirmed")
          .eq("room_id", roomId),
      ]);
      if (roomResult.error) throw roomResult.error;
      if (deviceResult.error) throw deviceResult.error;
      if (armResult.error) throw armResult.error;
      if (!current()) return false;
      const nextRoom = roomResult.data as RoomRecord;
      const nextDevices = (deviceResult.data ?? []) as DeviceRecord[];
      setRoom(nextRoom);
      applyDevices(nextDevices, nextRoom.status === "open");
      setArms((armResult.data ?? []) as RecordingArm[]);
      setAuthorised(true);
      if (nextRoom.status === "open")
        void Promise.allSettled(nextDevices.map((device) => connectDevice(device.id)));
      return true;
    },
    [applyDevices, connectDevice, connections, roomId],
  );

  useEffect(() => {
    if (!configured || !sessionUserId) return;
    const client = getCloudClient();
    const scope = ++scopeRef.current;
    activeRef.current = true;
    refreshLock.current = false;
    setAuthorised(null);
    setRoom(null);
    setRefreshing(false);
    const current = () => activeRef.current && scopeRef.current === scope;
    let presenceChannel: ReturnType<typeof client.channel> | null = null;
    const load = async () => {
      try {
        if (!(await loadRoom(current)) || !current()) return;
        await client.realtime.setAuth();
        if (!current()) return;
        presenceChannel = client
          .channel("camera:" + roomId, { config: { private: true } })
          .on("presence", { event: "sync" }, () => {
            if (!current() || !presenceChannel) return;
            const members = Object.values(
              presenceChannel.presenceState(),
            ).flat() as unknown as CameraPresence[];
            setPresence(
              Object.fromEntries(
                members
                  .filter((member) => Boolean(member.deviceId))
                  .map((member) => [member.deviceId, member]),
              ),
            );
          })
          .subscribe();
      } catch (error) {
        if (!current()) return;
        connections.clear();
        applyDevices([], false);
        setRoom(null);
        setMessage(error instanceof Error ? error.message : "Camera room failed to load.");
      }
    };
    void load();
    return () => {
      activeRef.current = false;
      scopeRef.current += 1;
      if (presenceChannel) void client.removeChannel(presenceChannel);
      connections.clear();
    };
  }, [configured, roomId, sessionUserId, loadRoom, connections, applyDevices]);

  const refresh = async () => {
    if (refreshLock.current || !activeRef.current || commandLock.current) return;
    refreshLock.current = true;
    setRefreshing(true);
    setMessage("");
    const scope = scopeRef.current;
    const current = () => activeRef.current && scopeRef.current === scope;
    try {
      await loadRoom(current);
    } catch (error) {
      if (!current()) return;
      connections.clear();
      applyDevices([], false);
      setArms([]);
      setRoom(null);
      setMessage(error instanceof Error ? error.message : "Could not verify camera access.");
    } finally {
      if (current()) {
        refreshLock.current = false;
        setRefreshing(false);
      }
    }
  };

  const reconnect = (deviceId: string) => {
    if (!authorised || refreshing || room?.status !== "open" || refreshLock.current) return;
    if (!devices.some((device) => device.id === deviceId)) return;
    connections.remove(deviceId);
    setStreams((previous) => {
      const next = { ...previous };
      delete next[deviceId];
      return next;
    });
    void connectDevice(deviceId);
  };

  const command = async (action: "start" | "stop", deviceIds: string[]) => {
    if (!session || !authorised || busy || commandLock.current || refreshLock.current) return;
    const allowed = new Set(
      devices
        .filter((device) =>
          action === "stop"
            ? true
            : room?.status === "open" &&
              arms.some((arm) => arm.device_id === device.id && arm.armed && arm.consent_confirmed),
        )
        .map((device) => device.id),
    );
    const targets = [...new Set(deviceIds)].filter((id) => allowed.has(id));
    if (!targets.length) return;
    commandLock.current = true;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await getCloudClient()
        .from("camera_recording_commands")
        .insert(
          targets.map((deviceId) => ({
            room_id: roomId,
            device_id: deviceId,
            action,
            source: "director",
            issued_by: session.user.id,
          })),
        );
      if (error) throw error;
      setCommandRefreshKey((value) => value + 1);
      setMessage(
        action === "start"
          ? "Recording request sent. Verify each phone reports Recording before relying on the footage."
          : "Stop request sent. Check phone acknowledgments and verify uploads separately.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Camera control was denied.");
    } finally {
      commandLock.current = false;
      if (activeRef.current) setBusy(false);
    }
  };

  if (!isCloudConfigured())
    return (
      <DirectorGate text="Camera control is briefly unavailable. Please refresh in a moment." />
    );
  if (loading) return <DirectorGate text="Checking camera director access…" />;
  if (!session) {
    const signIn = (event: FormEvent) => {
      event.preventDefault();
      void requestLink(email, window.location.href).catch(() =>
        setMessage("Could not send sign-in link."),
      );
    };
    return (
      <main className="scoreboard-stage flex min-h-screen items-center justify-center px-4 py-16">
        <div className="broadcast-panel w-full max-w-md p-6 md:p-8">
          <span className="hero-chip">
            <Video className="size-3.5" aria-hidden="true" /> Camera director
          </span>
          <h1 className="mt-4 font-display text-2xl font-bold">Private camera director</h1>
          <p className="scoreboard-muted mt-2 text-sm">
            Sign in with your club account to watch and control this match's cameras.
          </p>
          <form onSubmit={signIn} className="mt-5 flex flex-col gap-2 sm:flex-row">
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Club email"
              aria-label="Club email"
              className="scorer-input min-w-0 flex-1"
            />
            <button className="action-primary min-h-12">Email me a link</button>
          </form>
          {message && (
            <p role="status" className="hero-ribbon text-left">
              {message}
            </p>
          )}
        </div>
      </main>
    );
  }
  if (authorised === false)
    return <DirectorGate text="Your account is not authorised to direct this match's cameras." />;
  if (authorised === null || !room)
    return (
      <DirectorGate
        text={message || "Loading private live camera feeds…"}
        retry={Boolean(message)}
      />
    );

  const armedDevices = devices.filter((device) =>
    arms.some((arm) => arm.device_id === device.id && arm.armed && arm.consent_confirmed),
  );
  const currentPresence = (deviceId: string) =>
    freshCameraPresence(presence[deviceId], deviceId, presenceNow);
  const recordingCount = devices.filter((device) => currentPresence(device.id)?.recording).length;
  const displayed = directorVisibleDevices(devices, view, focus, secondary);

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="scoreboard-stage min-h-screen px-4 py-5 md:px-8 md:py-6"
    >
      <div className="mx-auto max-w-7xl">
        <Link to="/platform" search={{ section: "capture" }} className="app-chip-button">
          <ArrowLeft className="size-4" /> Club workspace
        </Link>
        <header className="mt-5 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <span className="panel-kicker inline-flex items-center gap-2">
              <Video className="size-4" aria-hidden="true" /> Private live director
            </span>
            <h1 className="mt-2 font-display text-3xl font-bold md:text-5xl">{room.name}</h1>
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="hero-chip">
                <Camera className="size-3.5" aria-hidden="true" />
                {devices.length} angles
              </span>
              <span className="hero-chip">{armedDevices.length} armed</span>
              <span className={`hero-chip ${recordingCount > 0 ? "hero-chip-live" : ""}`}>
                {recordingCount > 0 && <span className="live-dot" aria-hidden="true" />}
                {recordingCount} phones report REC
              </span>
              <span className="hero-chip">Room {room.status}</span>
            </div>
          </div>
          <button
            type="button"
            disabled={refreshing || busy}
            onClick={() => void refresh()}
            className="action-secondary min-h-11"
          >
            <RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} />{" "}
            {refreshing ? "Refreshing devices…" : "Refresh devices"}
          </button>
        </header>

        <div className="director-toolbar mt-6">
          <div className="insights-toggle" role="group" aria-label="Camera layout">
            {(["one", "two", "four"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setView(mode)}
                aria-pressed={view === mode}
                className={`min-h-11 ${view === mode ? "is-active" : ""}`}
              >
                {mode === "one" ? "Focus" : mode === "two" ? "2 cameras" : "Grid"}
              </button>
            ))}
          </div>
          <button
            disabled={busy || refreshing || room.status !== "open" || armedDevices.length === 0}
            onClick={() =>
              void command(
                "start",
                armedDevices.map((device) => device.id),
              )
            }
            className="action-primary min-h-11 sm:ml-auto"
          >
            <Radio className="size-4" /> Record armed cameras
          </button>
          <button
            disabled={busy || refreshing || devices.length === 0}
            onClick={() =>
              void command(
                "stop",
                devices.map((device) => device.id),
              )
            }
            className="action-secondary min-h-11"
          >
            <CircleStop className="size-4" /> Stop recordings
          </button>
        </div>
        {message && (
          <p role="status" className="hero-ribbon mt-3 text-left">
            {message}
          </p>
        )}

        {view !== "four" && displayed.length > 0 && (
          <div className="broadcast-panel mt-4 grid gap-3 p-3 sm:grid-cols-2">
            <label className="block min-w-0">
              <span className="office-label">Primary camera</span>
              <select
                className="scorer-input min-h-11 w-full"
                value={displayed[0]!.id}
                onChange={(event) => setFocus(event.target.value)}
              >
                {devices.map((device) => (
                  <option key={device.id} value={device.id}>
                    {device.label}
                  </option>
                ))}
              </select>
            </label>
            {view === "two" && displayed[1] && (
              <label className="block min-w-0">
                <span className="office-label">Second camera</span>
                <select
                  className="scorer-input min-h-11 w-full"
                  value={displayed[1].id}
                  onChange={(event) => setSecondary(event.target.value)}
                >
                  {devices
                    .filter((device) => device.id !== displayed[0]!.id)
                    .map((device) => (
                      <option key={device.id} value={device.id}>
                        {device.label}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </div>
        )}
        {devices.length === 0 && (
          <p className="broadcast-panel mt-4 p-4 text-sm" role="status">
            No paired cameras are available. Pair a phone in the club workspace, then refresh
            devices.
          </p>
        )}
        {view === "two" && displayed.length === 1 && (
          <p className="scoreboard-muted mt-3 text-sm" role="status">
            Pair another camera to use the two-angle view.
          </p>
        )}
        <CameraCommandConfirmations
          roomId={roomId}
          devices={devices}
          refreshKey={commandRefreshKey}
        />
        <div
          className={
            "mt-5 grid gap-4 " +
            (view === "one"
              ? "grid-cols-1"
              : view === "two"
                ? "md:grid-cols-2"
                : directorGridClass(displayed.length))
          }
        >
          {displayed.map((device) => {
            const stream = streams[device.id] ?? null;
            const armed = armedDevices.some((item) => item.id === device.id);
            const phone = currentPresence(device.id);
            return (
              <section
                key={device.id}
                className={`camera-tile ${phone?.recording ? "camera-tile-rec" : ""}`}
              >
                <div className="camera-tile-screen">
                  <DirectorVideo stream={stream} muted={soundDevice !== device.id} />
                  {!stream && (
                    <div className="scoreboard-muted absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm">
                      <Camera className="size-9 text-gold" aria-hidden="true" />
                      <span>
                        {states[device.id] === "failed"
                          ? "Live connection failed"
                          : "Waiting for private live camera…"}
                      </span>
                      <button
                        type="button"
                        disabled={refreshing || room.status !== "open"}
                        onClick={() => reconnect(device.id)}
                        className="action-secondary min-h-11 text-xs"
                      >
                        <RefreshCw className="size-3.5" aria-hidden="true" /> Reconnect
                      </button>
                    </div>
                  )}
                  {stream && (
                    <span className="hero-chip hero-chip-live camera-tile-badge">
                      <span className="live-dot" aria-hidden="true" /> Live
                    </span>
                  )}
                  {phone?.recording && (
                    <span className="hero-chip hero-chip-live camera-tile-badge camera-tile-badge-right">
                      <CircleStop className="size-3" aria-hidden="true" /> Rec
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <div>
                    <h2 className="font-display text-base font-bold">{device.label}</h2>
                    <p className="scoreboard-muted text-xs capitalize">
                      {device.angle.replaceAll("_", " ")} · {states[device.id] ?? "offline"}
                      {" · "}
                      {armed ? "Auto-record armed" : "Not armed"}
                      {" · "}
                      {phone?.recording
                        ? "Phone reports REC"
                        : phone
                          ? "Phone not recording"
                          : "Phone offline/unverified"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setSoundDevice(soundDevice === device.id ? null : device.id)}
                      className="action-secondary min-h-9 text-xs"
                      aria-pressed={soundDevice === device.id}
                      aria-label={
                        soundDevice === device.id ? "Mute this camera" : "Unmute this camera"
                      }
                    >
                      {soundDevice === device.id ? "Mute" : "Sound"}
                    </button>
                    <button
                      onClick={() => {
                        setFocus(device.id);
                        setView("one");
                      }}
                      className="action-secondary min-h-9 text-xs"
                      aria-label={"Focus camera " + device.label}
                    >
                      <Maximize2 className="size-4" />
                    </button>
                    {armed && (
                      <button
                        disabled={busy || refreshing || room.status !== "open"}
                        onClick={() => void command("start", [device.id])}
                        className="action-primary min-h-9 text-xs"
                      >
                        <Radio className="inline size-4" /> Record
                      </button>
                    )}
                  </div>
                </div>
              </section>
            );
          })}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            aria-expanded={cloudRecordingOpen}
            onClick={() => setCloudRecordingOpen((open) => !open)}
            className="action-secondary min-h-11"
          >
            <Cloud className="size-4" />
            {cloudRecordingOpen ? "Hide cloud recording" : "Server-side cloud recording"}
          </button>
          <button
            type="button"
            aria-expanded={reviewOpen}
            onClick={() => setReviewOpen((value) => !value)}
            className="action-secondary min-h-11"
          >
            <Video className="size-4" />
            {reviewOpen ? "Hide recorded replays" : "Review recorded match clips"}
          </button>
          <span className="scoreboard-muted text-xs">
            Private, consented clips and estimated ball-by-ball cue points
          </span>
        </div>
        {cloudRecordingOpen && (
          <CameraCloudRecordingPanel
            roomId={roomId}
            devices={devices}
            armedDeviceIds={armedDevices.map((device) => device.id)}
          />
        )}
        {reviewOpen && (
          <CameraReplayLibrary roomId={roomId} matchId={room.match_id} devices={devices} />
        )}
        {devices.length === 0 && (
          <div className="broadcast-panel scoreboard-muted mt-6 p-8 text-center text-sm">
            No paired cameras yet. Pair a phone through the club Capture dashboard, then enable its
            live share.
          </div>
        )}
        <p className="scoreboard-muted mt-6 flex max-w-4xl items-start gap-2 text-xs leading-5">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
          Private club review only. Each phone must explicitly enable camera sharing and consent to
          recording. Auto-record requests work while that phone is online and its browser is
          running. This browser peer-to-peer preview requires approved TURN connectivity for
          reliable access across networks; it is not a public broadcast or a server-recorded match.
        </p>
        <p className="scoreboard-muted mt-3 flex items-center gap-2 text-xs">
          <Check className="size-4" /> Camera controls are checked and audited by the server.
        </p>
      </div>
    </main>
  );
}

function DirectorVideo({ stream, muted }: { stream: MediaStream | null; muted: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.srcObject = stream;
    if (stream) void video.play().catch(() => {});
    return () => {
      video.srcObject = null;
    };
  }, [stream]);
  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      controls={false}
      className="h-full w-full object-contain"
    />
  );
}

function DirectorGate({ text, retry = false }: { text: string; retry?: boolean }) {
  return (
    <main className="scoreboard-stage flex min-h-screen items-center justify-center px-5 text-center">
      <div className="broadcast-panel max-w-md p-8">
        <Camera className="mx-auto mb-4 size-10 text-gold" aria-hidden="true" />
        <p>{text}</p>
        {retry && (
          <button
            type="button"
            className="action-primary mt-5"
            onClick={() => window.location.reload()}
          >
            Retry camera access
          </button>
        )}
        <Link to="/platform" search={{ section: "capture" }} className="action-secondary mt-5">
          Back to club workspace
        </Link>
      </div>
    </main>
  );
}
