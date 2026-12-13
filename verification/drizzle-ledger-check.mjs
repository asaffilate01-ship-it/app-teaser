import { execFileSync } from "node:child_process";
import {
  auditHostedDrizzleLedger,
  backendDeployEvidenceReady,
  sourceDrizzleLedger,
} from "./drizzle-ledger.mjs";

const mode = process.argv[2];
if (!["--source-only", "--acceptance", "--deploy"].includes(mode)) {
  console.error(
    "Usage: node verification/drizzle-ledger-check.mjs --source-only|--acceptance|--deploy",
  );
  process.exit(2);
}

try {
  const git = (args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  const sha = git(["rev-parse", "HEAD"]).trim();
  if (!/^[a-f0-9]{40}$/.test(sha) || (process.env.GITHUB_SHA && process.env.GITHUB_SHA !== sha))
    throw new Error("Release SHA mismatch");
  const root = "drizzle/migrations/";
  const read = (file) => git(["show", sha + ":" + root + file]);
  const inventory = git(["ls-tree", "-r", "--name-only", sha, "--", root])
    .split("\n")
    .filter((path) => /^drizzle\/migrations\/[^/]+\.sql$/.test(path))
    .map((path) => path.slice(root.length));
  const source = sourceDrizzleLedger(JSON.parse(read("meta/_journal.json")), inventory, read);
  if (mode === "--source-only") {
    console.log("Canonical Drizzle source inventory verified: " + source.length + " migrations.");
  } else {
    const raw = process.env.CRICLUME_DRIZZLE_LEDGER_JSON ?? "";
    if (!raw || raw.length > 48_000)
      throw new Error("Missing or oversized reviewed ledger evidence");
    const now = Date.now();
    const report = auditHostedDrizzleLedger(source, JSON.parse(raw), sha, now);
    // Only source tags, counts and bounded reasons are emitted. No raw evidence or hashes.
    console.log(JSON.stringify(report, null, 2));
    if (!report.complete) process.exitCode = 1;
    if (mode === "--deploy") {
      const bundle = process.env.CRICLUME_RELEASE_EVIDENCE_JSON ?? "";
      if (!bundle || !backendDeployEvidenceReady(JSON.parse(bundle), sha, now)) {
        console.error(
          "Backend deployment BLOCKED: current CI, schema and recovery proof required.",
        );
        process.exitCode = 1;
      }
    }
  }
} catch {
  console.error(
    "Drizzle verification BLOCKED: invalid source or missing/invalid reviewed evidence.",
  );
  process.exitCode = 2;
}
