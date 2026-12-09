import { getCloudClient } from "@/lib/cloud";
import {
  deviceAccountMatches,
  deviceClaimCount,
  deviceLabel,
  deviceRevocationConfirmed,
  type DeviceStatus,
} from "@/lib/device-limit";
import { collectVerifiedDashboardPages } from "@/lib/dashboard-load";

let fallbackKey: string | null = null;
const memoryClaims = new Set<string>();
const KEY = "criclume:device-key";
const claimedKey = (userId: string) => `criclume:device-claimed:${userId}`;

export function thisDeviceKey(): string {
  try {
    const saved = window.localStorage.getItem(KEY);
    if (saved && saved.length >= 16 && saved.length <= 80) return saved;
    const next = crypto.randomUUID();
    window.localStorage.setItem(KEY, next);
    return next;
  } catch {
    fallbackKey ??= crypto.randomUUID();
    return fallbackKey;
  }
}

export function hasClaimed(userId: string): boolean {
  try {
    return window.localStorage.getItem(claimedKey(userId)) === "1";
  } catch {
    return memoryClaims.has(userId);
  }
}

export function setClaimed(userId: string, claimed: boolean) {
  if (claimed) memoryClaims.add(userId);
  else memoryClaims.delete(userId);
  try {
    if (claimed) window.localStorage.setItem(claimedKey(userId), "1");
    else window.localStorage.removeItem(claimedKey(userId));
  } catch {
    /* Storage is optional. */
  }
}

export async function verifyDeviceAccount(expected: string): Promise<boolean> {
  const { data, error } = await getCloudClient().auth.getUser();
  return !error && deviceAccountMatches(expected, data.user?.id);
}

export async function claimThisDevice(): Promise<number> {
  const { data, error } = await getCloudClient().rpc("claim_login_device", {
    p_device_key: thisDeviceKey(),
    p_label: deviceLabel(navigator.userAgent),
  });
  if (error) throw error;
  return deviceClaimCount(data);
}

export async function checkThisDevice(): Promise<DeviceStatus> {
  const { data, error } = await getCloudClient().rpc("check_login_device", {
    p_device_key: thisDeviceKey(),
  });
  if (error) throw error;
  return data === "active" || data === "revoked" ? data : "unknown";
}

export type LoginDevice = {
  id: string;
  label: string;
  signedInAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
  thisDevice: boolean;
};

type DeviceRow = {
  id: string;
  user_id: string;
  label: string;
  device_key: string;
  signed_in_at: string;
  last_seen_at: string;
  revoked_at: string | null;
};

export async function listMyDevices(expectedUserId: string): Promise<LoginDevice[]> {
  if (!(await verifyDeviceAccount(expectedUserId))) throw new Error("Account changed.");
  const mine = thisDeviceKey();
  const rows = await collectVerifiedDashboardPages<DeviceRow>((from, to) =>
    getCloudClient()
      .from("login_devices")
      .select("id,user_id,label,device_key,signed_in_at,last_seen_at,revoked_at", {
        count: "exact",
      })
      .eq("user_id", expectedUserId)
      .order("signed_in_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
  if (
    rows.some((row) => row.user_id !== expectedUserId) ||
    !(await verifyDeviceAccount(expectedUserId))
  )
    throw new Error("Device list could not be verified.");
  return rows.map((row) => ({
    id: row.id,
    label: row.label,
    signedInAt: row.signed_in_at,
    lastSeenAt: row.last_seen_at,
    revokedAt: row.revoked_at,
    thisDevice: row.device_key === mine,
  }));
}

export async function signOutDevice(id: string, expectedUserId: string): Promise<void> {
  if (!(await verifyDeviceAccount(expectedUserId))) throw new Error("Account changed.");
  const db = getCloudClient();
  const read = () =>
    db
      .from("login_devices")
      .select("id,device_key,revoked_at")
      .eq("id", id)
      .eq("user_id", expectedUserId)
      .maybeSingle();
  const before = await read();
  if (before.error || !before.data || before.data.device_key === thisDeviceKey())
    throw new Error("Other device could not be verified.");
  if (!deviceRevocationConfirmed(id, before.data)) {
    if (!(await verifyDeviceAccount(expectedUserId))) throw new Error("Account changed.");
    const { error } = await db.rpc("sign_out_login_device", { p_device_id: id });
    if (error) throw error;
  }
  const after = await read();
  if (
    after.error ||
    !deviceRevocationConfirmed(id, after.data) ||
    !(await verifyDeviceAccount(expectedUserId))
  )
    throw new Error("Device sign-out could not be confirmed.");
}
