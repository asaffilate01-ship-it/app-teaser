import type { Attendance, Feedback, Fitness, Goal, Session } from "./training-contract.ts";
import { drillLibrary, fitnessTest } from "./training.ts";
import { trainingSquad } from "./training-workspace.ts";
import { demoLinkedPlayers, isFamilyPersona } from "./demo-family.ts";
import { can } from "./platform.ts";
import type { DemoRole } from "./demo-commerce.ts";
import type { DemoCommand, DemoWorkspace } from "./demo-training.ts";

export type DemoCoaching = {
  sessions: Session[];
  attendance: Attendance[];
  goals: Goal[];
  feedback: Feedback[];
  fitness: Fitness[];
};

export function canViewDemoCoaching(role: DemoRole): boolean {
  return role !== "supplier" && (can(role, "events.manage") || isFamilyPersona(role));
}

const epoch = "2026-01-01T00:00:00.000Z";
const statuses = ["present", "late", "absent", "excused"];

export function seedDemoCoaching(): DemoCoaching {
  const sessions: Session[] = ["team-1", "team-2"].map((team, index) => ({
    id: "coaching-seed-" + (index + 1),
    team_id: team,
    title: index === 0 ? "Batting and bowling clinic" : "Junior fielding clinic",
    starts_at: "2026-11-" + (index === 0 ? "20" : "21") + "T14:00:00.000Z",
    location: "Fictional practice nets",
    focus: "Technical practice",
    plan: drillLibrary.slice(0, 2).map((drill) => ({
      drillId: drill.id,
      name: drill.name,
      minutes: drill.minutes,
    })),
    cancelled_at: null,
  }));
  return {
    sessions,
    attendance: [],
    goals: [],
    feedback: [],
    fitness: [],
  };
}

function parsed(raw: string, length: number): unknown[] | null {
  if (raw.length > 1600) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) && value.length === length ? value : null;
  } catch {
    return null;
  }
}

function day(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function iso(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
  );
}

function textOrNull(value: unknown, max: number): value is string | null {
  return value === null || (typeof value === "string" && value.length <= max);
}

function eligible(workspace: DemoWorkspace, teamId: string | null) {
  const players = workspace.teams.flatMap((team) => team.players);
  return trainingSquad(
    players,
    workspace.teams.map((team) => ({
      id: team.id,
      playerIds: team.players.map((player) => player.id),
    })),
    teamId,
  );
}

export function visibleDemoCoaching(workspace: DemoWorkspace, role: DemoRole): DemoCoaching {
  const data = workspace.coaching;
  const coach = role !== "supplier" && can(role, "events.manage");
  const linked = demoLinkedPlayers(workspace, role);
  const sessions = data.sessions.filter(
    (session) =>
      coach ||
      eligible(workspace, session.team_id)?.some((player) => linked.includes(player.id)),
  );
  const ids = new Set(sessions.map((session) => session.id));
  const canSee = (row: { player_id: string }) => coach || linked.includes(row.player_id);
  return {
    sessions,
    attendance: data.attendance.filter((row) => ids.has(row.session_id) && canSee(row)),
    goals: data.goals.filter(canSee),
    feedback: data.feedback.filter(canSee),
    fitness: data.fitness.filter(canSee),
  };
}

/** Real drill library, scoped attendance and local development records. No provider calls. */
export function applyDemoCoaching(
  workspace: DemoWorkspace,
  command: DemoCommand,
  sequence: string,
): DemoCoaching | null {
  const { role, action, target, value, other } = command;
  if (!canViewDemoCoaching(role) || role === "supplier") return null;
  const coach = can(role, "events.manage");
  const linked = demoLinkedPlayers(workspace, role);
  const data = workspace.coaching;
  const playerExists = (id: string) =>
    workspace.teams.some((team) => team.players.some((player) => player.id === id));
  const allowedPlayer = (id: string) => playerExists(id) && (coach || linked.includes(id));
  if (action === "coaching:session") {
    if (!coach || data.sessions.length >= 100) return null;
    const input = parsed(value, 6);
    if (!input) return null;
    const [title, starts, teamId, location, focus, drills] = input;
    if (
      typeof title !== "string" ||
      title.trim().length < 2 ||
      title.trim().length > 120 ||
      !iso(starts) ||
      !(
        teamId === null ||
        (typeof teamId === "string" && workspace.teams.some((team) => team.id === teamId))
      ) ||
      !textOrNull(location, 200) ||
      !textOrNull(focus, 200) ||
      !Array.isArray(drills) ||
      drills.length > 30
    )
      return null;
    const plan = [];
    for (const id of drills) {
      const drill = drillLibrary.find((item) => item.id === id);
      if (!drill) return null;
      plan.push({ drillId: drill.id, name: drill.name, minutes: drill.minutes });
    }
    const session: Session = {
      id: "coaching-session-" + sequence,
      team_id: teamId,
      title: title.trim(),
      starts_at: starts,
      location,
      focus,
      plan,
      cancelled_at: null,
    };
    return { ...data, sessions: [...data.sessions, session] };
  }
  if (["coaching:mark", "coaching:cancel", "coaching:remove"].includes(action)) {
    if (!coach) return null;
    const session = data.sessions.find((row) => row.id === target);
    if (!session || session.cancelled_at) return null;
    if (action === "coaching:cancel") {
      if (!iso(value)) return null;
      return {
        ...data,
        sessions: data.sessions.map((row) =>
          row.id === target ? { ...row, cancelled_at: value } : row,
        ),
      };
    }
    if (action === "coaching:remove") {
      return {
        ...data,
        sessions: data.sessions.filter((row) => row.id !== target),
        attendance: data.attendance.filter((row) => row.session_id !== target),
      };
    }
    if (
      !statuses.includes(other) ||
      !eligible(workspace, session.team_id)?.some((player) => player.id === value)
    )
      return null;
    const previous = data.attendance.find(
      (row) => row.session_id === target && row.player_id === value,
    );
    if (previous?.status === other || (!previous && data.attendance.length >= 1000)) return null;
    return {
      ...data,
      attendance: [
        ...data.attendance.filter((row) => row.session_id !== target || row.player_id !== value),
        { session_id: target, player_id: value, status: other, effort: previous?.effort ?? null },
      ],
    };
  }
  if (action === "coaching:goal") {
    if (
      !allowedPlayer(target) ||
      value.trim().length < 2 ||
      value.trim().length > 140 ||
      (other && !day(other)) ||
      data.goals.length >= 200
    )
      return null;
    return {
      ...data,
      goals: [
        ...data.goals,
        {
          id: "coaching-goal-" + sequence,
          player_id: target,
          title: value.trim(),
          detail: null,
          target_date: other || null,
          status: "active",
          progress: 0,
        },
      ],
    };
  }
  if (action === "coaching:progress") {
    const goal = data.goals.find((row) => row.id === target);
    if (
      !goal ||
      !allowedPlayer(goal.player_id) ||
      goal.player_id !== other ||
      !/^\d{1,3}$/.test(value)
    )
      return null;
    const progress = Number(value);
    if (progress < 0 || progress > 100 || progress === goal.progress) return null;
    return {
      ...data,
      goals: data.goals.map((row) =>
        row.id === target
          ? {
              ...row,
              progress,
              status: progress === 100 ? "achieved" : "active",
            }
          : row,
      ),
    };
  }
  if (action === "coaching:feedback") {
    if (
      !allowedPlayer(target) ||
      value.trim().length < 2 ||
      value.trim().length > 2000 ||
      (other !== "coach" && other !== "self") ||
      (other === "coach" && !coach) ||
      data.feedback.length >= 200
    )
      return null;
    return {
      ...data,
      feedback: [
        ...data.feedback,
        {
          id: "coaching-feedback-" + sequence,
          player_id: target,
          author_id: "practice-" + role,
          kind: other,
          body: value.trim(),
          rating: null,
          created_at: epoch,
        },
      ],
    };
  }
  if (action === "coaching:fitness") {
    const input = parsed(other, 2);
    if (!allowedPlayer(target) || !input || data.fitness.length >= 300) return null;
    const [test, recorded] = input;
    const result = Number(value);
    if (
      typeof test !== "string" ||
      !fitnessTest(test) ||
      !day(recorded) ||
      !/^\d+(?:\.\d{1,3})?$/.test(value) ||
      !Number.isFinite(result) ||
      result < 0 ||
      result > 100000
    )
      return null;
    return {
      ...data,
      fitness: [
        ...data.fitness,
        {
          id: "coaching-fitness-" + sequence,
          player_id: target,
          test,
          value: result,
          recorded_on: recorded,
        },
      ],
    };
  }
  return null;
}
