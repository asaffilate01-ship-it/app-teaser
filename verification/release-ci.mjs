import { evaluateReleaseCi, releaseHeadMatches, releaseRepository } from "../src/lib/release-ci.ts";

// Read-only: never dispatch workflows, change production, or disclose the token.
const sha = process.env.GITHUB_SHA ?? "";
const token = process.env.GITHUB_TOKEN ?? "";
if (
  process.env.GITHUB_REPOSITORY !== releaseRepository ||
  process.env.GITHUB_REF !== "refs/heads/main" ||
  !/^[a-f0-9]{40}$/.test(sha) ||
  !token
) {
  console.error("Release BLOCKED: missing or incorrect GitHub release context.");
  process.exit(2);
}

try {
  const read = async (url) => {
    const response = await fetch(url, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error("GitHub verification failed");
    return response.json();
  };
  const root = `https://api.github.com/repos/${releaseRepository}`;
  const mainRef = root + "/git/ref/heads/main";
  if (!releaseHeadMatches(await read(mainRef), sha))
    throw new Error("Main release has changed");
  const url = new URL(root + "/actions/runs");
  url.search = new URLSearchParams({
    branch: "main",
    event: "push",
    head_sha: sha,
    per_page: "100",
  }).toString();
  const runs = await read(url);
  if (!releaseHeadMatches(await read(mainRef), sha))
    throw new Error("Main release changed during verification");
  const result = evaluateReleaseCi(runs, sha);
  console.log(JSON.stringify(result, null, 2));
  if (!result.approved) process.exitCode = 1;
} catch {
  console.error("Release BLOCKED: required workflow results could not be verified.");
  process.exitCode = 2;
}
