/** Fan Player of the Match vote: standings from the public tally (player refs → votes). */
export interface FanVoteRow {
  ref: string;
  name: string;
  votes: number;
  share: number;
}

export function fanVoteStandings(
  votes: Record<string, number>,
  names: Record<string, string>,
): FanVoteRow[] {
  const total = Object.entries(votes).reduce(
    (sum, [ref, n]) => (names[ref] ? sum + Math.max(0, n) : sum),
    0,
  );
  return Object.entries(names)
    .map(([ref, name]) => {
      const n = Math.max(0, votes[ref] ?? 0);
      return { ref, name, votes: n, share: total ? Math.round((n / total) * 100) : 0 };
    })
    .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name));
}

/** One anonymous id per phone, so a fan can change their vote but not vote twice. */
export function fanVoterId(
  storage: Pick<Storage, "getItem" | "setItem"> | null,
  random: () => string,
): string {
  const key = "criclume.fan-voter.v1";
  let existing: string | null | undefined;
  try {
    existing = storage?.getItem(key);
  } catch {
    // Storage access can fail in private browsing.
  }
  if (existing && existing.length >= 16 && existing.length <= 100) return existing;
  const id = random();
  try {
    storage?.setItem(key, id);
  } catch {
    /* private mode */
  }
  return id;
}

export interface VerifiedFanVote {
  open: boolean;
  names: Record<string, string>;
  votes: Record<string, number>;
  total: number;
}

const playerRef = /^[0-9a-f]{16}$/;
function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

/** Only currently published names and nonnegative integer votes are usable. */
export function verifyFanVote(namesValue: unknown, tallyValue: unknown): VerifiedFanVote | null {
  if (!isRecord(tallyValue)) throw new Error("Voting could not be verified.");
  if (tallyValue["enabled"] === false) return null;
  if (
    tallyValue["enabled"] !== true ||
    typeof tallyValue["open"] !== "boolean" ||
    !isRecord(namesValue) ||
    !isRecord(tallyValue["votes"]) ||
    typeof tallyValue["total"] !== "number" ||
    !Number.isSafeInteger(tallyValue["total"]) ||
    tallyValue["total"] < 0
  )
    throw new Error("Voting could not be verified.");
  const names = Object.fromEntries(
    Object.entries(namesValue).filter(
      (entry): entry is [string, string] =>
        playerRef.test(entry[0]) &&
        typeof entry[1] === "string" &&
        entry[1].trim().length > 0 &&
        entry[1].length <= 200,
    ),
  );
  if (!Object.keys(names).length) return null;
  const votes: Record<string, number> = {};
  let total = 0;
  for (const [ref, count] of Object.entries(tallyValue["votes"])) {
    if (
      !Object.hasOwn(names, ref) ||
      typeof count !== "number" ||
      !Number.isSafeInteger(count) ||
      count < 0
    )
      throw new Error("Voting changed while loading. Refresh the public board.");
    votes[ref] = count;
    total += count;
  }
  if (!Number.isSafeInteger(total) || total !== tallyValue["total"])
    throw new Error("Voting changed while loading. Refresh the public board.");
  return { open: tallyValue["open"], names, votes, total };
}

export function createFanVoter(
  storage: () => Pick<Storage, "getItem" | "setItem"> | null,
  random: () => string,
): () => string {
  let voter: string | undefined;
  return () => {
    if (voter) return voter;
    let local: Pick<Storage, "getItem" | "setItem"> | null = null;
    try {
      local = storage();
    } catch {
      // A mounted private-mode session still reuses one anonymous identity.
    }
    voter = fanVoterId(local, random);
    return voter;
  };
}
