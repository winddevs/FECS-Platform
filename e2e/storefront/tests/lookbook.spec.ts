import { expect, test } from "@playwright/test";

// Name of the seeded Medusa collection linked to the local lookbook.
const COLLECTION_NAME = /In Between/iu;

test("a single published lookbook bypasses the index", async ({ page }) => {
  await page.goto("/vi/vn/lookbooks");
  await expect(page).toHaveURL(/\/vi\/vn\/lookbooks\/in-between$/u);
  await expect(
    page.getByRole("heading", { level: 1, name: COLLECTION_NAME })
  ).toBeVisible();
});

test("the heading is the collection name, the same in every language", async ({
  page,
}) => {
  const seen: string[] = [];
  for (const locale of ["vi", "en"]) {
    await page.goto(`/${locale}/vn/lookbooks/in-between`);
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText(COLLECTION_NAME);
    // The CMS lookbook title is no longer what the page is called.
    await expect(heading).not.toHaveText(/Atelier Local 01/iu);
    seen.push((await heading.textContent()) ?? "");

    // Structured data names the page after the collection too. The tab title
    // is left out on purpose: an editor-filled SEO title overrides it.
    const jsonLd = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    expect(jsonLd.join(" ")).toMatch(COLLECTION_NAME);
  }
  // A collection name is a proper noun: identical text in both languages.
  expect(new Set(seen).size).toBe(1);
});

test("runway buttons, keyboard, rail and variant cart stay in sync", async ({
  page,
}) => {
  await page.goto("/vi/vn/lookbooks/in-between");

  const stage = page.getByRole("region", { name: COLLECTION_NAME });
  await expect(stage).toBeVisible();
  await expect(stage).toHaveAttribute("data-active-look", "look-local-1");
  await expect(
    page.getByRole("heading", { name: "Look 01", level: 2 })
  ).toBeVisible();

  await page.getByRole("button", { name: "Look tiếp theo" }).click();
  await expect(stage).toHaveAttribute("data-active-look", "look-local-2");
  await expect(
    page.getByRole("heading", { name: "Look 02", level: 2 })
  ).toBeVisible();

  await stage.focus();
  await page.keyboard.press("ArrowRight");
  await expect(stage).toHaveAttribute("data-active-look", "look-local-3");
  await expect(
    page.getByRole("heading", { name: "Look 03", level: 2 })
  ).toBeVisible();

  await page.getByRole("button", { name: "Look trước" }).click();
  await expect(stage).toHaveAttribute("data-active-look", "look-local-2");

  await page.getByRole("button", { name: "Look trước" }).click();
  await expect(stage).toHaveAttribute("data-active-look", "look-local-1");

  const firstCard = page.locator('[data-card-index="0"]');
  await firstCard.getByRole("button", { name: "Chọn biến thể" }).click();
  await firstCard.getByRole("button", { name: "S", exact: true }).click();
  await expect(page.getByText(/Look 1\/\d+: Look 01/)).toBeAttached();
  const add = firstCard
    .getByRole("group", { name: "Chọn biến thể" })
    .getByRole("button", { name: "Thêm vào túi" });
  await expect(add).toBeEnabled();
  await add.click();
  await expect(page.getByRole("link", { name: "Giỏ hàng (1)" })).toBeVisible();
});

test("Studio readiness panel is available only after admin login", async ({
  page,
}) => {
  const login = await page.request.post("/api/users/login", {
    data: {
      email: "lookbook-qa@local.test",
      password: "LookbookLocal!2026",
    },
  });
  expect(login.ok()).toBe(true);

  const lookup = await page.request.get(
    "/api/lookbooks?where[slug][equals]=in-between&limit=1&depth=0"
  );
  const { docs } = (await lookup.json()) as { docs: { id: number }[] };
  expect(docs.length).toBeGreaterThan(0);
  await page.goto(`/admin/collections/lookbooks/${docs[0].id}`);
  await expect(
    page.getByText("Lookbook Studio", { exact: true }).first()
  ).toBeVisible();
  await expect(page.getByText("Ready to publish.").first()).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Approve revision" }).first()
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Duplicate draft" }).first()
  ).toBeVisible();
});

test("shop the look panel links to products from the active look", async ({
  page,
}) => {
  await page.goto("/vi/vn/lookbooks/in-between");
  const panel = page.getByRole("complementary", {
    name: /Mua look này/u,
  });
  await expect(panel).toBeVisible();
  await expect(
    panel.getByRole("link", { name: /Quần short linen/u })
  ).toHaveAttribute("href", "/vi/vn/products/tailored-shorts");
});

test("wheel and drag follow the reference motion", async ({ page }) => {
  const width = page.viewportSize()?.width ?? 0;
  test.skip(width < 1000, "mouse-driven reference interaction");

  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  await page.goto("/vi/vn/lookbooks/in-between");
  const stage = page.locator("[data-active-look]");
  await expect(stage).toBeVisible();
  const box = await stage.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;

  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5);
  for (let index = 0; index < 4; index += 1) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(40);
  }
  await expect(stage).toHaveAttribute("data-active-look", "look-local-2");
  await expect(page.locator('[data-card-index="2"]')).toHaveCSS(
    "transform",
    "matrix(1, 0, 0, 1, 0, 0)"
  );

  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(
    box.x + box.width * 0.5 + box.width * 0.2,
    box.y + box.height * 0.5,
    { steps: 8 }
  );
  await page.mouse.up();
  await expect(stage).toHaveAttribute("data-active-look", "look-local-3");
  expect(
    consoleErrors.filter((message) => message.includes("preventDefault"))
  ).toEqual([]);
});

test("a published change is visible without recreating the server", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-chrome",
    "mutates shared content; run once"
  );

  const login = await page.request.post("/api/users/login", {
    data: { email: "lookbook-qa@local.test", password: "LookbookLocal!2026" },
  });
  expect(login.ok()).toBe(true);
  // Payload ignores the session cookie on non-browser requests (CSRF allow
  // list and no Origin header), so the writes authenticate with the token.
  const { token } = (await login.json()) as { token: string };
  const headers = { Authorization: `JWT ${token}` };

  const lookup = await page.request.get(
    "/api/lookbooks?where[slug][equals]=in-between&limit=1&depth=0",
    { headers }
  );
  const { docs } = (await lookup.json()) as {
    docs: { id: number; description: string }[];
  };
  const [{ id, description: originalDescription }] = docs;
  const nextDescription = `${originalDescription} ${Date.now()}`;

  // The page title now comes from the Medusa collection, so a CMS edit is
  // observed through the description, which the CMS still owns.
  const description = async () => {
    const response = await page.request.get("/vi/vn/lookbooks/in-between");
    const html = await response.text();
    return /<p class="[^"]*description[^"]*">([^<]*)</.exec(html)?.[1] ?? "";
  };

  try {
    // Warm the cache so a stale entry exists before the change.
    expect(await description()).toBe(originalDescription);

    const update = await page.request.patch(`/api/lookbooks/${id}`, {
      data: { description: nextDescription, _status: "published" },
      headers,
    });
    expect(update.ok()).toBe(true);

    // The production cache may serve one stale read while its tiers converge.
    // The important part is that no container restart or manual cache clear is
    // needed after a publish.
    await expect
      .poll(description, {
        timeout: 10_000,
        intervals: [100, 250, 500, 1000],
      })
      .toBe(nextDescription);
  } finally {
    await page.request.patch(`/api/lookbooks/${id}`, {
      data: { description: originalDescription, _status: "published" },
      headers,
    });
  }
  await expect
    .poll(description, { timeout: 10_000, intervals: [100, 250, 500, 1000] })
    .toBe(originalDescription);
});

test("landing page links to the lookbook from selected pieces", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-chrome",
    "one desktop layout check is enough"
  );

  await page.goto("/vi/vn");
  const section = page.locator(
    "section[data-landing-section='selected-pieces']"
  );
  await expect(section).toBeVisible();
  await expect(
    page.locator("section[aria-labelledby='home-lookbooks-title']")
  ).toHaveCount(0);
  await expect(
    section.getByRole("heading", { level: 2, name: "Thiết kế tuyển chọn" })
  ).toBeVisible();

  const link = section.getByRole("link", { name: "Mua theo Look" });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/vi\/vn\/lookbooks\/in-between$/u);

  await page.goto("/en/vn");
  const englishSection = page.locator(
    "section[data-landing-section='selected-pieces']"
  );
  await expect(
    englishSection.getByRole("heading", {
      level: 2,
      name: "Selected pieces",
    })
  ).toBeVisible();
  await expect(
    englishSection.getByRole("link", { name: "Shop the look" })
  ).toHaveAttribute("href", /\/en\/vn\/lookbooks\/in-between$/u);
});

test("lookbook search matches the collection name in both locales", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-chrome",
    "one locale-pair search check is enough"
  );

  await page.goto("/vi/vn/lookbooks?q=In");
  await page
    .getByPlaceholder("Tiêu đề, slug hoặc bộ sưu tập")
    .fill("In Between");
  await page.getByRole("button", { name: "Áp dụng" }).click();
  await expect(page).toHaveURL(/[?&]q=In\+Between/);
  await expect(
    page
      .locator("main")
      .getByRole("link", { name: /Atelier Local 01/iu })
      .first()
  ).toBeVisible();

  await page.goto("/en/vn/lookbooks?q=In%20Between");
  await expect(
    page
      .locator("main")
      .getByRole("link", { name: /Atelier Local 01/iu })
      .first()
  ).toBeVisible();
});
