import type { CricketMatch } from "./cricket.ts";

export type LocalMatchFilter = "all" | "active" | "completed" | "restored";
export type LocalMatchSort = "active-first" | "recent" | "oldest";

export type LocalMatchEntry = Pick<CricketMatch, "id" | "status" | "updatedAt"> & {
  settings: Pick<CricketMatch["settings"], "ground" | "format">;
  teams: readonly { name: string }[];
};

export function localMatchCounts(matches: readonly LocalMatchEntry[]) {
  return {
    all: matches.length,
    active: matches.filter((match) => match.status !== "completed").length,
    completed: matches.filter((match) => match.status === "completed").length,
    restored: matches.filter((match) => match.id.startsWith("restored-")).length,
  };
}

export function localMatchList<T extends LocalMatchEntry>(
  matches: readonly T[],
  search: string,
  filter: LocalMatchFilter,
  sort: LocalMatchSort,
): T[] {
  const normalize = (value: string) => value.normalize("NFKC").toLowerCase().trim();
  const words = normalize(search).split(/\s+/).filter(Boolean);
  const timestamp = (value: string) => {
    const time = Date.parse(value);
    return Number.isFinite(time) ? time : 0;
  };
  return matches
    .filter((match) => {
      if (filter === "active" && match.status === "completed") return false;
      if (filter === "completed" && match.status !== "completed") return false;
      if (filter === "restored" && !match.id.startsWith("restored-")) return false;
      const labels = normalize(
        [
          ...match.teams.map((team) => team.name),
          match.settings.ground,
          match.settings.format,
        ].join(" "),
      );
      return words.every((word) => labels.includes(word));
    })
    .sort((a, b) => {
      if (sort === "active-first") {
        const priority = Number(a.status === "completed") - Number(b.status === "completed");
        if (priority) return priority;
      }
      const difference = timestamp(b.updatedAt) - timestamp(a.updatedAt);
      return (sort === "oldest" ? -difference : difference) || a.id.localeCompare(b.id);
    });
}

export function localRemovalProblem(saved: boolean, pending: number | null): string | null {
  if (!saved)
    return "Confirm the latest device save and export a private backup before removing a match.";
  if (pending === null || !Number.isSafeInteger(pending) || pending < 0)
    return "The pending scoring queue cannot be verified. Preserve the match and recover the queue first.";
  if (pending > 0)
    return "This match still has unsent scoring changes. Reconcile them before removing the local copy.";
  return null;
}
