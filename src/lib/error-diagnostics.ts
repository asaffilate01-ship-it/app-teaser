import { monitoringRouteGroup } from "./monitoring-policy.ts";

const allowedErrorNames = new Set([
  "Error",
  "TypeError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "AbortError",
  "TimeoutError",
]);

/** Do not stringify thrown objects, inspect causes, messages, stacks, URLs or user data. */
export function errorCategory(error: unknown): string {
  try {
    if (error instanceof Response) return "HttpResponse";
    if (error instanceof Error) {
      const name = error.name;
      if (typeof name === "string" && allowedErrorNames.has(name)) return name;
    }
  } catch {
    // A thrown proxy or custom accessor must not break the recovery path.
  }
  return "ApplicationError";
}

export function runtimeDiagnostic(error: unknown, pathname: string) {
  return {
    category: errorCategory(error),
    routeGroup: monitoringRouteGroup(pathname),
    message: "CricLume application request failed.",
  };
}

type EditorHooks = {
  capture?: (error: Error, context: Record<string, string>) => void;
  report?: (payload: { message: string; filename: string }) => void;
};

/** Preview instrumentation is optional, redacted and isolated from the error boundary. */
export function forwardEditorDiagnostic(
  enabled: boolean,
  error: unknown,
  pathname: string,
  hooks: EditorHooks,
) {
  if (!enabled) return;
  const diagnostic = runtimeDiagnostic(error, pathname);
  if (hooks.capture) {
    try {
      const safe = new Error(diagnostic.message);
      safe.name = diagnostic.category;
      safe.stack = undefined;
      hooks.capture(safe, {
        source: "react_error_boundary",
        routeGroup: diagnostic.routeGroup,
      });
    } catch {
      // Optional preview telemetry must never stop recovery.
    }
  }
  try {
    hooks.report?.({
      message: diagnostic.category + ": " + diagnostic.message,
      filename: diagnostic.routeGroup,
    });
  } catch {
    // The second hook is independent of the first.
  }
}
