import { forwardEditorDiagnostic } from "./error-diagnostics";
import { lovablePreviewHost } from "./sw-guard";

type LovableErrorOptions = {
  mechanism?: "manual" | "onerror" | "unhandledrejection" | "react_error_boundary";
  handled?: boolean;
  severity?: "error" | "warning" | "info";
};

type LovableEvents = {
  captureException?: (
    error: unknown,
    context?: Record<string, unknown>,
    options?: LovableErrorOptions,
  ) => void;
};

declare global {
  interface Window {
    __lovableEvents?: LovableEvents;
    __lovableReportRuntimeError?: (payload: {
      message: string;
      stack?: string;
      filename?: string;
    }) => void;
  }
}

export function reportLovableError(error: unknown) {
  if (typeof window === "undefined") return;
  if (import.meta.env.PROD && !lovablePreviewHost(window.location.hostname)) return;

  // Never invoke editor telemetry on the published site. Preview hooks receive
  // only a synthetic exception category and broad route group, not the original.
  forwardEditorDiagnostic(true, error, window.location.pathname, {
    capture: (safe, context) =>
      window.__lovableEvents?.captureException?.(safe, context, {
        mechanism: "react_error_boundary",
        handled: false,
        severity: "error",
      }),
    report: (payload) => window.__lovableReportRuntimeError?.(payload),
  });
}
