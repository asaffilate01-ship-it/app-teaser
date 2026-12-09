/** Match the recorder's actual supported format order, without opening the camera. */
export const recordingMimeTypes = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/webm",
  "video/mp4",
] as const;

export function supportedRecordingMime(
  supports: ((mime: string) => boolean) | undefined,
): string | null {
  if (!supports) return null;
  for (const mime of recordingMimeTypes) {
    try {
      if (supports(mime)) return mime;
    } catch {
      // Some browser implementations throw for an unsupported codec.
    }
  }
  return null;
}

export type CameraDeviceEvidence = {
  secure: boolean;
  preview: boolean;
  recordingMime: string | null;
  peerConnection: boolean;
  wakeLock: boolean;
  online: boolean;
};

export function cameraDeviceChecks(evidence: CameraDeviceEvidence) {
  return [
    {
      label: "Secure page",
      available: evidence.secure,
      detail: evidence.secure ? "Secure browser context" : "Open the HTTPS camera page.",
    },
    {
      label: "Camera preview",
      available: evidence.secure && evidence.preview,
      detail:
        evidence.secure && evidence.preview
          ? "Camera API available; permission not tested."
          : "Camera access is unavailable on this browser or page.",
    },
    {
      label: "Local recording",
      available: Boolean(evidence.secure && evidence.preview && evidence.recordingMime),
      detail: evidence.recordingMime ?? "No supported WebM or MP4 recording format detected.",
    },
    {
      label: "Private live view",
      available: evidence.secure && evidence.preview && evidence.peerConnection,
      detail: evidence.peerConnection
        ? "WebRTC available; pairing and connectivity not tested."
        : "WebRTC is unavailable.",
    },
    {
      label: "Keep screen awake",
      available: evidence.wakeLock,
      detail: evidence.wakeLock
        ? "Wake Lock API available; screen lock can still interrupt capture."
        : "Keep the device awake manually; background recording is not certified.",
    },
    {
      label: "Network",
      available: evidence.online,
      detail: evidence.online
        ? "Browser reports online; upload and provider access are not verified."
        : "Offline. Reconnect before relying on cloud uploads.",
    },
  ];
}
