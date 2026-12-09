import { useState } from "react";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import { cameraDeviceChecks, supportedRecordingMime } from "@/lib/camera-device-preflight";

function inspectDevice() {
  return cameraDeviceChecks({
    secure: window.isSecureContext,
    preview: typeof navigator.mediaDevices?.getUserMedia === "function",
    recordingMime: supportedRecordingMime(
      typeof MediaRecorder === "undefined"
        ? undefined
        : (mime) => MediaRecorder.isTypeSupported(mime),
    ),
    peerConnection: typeof RTCPeerConnection !== "undefined",
    wakeLock: "wakeLock" in navigator,
    online: navigator.onLine,
  });
}

export function CameraDevicePreflight() {
  const [report, setReport] = useState<ReturnType<typeof inspectDevice> | null>(null);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const check = () => {
    setReport(inspectDevice());
    setCheckedAt(new Date().toLocaleTimeString());
  };
  return (
    <section className="broadcast-panel" aria-label="Camera device check">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Before the first ball</h2>
        <button type="button" onClick={check} className="action-secondary min-h-11">
          Check this device
        </button>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-slate-400">
        Checks browser capabilities only. No camera permission request, recording or upload occurs.
      </p>
      {checkedAt && <p className="mt-2 text-xs text-slate-300">Checked {checkedAt}</p>}
      {report && (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-1" aria-live="polite">
          {report.map((item) => (
            <li key={item.label} className="flex gap-2 rounded-lg border border-white/10 p-3">
              {item.available ? (
                <CheckCircle2 className="size-4 shrink-0 text-emerald-300" aria-hidden="true" />
              ) : (
                <AlertTriangle className="size-4 shrink-0 text-amber-200" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold">
                  {item.label} · {item.available ? "Available" : "Needs attention"}
                </p>
                <p className="mt-1 break-words text-xs text-slate-300">{item.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-slate-400">
        A device check does not certify recording, consent, upload recovery or native app support.
      </p>
    </section>
  );
}
