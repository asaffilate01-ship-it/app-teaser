// Historical module retained as a pure compatibility boundary.
// Do not patch console.error or retain exceptions in module-level state: an SSR
// isolate can handle several tenants concurrently.
import { errorCategory } from "./error-diagnostics.ts";

export function describeError(error: unknown): string {
  return "CricLume application request failed (" + errorCategory(error) + ").";
}
