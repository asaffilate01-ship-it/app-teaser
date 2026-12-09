import { useCallback, useEffect, useRef, useState } from "react";
import { useCloudSession } from "@/hooks/use-cloud-session";
import type { Session } from "@supabase/supabase-js";
import { LoaderCircle, MonitorSmartphone } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useDeviceLimit } from "@/hooks/use-device-limit";
import { deviceLimit } from "@/lib/device-limit";
import { listMyDevices, signOutDevice, type LoginDevice } from "@/lib/device-limit-cloud";

/** Runs the two-devices rule for this screen and tells the person when it signs a device out. */
export function DeviceLimitGuard({ session }: { session: Session | null }) {
  const { signedOutHere, pushedOut, dismissPushedOut } = useDeviceLimit(session);
  useEffect(() => {
    if (!signedOutHere) return;
    toast.warning("Signed out on this device", {
      id: "device-limit-out",
      duration: 15000,
      description: `Your login is now in use on ${deviceLimit} newer devices. Each person should use their own login; sign in again here to use this device instead.`,
    });
  }, [signedOutHere]);
  useEffect(() => {
    if (pushedOut < 1) return;
    toast(`Your oldest device was signed out`, {
      id: "device-limit-pushed",
      duration: 8000,
      description: `One login works on up to ${deviceLimit} devices at once. See them under Devices.`,
    });
    dismissPushedOut();
  }, [pushedOut, dismissPushedOut]);
  return null;
}

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/** Header button listing the devices signed in with this login, with a sign-out for each. */
export function DevicesButton() {
  const { session, loading } = useCloudSession();
  if (loading || !session) return null;
  return <AccountDevices key={session.user.id} userId={session.user.id} />;
}

function AccountDevices({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [devices, setDevices] = useState<LoginDevice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const scope = useRef({ active: false, open: false, generation: 0, writing: false });
  const refresh = useCallback(async () => {
    const current = scope.current;
    if (!current.active || !current.open) return;
    const generation = ++current.generation;
    const valid = () => current.active && current.open && current.generation === generation;
    setRefreshing(true);
    setDevices(null);
    setError(null);
    try {
      const next = await listMyDevices(userId);
      if (valid()) setDevices(next);
    } catch {
      if (valid()) setError("Devices could not be verified. Reconnect and retry.");
    } finally {
      if (valid()) setRefreshing(false);
    }
  }, [userId]);

  useEffect(() => {
    const current = scope.current;
    current.active = true;
    return () => {
      current.active = false;
      current.generation += 1;
    };
  }, []);

  const changeOpen = (value: boolean) => {
    const current = scope.current;
    current.open = value;
    setOpen(value);
    if (value) void refresh();
    else {
      current.generation += 1;
      setDevices(null);
      setRefreshing(false);
    }
  };
  const revoke = async (device: LoginDevice) => {
    const current = scope.current;
    if (
      !current.active ||
      !current.open ||
      current.writing ||
      refreshing ||
      !devices ||
      device.thisDevice ||
      device.revokedAt
    )
      return;
    if (!window.confirm("Sign out this other device when it next connects?")) return;
    current.writing = true;
    setBusyId(device.id);
    try {
      await signOutDevice(device.id, userId);
      if (current.active) toast.success("Device sign-out verified.");
    } catch {
      if (current.active)
        toast.error("Sign-out could not be confirmed. Check the device list before retrying.");
    } finally {
      if (current.active) {
        await refresh();
        setBusyId(null);
      }
      current.writing = false;
    }
  };
  const active = (devices ?? []).filter((device) => !device.revokedAt);
  const earlier = (devices ?? []).filter((device) => device.revokedAt).slice(0, 5);
  return (
    <Sheet open={open} onOpenChange={changeOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          type="button"
          className="app-chip-button"
          aria-label="Signed-in devices"
          title="Signed-in devices"
        >
          <MonitorSmartphone className="size-4" aria-hidden="true" />
          <span className="hidden md:inline">Devices</span>
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full max-w-sm overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Signed-in devices</SheetTitle>
          <SheetDescription>
            One login works on up to {deviceLimit} phones or computers at once. Signing in on
            another signs out the oldest. Camera phones and ground screens don’t count.
          </SheetDescription>
        </SheetHeader>
        <div className="mt-5 space-y-3">
          <button
            type="button"
            className="action-secondary min-h-11 w-full"
            disabled={refreshing || busyId !== null}
            onClick={() => void refresh()}
          >
            {refreshing ? "Checking devices…" : "Refresh devices"}
          </button>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {refreshing && !error && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading…
            </p>
          )}
          {devices?.length === 0 && (
            <p role="status" className="text-sm text-muted-foreground">
              No registered devices found.
            </p>
          )}
          {active.map((device) => (
            <div key={device.id} className="rounded-lg border border-border p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">
                    {device.label}
                    {device.thisDevice && (
                      <span className="ml-2 text-xs font-bold text-primary">This device</span>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Signed in {when(device.signedInAt)} · last used {when(device.lastSeenAt)}
                  </p>
                </div>
                {!device.thisDevice && (
                  <Button
                    variant="outline"
                    type="button"
                    disabled={busyId !== null || refreshing}
                    className="action-secondary min-h-11 shrink-0 px-3 text-xs"
                    onClick={() => void revoke(device)}
                  >
                    Sign out
                  </Button>
                )}
              </div>
            </div>
          ))}
          {earlier.length > 0 && (
            <div className="pt-2">
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">
                Signed out
              </p>
              <ul className="space-y-1 text-xs text-muted-foreground">
                {earlier.map((device) => (
                  <li key={device.id}>
                    {device.label} · {device.revokedAt ? when(device.revokedAt) : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
