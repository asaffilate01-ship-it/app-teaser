import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { describeError } from "../src/lib/error-capture.ts";
import {
  errorCategory,
  forwardEditorDiagnostic,
  runtimeDiagnostic,
} from "../src/lib/error-diagnostics.ts";

test("runtime diagnostics never stringify an unknown thrown value or inspect its private cause", () => {
  const error = new TypeError("private player name", { cause: "private tenant key" });
  error.stack = "private signed URL";
  assert.deepEqual(runtimeDiagnostic(error, "/camera/private-room"), {
    category: "TypeError",
    routeGroup: "camera",
    message: "CricLume application request failed.",
  });
  assert.doesNotMatch(describeError(error), /private|signed|player|tenant/);
  assert.equal(
    errorCategory({
      toString() {
        throw new Error("private");
      },
    }),
    "ApplicationError",
  );
  assert.equal(errorCategory(new Response("private", { status: 500 })), "HttpResponse");
  Object.defineProperty(error, "name", {
    get() {
      throw new Error("private");
    },
  });
  assert.equal(errorCategory(error), "ApplicationError");
});

test("disabled editor hooks never run; enabled hooks receive redacted independent payloads", () => {
  let captures = 0;
  let reports = 0;
  const hooks = {
    capture: (error: Error, context: Record<string, string>) => {
      captures += 1;
      assert.equal(error.name, "TypeError");
      assert.equal(error.stack, undefined);
      assert.doesNotMatch(error.message + JSON.stringify(context), /private|token/);
      throw new Error("Optional hook failed");
    },
    report: (payload: { message: string; filename: string }) => {
      reports += 1;
      assert.equal(payload.filename, "app");
      assert.doesNotMatch(JSON.stringify(payload), /private|token/);
    },
  };
  forwardEditorDiagnostic(false, new TypeError("private"), "/app/private", hooks);
  assert.equal(captures, 0);
  assert.equal(reports, 0);
  forwardEditorDiagnostic(true, new TypeError("private token"), "/app/private", hooks);
  assert.equal(captures, 1);
  assert.equal(reports, 1);
});

test("server recovery has no process-global capture and published editor telemetry is blocked", () => {
  const source = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
  assert.doesNotMatch(source("src/lib/error-capture.ts"), /lastCapturedError|console\.error\s*=/);
  assert.doesNotMatch(source("src/server.ts"), /consumeLastCapturedError|console\.error\(error\)/);
  assert.match(source("src/server.ts"), /response\.status >= 500.*no-store/);
  assert.match(
    source("src/lib/lovable-error-reporting.ts"),
    /import\.meta\.env\.PROD && !lovablePreviewHost/,
  );
});
