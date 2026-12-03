import assert from "node:assert/strict";
import test from "node:test";
import { brandedEmailRedirect, safeInviteRedirect } from "../src/lib/invite-redirect.ts";

test("auth emails keep the intended route without a preview hostname or URL fragment", () => {
  const examples = ["/platform", "/camera/room-1", "/director/room-2", "/umpire", "/sponsor-desk"];
  for (const path of examples) {
    assert.equal(
      brandedEmailRedirect(`https://preview.example.com${path}?redirect=elsewhere#token`),
      `https://criclume.com${path}`,
    );
  }
});

test("email redirects reject unknown routes and unsafe URL schemes", () => {
  for (const destination of [
    "not a URL",
    "javascript:alert(1)",
    "https://user:password@example.com/platform",
    "https://example.com/unknown",
  ]) {
    assert.equal(brandedEmailRedirect(destination), "https://criclume.com/platform");
  }
});

test("invitations always open the branded workspace with localhost development preserved", () => {
  assert.equal(safeInviteRedirect("https://preview.example.com"), "https://criclume.com/platform");
  assert.equal(safeInviteRedirect("https://criclume.com"), "https://criclume.com/platform");
  assert.equal(safeInviteRedirect("http://localhost:5173"), "http://localhost:5173/platform");
});
