/** Check exact-commit push workflows independently of manual release evidence. */
export const releaseRepository = "asaffilate01-ship-it/app-teaser";

export const requiredReleaseWorkflows = [
  ".github/workflows/ci.yml",
  ".github/workflows/security.yml",
  ".github/workflows/camera-edge-check.yml",
  ".github/workflows/camera-long-transfer.yml",
  ".github/workflows/browser-smoke.yml",
] as const;

type WorkflowStatus = "passed" | "pending" | "failed" | "missing" | "invalid";

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function positiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function evaluateReleaseCi(payload: unknown, sha: string) {
  const candidates = record(payload) ? payload["workflow_runs"] : null;
  const valid =
    /^[a-f0-9]{40}$/i.test(sha) &&
    record(payload) &&
    Array.isArray(candidates) &&
    candidates.length <= 100 &&
    payload["total_count"] === candidates.length &&
    candidates.every(record);
  const runs: Record<string, unknown>[] = valid && Array.isArray(candidates) ? candidates : [];
  const checks = requiredReleaseWorkflows.map((path) => {
    let status: WorkflowStatus = valid ? "missing" : "invalid";
    const matching = runs.filter(
      (run) =>
        run["path"] === path &&
        run["head_sha"] === sha &&
        run["head_branch"] === "main" &&
        run["event"] === "push" &&
        record(run["repository"]) &&
        run["repository"]["full_name"] === releaseRepository,
    );
    let latest: { number: number; attempt: number; run: Record<string, unknown> } | null = null;
    const seen = new Set<string>();
    for (const run of matching) {
      if (!positiveInteger(run["run_number"]) || !positiveInteger(run["run_attempt"])) {
        return { path, status: "invalid" as const };
      }
      const number = run["run_number"];
      const attempt = run["run_attempt"];
      const key = `${number}:${attempt}`;
      if (seen.has(key)) {
        return { path, status: "invalid" as const };
      }
      seen.add(key);
      if (
        !latest ||
        number > latest.number ||
        (number === latest.number && attempt > latest.attempt)
      ) {
        latest = { number, attempt, run };
      }
    }
    if (latest) {
      const run = latest.run;
      if (typeof run["status"] !== "string") status = "invalid";
      else if (run["status"] !== "completed") status = "pending";
      else status = run["conclusion"] === "success" ? "passed" : "failed";
    }
    return { path, status };
  });
  return { approved: checks.every((check) => check.status === "passed"), checks };
}

/** A stale workflow_dispatch must not approve a superseded main release. */
export function releaseHeadMatches(value: unknown, sha: string): boolean {
  return (
    /^[a-f0-9]{40}$/.test(sha) &&
    record(value) &&
    value["ref"] === "refs/heads/main" &&
    record(value["object"]) &&
    value["object"]["type"] === "commit" &&
    value["object"]["sha"] === sha
  );
}
