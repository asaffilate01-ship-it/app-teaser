import { can } from "./platform.ts";
import { demoIsJunior } from "./demo-family.ts";
import type { ConsentRecord, ConsentState } from "./platform-cloud.ts";
import type { DemoCommand, DemoWorkspace } from "./demo-training.ts";
import type { DemoRole } from "./demo-commerce.ts";

export type DemoConsent = ConsentRecord & { recordedBy: string };
const states: ConsentState[] = ["pending", "granted", "denied", "withdrawn"];

export function demoConsentFor(workspace: DemoWorkspace, playerId: string): ConsentRecord | null {
  return workspace.consents.filter((item) => item.playerId === playerId).at(-1) ?? null;
}

export function canViewDemoSafety(role: DemoRole): boolean {
  return role !== "supplier" && (can(role, "safeguarding.manage") || can(role, "player.manage"));
}

export function applyDemoConsent(
  workspace: DemoWorkspace,
  command: DemoCommand,
  sequence: string,
): DemoConsent[] | null {
  if (
    command.role === "supplier" ||
    !can(command.role, "safeguarding.manage") ||
    command.action !== "consent:record" ||
    workspace.consents.length >= 300
  )
    return null;
  if (!workspace.teams.some((team) => team.players.some((player) => player.id === command.target)))
    return null;
  let input: unknown;
  try {
    input = JSON.parse(command.value);
  } catch {
    return null;
  }
  if (
    !Array.isArray(input) ||
    input.length !== 4 ||
    input.some((value) => !states.includes(value as ConsentState))
  )
    return null;
  const [recording, coachingAnalysis, publicHighlights, biometricAnalysis] =
    input as ConsentState[];
  const stamp = command.other;
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(stamp) ||
    !Number.isFinite(Date.parse(stamp)) ||
    new Date(stamp).toISOString() !== stamp
  )
    return null;
  if (demoIsJunior(workspace, command.target) && biometricAnalysis !== "denied") return null;
  if (!recording || !coachingAnalysis || !publicHighlights || !biometricAnalysis) return null;
  const previous = demoConsentFor(workspace, command.target);
  if (previous && stamp < previous.validFrom) return null;
  return [
    ...workspace.consents.map((item) =>
      item.playerId === command.target && item.validUntil === null
        ? { ...item, validUntil: stamp }
        : item,
    ),
    {
      id: "practice-consent-" + sequence,
      playerId: command.target,
      recording,
      coachingAnalysis,
      publicHighlights,
      biometricAnalysis,
      validFrom: stamp,
      validUntil: null,
      recordedBy: command.role,
    },
  ];
}
