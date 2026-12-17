import { test, expect } from "@playwright/test";

const origin = "http://127.0.0.1:4179";

test.beforeEach(async ({ context }) => {
  // Tests never send real authentication, scoring, analytics or payment requests.
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) await route.continue();
    else await route.abort();
  });
});

test("create, score and search a fictional device match", async ({ page }) => {
  await page.goto("/app");
  const main = page.locator("main");
  await expect(main.getByRole("heading", { name: "Your matches" })).toBeVisible();
  await main.getByRole("button", { name: "New match", exact: true }).click();
  await main.getByPlaceholder("Enter home team").fill("Practice North");
  await main.getByPlaceholder("Enter away team").fill("Practice South");
  await main.locator("textarea").nth(0).fill("Batter One\nBatter Two\nBatter Three");
  await main.locator("textarea").nth(1).fill("Bowler One\nBowler Two\nBowler Three");
  await main.getByRole("button", { name: "Start scoring", exact: true }).click();
  await page.getByRole("button", { name: "4 runs", exact: true }).click();
  await page.getByRole("button", { name: "Back to matches", exact: true }).click();
  await expect(main.getByText("4/0", { exact: true })).toBeVisible();
  const search = main.getByRole("searchbox", { name: "Find a match" });
  await search.fill("No such team");
  await expect(main.getByText("No matches fit these filters.")).toBeVisible();
  await search.fill("Practice North");
  await expect(
    main.getByRole("button", { name: /Open Practice North versus Practice South/ }),
  ).toBeVisible();
  const card = main.locator("article.match-card");
  const box = await card.boundingBox();
  expect(box).not.toBeNull();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width + 1);
  await expect(main.getByRole("button", { name: /Download private backup for/ })).toBeVisible();
  // The actual local save must survive a page reload on each browser.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const raw = localStorage.getItem("criclume.matches.v1");
        return Boolean(
          raw &&
          raw.includes("Practice North") &&
          JSON.parse(raw)[0]?.innings?.[0]?.deliveries?.length === 1,
        );
      }),
    )
    .toBe(true);
  await page.reload();
  await expect(main.getByText("4/0", { exact: true })).toBeVisible();
  await expect(
    main.getByRole("button", { name: /Open Practice North versus Practice South/ }),
  ).toBeVisible();
});

test("practice code and organisation/role switching stay in the fictional workspace", async ({
  page,
}) => {
  await page.goto("/demo");
  await page.getByLabel("Demo code").fill("CRICLUME");
  await page.getByRole("button", { name: "Enter training centre" }).click();
  await expect(page.getByText("Training mode", { exact: true })).toBeVisible();
  const organisation = page.getByLabel("Practice organisation");
  await organisation.selectOption("demo-5");
  await expect(page.getByRole("heading", { name: "Boundary Academy", exact: true })).toBeVisible();
  const role = page.getByLabel("Practice as");
  await role.selectOption("scorer");
  await expect(role).toHaveValue("scorer");
  await expect(page.getByText("Training mode", { exact: true })).toBeVisible();
  expect(new URL(page.url()).origin).toBe(origin);
});

test("language preference remains accessible and persists across a page reload", async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("language-test-started")) {
      localStorage.setItem("criclume-lang", "__proto__");
      sessionStorage.setItem("language-test-started", "yes");
    }
  });
  await page.goto("/");
  const language = page.locator('select[aria-label="Language"]:visible').first();
  await expect(language).toBeVisible();
  await language.selectOption("fr");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(language).toHaveValue("fr");
  await page.reload();
  await expect(language).toHaveValue("fr");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await page.goto("/app");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("a loaded scorer continues offline and restores a separate private backup", async ({
  page,
  context,
}) => {
  await page.goto("/app");
  const main = page.locator("main");
  await expect(main.getByRole("heading", { name: "Your matches" })).toBeVisible();
  await main.getByRole("button", { name: "New match", exact: true }).click();
  await main.getByPlaceholder("Enter home team").fill("Offline North");
  await main.getByPlaceholder("Enter away team").fill("Offline South");
  await main.locator("textarea").nth(0).fill("Batter One\nBatter Two\nBatter Three");
  await main.locator("textarea").nth(1).fill("Bowler One\nBowler Two\nBowler Three");
  await main.getByRole("button", { name: "Start scoring", exact: true }).click();
  await expect(page.getByRole("button", { name: "4 runs", exact: true })).toBeVisible();
  await context.setOffline(true);
  try {
    await page.getByRole("button", { name: "4 runs", exact: true }).click();
    await page.getByRole("button", { name: "2 runs", exact: true }).click();
    await page.getByRole("button", { name: "Undo last ball", exact: true }).click();
    await page.getByRole("button", { name: "Back to matches", exact: true }).click();
    await expect(main.getByText("4/0", { exact: true })).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const rows = JSON.parse(localStorage.getItem("criclume.matches.v1") ?? "[]");
          return rows[0]?.innings?.[0]?.deliveries?.length;
        }),
      )
      .toBe(1);
  } finally {
    await context.setOffline(false);
  }
  await page.reload();
  await expect(main.getByText("4/0", { exact: true })).toBeVisible();
  const download = page.waitForEvent("download");
  await main.getByRole("button", { name: /Download private backup for/ }).click();
  const backup = await download;
  const file = await backup.path();
  expect(file).not.toBeNull();
  const more = main.locator("#scorer-more");
  await more.locator("summary").click();
  await more.locator('input[type="file"]').setInputFiles(file);
  await expect(more.getByRole("button", { name: "Import 1 local copy" })).toBeVisible();
  await expect(main.locator("article.match-card")).toHaveCount(1);
  await more.getByRole("button", { name: "Import 1 local copy" }).click();
  await expect(main.locator("article.match-card")).toHaveCount(2);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const rows = JSON.parse(localStorage.getItem("criclume.matches.v1") ?? "[]");
        return (
          rows.length === 2 &&
          new Set(rows.map((row) => row.id)).size === 2 &&
          rows.some((row) => row.id.startsWith("restored-")) &&
          rows.every((row) => row.innings[0].deliveries.length === 1)
        );
      }),
    )
    .toBe(true);
  await page.reload();
  await expect(main.locator("article.match-card")).toHaveCount(2);
});

test("completed-over review compares a local scorebook without mutating the match", async ({
  page,
}) => {
  await page.goto("/app");
  const main = page.locator("main");
  await main.getByRole("button", { name: "New match", exact: true }).click();
  await main.getByPlaceholder("Enter home team").fill("Review North");
  await main.getByPlaceholder("Enter away team").fill("Review South");
  await main.locator("textarea").nth(0).fill("Batter One\nBatter Two\nBatter Three");
  await main.locator("textarea").nth(1).fill("Bowler One\nBowler Two\nBowler Three");
  await main.getByRole("button", { name: "Start scoring", exact: true }).click();
  for (let i = 0; i < 6; i++)
    await page.getByRole("button", { name: "1 run", exact: true }).click();
  const review = page.getByRole("region", { name: "Completed over review" });
  await expect(review.getByText("6/0 · 1.0", { exact: true })).toBeVisible();
  await review.getByText("Compare with an independent scorebook", { exact: true }).click();
  await review.getByLabel("Scorebook runs").fill("7");
  await review.getByLabel("Scorebook wickets").fill("0");
  await expect(review.getByRole("status")).toContainText("Totals differ");
  await review.getByLabel("Scorebook runs").fill("6");
  await expect(review.getByRole("status")).toHaveText("Recorded totals match your entries.");
  await page.getByRole("button", { name: "Undo last ball", exact: true }).click();
  await expect(review).toHaveCount(0);
});

test("public discovery pages have stable canonical addresses and real role links", async ({
  page,
}) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  expect(new URL(page.url()).search).toBe("");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://criclume.com/",
  );
  await expect(page.locator('a[href="/cricket-scoring-app"]')).toBeVisible();
  await page.locator('a[href="/cricket-scoring-app"]').click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Score cricket, one ball at a time" }),
  ).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://criclume.com/cricket-scoring-app",
  );
  await expect(page.getByRole("link", { name: "Start free scoring" })).toHaveAttribute(
    "href",
    "/app",
  );
  await page.goto("/pricing");
  await expect(page.getByRole("heading", { level: 1, name: "CricLume pricing" })).toBeVisible();
  await expect(page.getByLabel("Select your country")).toBeEnabled();
  await page.getByLabel("Select your country").selectOption("PK");
  await expect(page.getByText("₨25,000", { exact: false }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Select your country")).toHaveValue("PK");
  await page.goto("/demo");
  await expect(page.getByLabel("Demo code")).toHaveValue("CRICLUME");
  await page.getByRole("button", { name: "Enter training centre" }).click();
  await page.getByLabel("Practice as").selectOption("scorer");
  await expect(page.getByRole("button", { name: "Start practice match" })).toBeVisible();
  await page.getByRole("button", { name: "Start practice match" }).click();
  await expect(page.getByText("0/0", { exact: true }).first()).toBeVisible();
});
