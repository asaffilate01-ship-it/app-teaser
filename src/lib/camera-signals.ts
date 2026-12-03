export type CameraSignalKind = "ready" | "watch" | "offer" | "answer" | "ice" | "leave";

export interface CameraSignal {
  kind: CameraSignalKind;
  from: string;
  to?: string;
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

const kinds = new Set<CameraSignalKind>(["ready", "watch", "offer", "answer", "ice", "leave"]);

export function isCameraSignal(value: unknown): value is CameraSignal {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const message = value as Record<string, unknown>;
  const kind = message["kind"];
  if (typeof kind !== "string" || !kinds.has(kind as CameraSignalKind)) return false;
  if (
    typeof message["from"] !== "string" ||
    message["from"].trim().length === 0 ||
    message["from"].length > 120
  )
    return false;
  if (
    message["to"] !== undefined &&
    (typeof message["to"] !== "string" ||
      message["to"].trim().length === 0 ||
      message["to"].length > 120)
  )
    return false;
  if (kind === "offer" || kind === "answer") {
    const description = message["description"];
    if (!description || typeof description !== "object" || Array.isArray(description)) return false;
    const data = description as Record<string, unknown>;
    return (
      data["type"] === kind &&
      typeof data["sdp"] === "string" &&
      data["sdp"].length > 0 &&
      data["sdp"].length <= 65_536
    );
  }
  if (kind === "ice") {
    const candidate = message["candidate"];
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return false;
    const data = candidate as Record<string, unknown>;
    return typeof data["candidate"] === "string" && data["candidate"].length <= 4_096;
  }
  return true;
}

/** Route addressed messages only to their intended peer and selected camera.
 * Channel authorisation remains the server's responsibility.
 */
export function cameraSignalMatchesPeer(
  signal: CameraSignal,
  localId: string,
  cameraId: string,
  mode: "camera" | "director",
): boolean {
  if (signal.from === localId) return false;
  if (signal.kind === "ready") {
    return (
      mode === "director" &&
      signal.from === cameraId &&
      (signal.to === undefined || signal.to === localId)
    );
  }
  if (signal.to !== localId) return false;
  if (mode === "director") {
    return (
      signal.from === cameraId &&
      (signal.kind === "offer" || signal.kind === "ice" || signal.kind === "leave")
    );
  }
  return (
    signal.kind === "watch" ||
    signal.kind === "answer" ||
    signal.kind === "ice" ||
    signal.kind === "leave"
  );
}

/** Own one private sharing request and invalidate it before another may begin. */
export function createLiveShareGate() {
  let active: AbortController | null = null;
  return {
    begin(): AbortController | null {
      if (active) return null;
      active = new AbortController();
      return active;
    },
    current: (request: AbortController) => active === request && !request.signal.aborted,
    cancel: () => {
      const request = active;
      active = null;
      request?.abort();
    },
    release(request: AbortController): boolean {
      if (active !== request) return false;
      active = null;
      request.abort();
      return true;
    },
  };
}
