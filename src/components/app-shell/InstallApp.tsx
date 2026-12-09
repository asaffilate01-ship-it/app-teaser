import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Download, Share, SquarePlus, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  INSTALL_DISMISS_KEY,
  installMode,
  installSnoozed,
  type InstallMode,
} from "@/lib/install-app";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// The browser fires this once, often before React mounts; keep it for whichever screen asks first.
let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    listeners.forEach((notify) => notify());
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    listeners.forEach((notify) => notify());
  });
}

function subscribeInstallMode(notify: () => void) {
  const media = window.matchMedia("(display-mode: standalone)");
  listeners.add(notify);
  media.addEventListener("change", notify);
  return () => {
    listeners.delete(notify);
    media.removeEventListener("change", notify);
  };
}

function currentInstallMode(): InstallMode {
  return installMode({
    userAgent: navigator.userAgent,
    standalone:
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as { standalone?: boolean }).standalone === true,
    canPrompt: deferredPrompt !== null,
    maxTouchPoints: navigator.maxTouchPoints,
  });
}

function useInstallMode(): InstallMode {
  return useSyncExternalStore(subscribeInstallMode, currentInstallMode, () => "none");
}

let dismissedForVisit = false;
const snoozeListeners = new Set<() => void>();

function subscribeSnooze(notify: () => void) {
  snoozeListeners.add(notify);
  const changed = (event: StorageEvent) => {
    if (event.key === null || event.key === INSTALL_DISMISS_KEY) notify();
  };
  window.addEventListener("storage", changed);
  return () => {
    snoozeListeners.delete(notify);
    window.removeEventListener("storage", changed);
  };
}

function currentSnooze() {
  try {
    return dismissedForVisit || installSnoozed(window.localStorage.getItem(INSTALL_DISMISS_KEY));
  } catch {
    return dismissedForVisit;
  }
}

async function runPrompt() {
  const prompt = deferredPrompt;
  if (!prompt) return;
  deferredPrompt = null;
  listeners.forEach((notify) => notify());
  try {
    await prompt.prompt();
    await prompt.userChoice;
  } catch {
    toast.error("The browser could not open installation. Use its install or share menu.");
  }
}

function IosSteps({ mode }: { mode: InstallMode }) {
  return (
    <ol className="install-steps">
      {mode === "ios-other" && (
        <li>
          Open this page in <strong>Safari</strong> (copy the link, then paste it into Safari).
        </li>
      )}
      <li>
        Tap <Share className="inline size-4 align-text-bottom" aria-label="Share" />{" "}
        <strong>Share</strong> at the bottom of the screen.
      </li>
      <li>
        Scroll down and tap{" "}
        <SquarePlus className="inline size-4 align-text-bottom" aria-hidden="true" />{" "}
        <strong>Add to Home Screen</strong>.
      </li>
      <li>
        Tap <strong>Add</strong>. CricLume opens full screen from its icon, like any app.
      </li>
    </ol>
  );
}

/** Small "Install app" button for headers. Hidden once installed or where the browser cannot install. */
export function InstallButton() {
  const mode = useInstallMode();
  const [open, setOpen] = useState(false);
  if (mode === "installed" || mode === "none") return null;
  return (
    <>
      <button
        type="button"
        className="app-icon-button install-button"
        aria-label="Install the CricLume app"
        title="Install app"
        onClick={() => (mode === "prompt" ? void runPrompt() : setOpen(true))}
      >
        <Download className="size-4" aria-hidden="true" />
        <span className="hidden md:inline">Install</span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="install-dialog">
          <DialogHeader>
            <DialogTitle>Add CricLume to your home screen</DialogTitle>
            <DialogDescription>
              Score from an icon on your phone, full screen and quicker to open.
            </DialogDescription>
          </DialogHeader>
          <IosSteps mode={mode} />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** One-time banner on phones, dismissible for 30 days. */
export function InstallBanner() {
  const mode = useInstallMode();
  const snoozed = useSyncExternalStore(subscribeSnooze, currentSnooze, () => true);
  if (snoozed || mode === "installed" || mode === "none") return null;
  const dismiss = () => {
    try {
      window.localStorage.setItem(INSTALL_DISMISS_KEY, new Date().toISOString());
    } catch {
      // Private mode: remember the choice only for the current visit.
    }
    dismissedForVisit = true;
    snoozeListeners.forEach((notify) => notify());
  };
  return (
    <aside className="install-banner" aria-label="Install the app">
      <img src="/icon-maskable-192.png" alt="" width={44} height={44} className="rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Get the CricLume app</p>
        {mode === "prompt" ? (
          <p className="text-xs text-muted-foreground">
            Install it on this device — free, no app store needed.
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            {mode === "ios-other" ? "Open in Safari, then " : ""}Tap{" "}
            <Share className="inline size-3.5 align-text-bottom" aria-label="Share" /> then “Add to
            Home Screen”.
          </p>
        )}
      </div>
      {mode === "prompt" && (
        <button
          type="button"
          className="action-primary min-h-10 px-4"
          onClick={() => void runPrompt()}
        >
          Install
        </button>
      )}
      <button type="button" className="app-icon-button" aria-label="Not now" onClick={dismiss}>
        <X className="size-4" aria-hidden="true" />
      </button>
    </aside>
  );
}
