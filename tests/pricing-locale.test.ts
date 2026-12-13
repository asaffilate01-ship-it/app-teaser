import test from "node:test";
import assert from "node:assert/strict";
import {
  pricingRegionFor,
  regionFromLocale,
  readPricingPreference,
  selectedPricingRegion,
} from "../src/lib/pricing.ts";

test("language tags give a region code", () => {
  assert.equal(regionFromLocale("en-GB"), "GB");
  assert.equal(regionFromLocale("en_US"), "US");
  assert.equal(regionFromLocale("de-DE"), "DE");
  assert.equal(regionFromLocale("zh-Hant-TW"), "TW");
  assert.equal(regionFromLocale("fr"), null);
  assert.equal(regionFromLocale(null), null);
  assert.equal(regionFromLocale(undefined), null);
  assert.equal(regionFromLocale("es-419"), null);
});

test("a visitor in a listed country sees that country's prices by default", () => {
  assert.equal(pricingRegionFor("PK").currency, "PKR");
  assert.equal(pricingRegionFor("IN").currency, "INR");
  assert.equal(pricingRegionFor("AU").currency, "AUD");
  assert.equal(pricingRegionFor("FR").currency, "EUR");
});

test("a visitor in a country not on the list sees GBP", () => {
  assert.equal(pricingRegionFor("BR").currency, "GBP");
  assert.equal(pricingRegionFor("JP", ["en-PK"]).currency, "GBP");
});

test("the visitor's real country wins over their browser language", () => {
  assert.equal(pricingRegionFor("PK", ["en-US"]).currency, "PKR");
});

test("with no country known, the browser language is used, else GBP", () => {
  assert.equal(pricingRegionFor(null, ["en-ZA"]).currency, "ZAR");
  assert.equal(pricingRegionFor(null, ["pt-BR"]).currency, "GBP");
  assert.equal(pricingRegionFor(null, []).currency, "GBP");
});

test("language extensions and private subtags are not country codes", () => {
  assert.equal(regionFromLocale("en-u-ca-gregory"), null);
  assert.equal(regionFromLocale("en-x-us"), null);
  assert.equal(regionFromLocale("en-GB-u-ca-gregory"), "GB");
  assert.equal(regionFromLocale("not_a_valid_locale_tag_!"), null);
});

test("explicit markets survive late country detection and invalid saved values", () => {
  const manual = readPricingPreference("PK");
  assert.equal(selectedPricingRegion(manual, undefined).code, "PK");
  assert.equal(selectedPricingRegion(manual, pricingRegionFor("GB")).code, "PK");
  assert.equal(selectedPricingRegion(undefined, pricingRegionFor("AU")).code, "AU");
  assert.equal(selectedPricingRegion(undefined, undefined).code, "GB");
  assert.equal(readPricingPreference("FR"), undefined);
  assert.equal(readPricingPreference("pk"), undefined);
  assert.equal(readPricingPreference({ code: "PK" }), undefined);
});
