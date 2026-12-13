import { readFileSync, statSync } from "node:fs";
import { evaluateWinModel } from "../src/lib/win-model-evaluation.ts";

try {
  const file = process.argv[2];
  if (!file || statSync(file).size > 10 * 1024 * 1024)
    throw new Error("A bounded aggregate dataset is required.");
  const report = evaluateWinModel(JSON.parse(readFileSync(file, "utf8")));
  console.log(JSON.stringify(report, null, 2));
} catch {
  console.error("Evaluation rejected: provide a valid bounded aggregate dataset.");
  process.exitCode = 1;
}
