import assert from "node:assert/strict";
import test from "node:test";
import {
  isSupportedLanguage,
  preferredLanguage,
  readLanguage,
} from "../src/lib/language-preference.ts";

test("only the five supported language keys can select translations", () => {
  for (const value of ["__proto__", "constructor", "toString", "ur", null, 1])
    assert.equal(isSupportedLanguage(value), false);
  assert.equal(preferredLanguage("nl", "en-GB"), "nl");
  assert.equal(preferredLanguage("__proto__", "fr-FR"), "fr");
  assert.equal(preferredLanguage(null, "de-DE"), "de");
  assert.equal(preferredLanguage(null, "ur-PK"), "en");
});

test("blocked preference storage falls back to the browser language", () => {
  assert.equal(
    readLanguage(
      {
        getItem: () => {
          throw new Error("Blocked");
        },
      },
      "af-ZA",
    ),
    "af",
  );
});
