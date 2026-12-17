import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  homeDescription,
  productPageList,
  publicPageHead,
  publicSectionLinks,
} from "../src/lib/public-product-pages.ts";

test("public discovery routes have unique canonical URLs, useful copy and sitemap entries", () => {
  const sitemap = readFileSync("public/sitemap.xml", "utf8");
  const paths = new Set<string>();
  const titles = new Set<string>();
  for (const page of productPageList) {
    assert.ok(!paths.has(page.path));
    paths.add(page.path);
    assert.ok(!titles.has(page.title));
    titles.add(page.title);
    assert.equal(page.steps.length, 3);
    assert.ok(page.description.length <= 160 && page.description.length >= 65);
    assert.ok(page.readiness.length > 40);
    const head = publicPageHead(page);
    assert.equal(head.links[0]?.href, "https://criclume.com" + page.path);
    assert.ok(sitemap.includes("<loc>https://criclume.com" + page.path + "</loc>"));
    const route = readFileSync("src/routes" + page.path + ".tsx", "utf8");
    assert.match(route, /PublicProductPage/);
    assert.doesNotMatch(route, /redirect\(/);
    assert.doesNotMatch(page.path, /demo|platform|\/app/);
    assert.ok(["/app", "/platform", "/demo", "/live"].includes(page.action.href));
  }
  assert.equal(paths.size, 7);
  assert.ok(homeDescription.length <= 160);
});

test("public marketing index does not advertise private or practice routes", () => {
  const sitemap = readFileSync("public/sitemap.xml", "utf8");
  for (const path of ["/app", "/platform", "/demo", "/camera", "/director"]) {
    assert.ok(!sitemap.includes("https://criclume.com" + path));
  }
  assert.equal(publicSectionLinks.home, "/");
  for (const section of ["features", "screens", "pricing", "faq"] as const) {
    assert.equal(publicSectionLinks[section], "/" + section);
    assert.ok(sitemap.includes("<loc>https://criclume.com/" + section + "</loc>"));
  }
});
