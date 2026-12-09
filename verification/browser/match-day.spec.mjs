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
