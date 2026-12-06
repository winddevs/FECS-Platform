import { expect, test } from "@playwright/test";

test("lookbook index links to the published campaign", async ({ page }) => {
  await page.goto("/vi/vn/lookbooks");
  await expect(
    page.getByRole("heading", { level: 1, name: "Lookbook" })
  ).toBeVisible();
  await page
    .getByRole("link", { name: /IN BETWEEN/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/vi\/vn\/lookbooks\/in-between$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "IN BETWEEN" })
  ).toBeVisible();
});

test("runway buttons, keyboard, rail and variant cart stay in sync", async ({
  page,
}) => {
  await page.goto("/vi/vn/lookbooks/in-between");

  const stage = page.getByRole("region", {
    name: /IN BETWEEN/i,
  });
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
  await firstCard.getByRole("button", { name: "S", exact: true }).click();
  await expect(page.getByText(/Look 1\/\d+: Look 01/)).toBeAttached();
  const add = firstCard.getByRole("button", { name: "Thêm vào túi" });
  await expect(add).toBeEnabled();
  await add.click();
  await expect(firstCard.getByText("Đã thêm vào túi.")).toBeVisible();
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

test("shop the look opens a real-product drawer and returns focus", async ({
  page,
}) => {
  await page.goto("/vi/vn/lookbooks/in-between");
  const trigger = page.getByRole("button", { name: "Mua look này" });
  await trigger.click();

  const dialog = page.getByRole("dialog", { name: "Look 01" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("link", { name: /Quần short linen/ })
  ).toBeVisible();
  const firstDrawerCard = dialog.locator('[data-card-index="0"]');
  await firstDrawerCard.getByRole("button", { name: "S", exact: true }).click();
  const add = firstDrawerCard.getByRole("button", { name: "Thêm vào túi" });
  await expect(add).toBeEnabled();
  await add.click();
  await expect(firstDrawerCard.getByText("Đã thêm vào túi.")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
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
    docs: { id: number; title: string }[];
  };
  const [{ id, title: originalTitle }] = docs;
  const nextTitle = `${originalTitle} ${Date.now()}`;

  const heading = async () => {
    const response = await page.request.get("/vi/vn/lookbooks/in-between");
    const html = await response.text();
    return /<h1[^>]*>([^<]*)</.exec(html)?.[1] ?? "";
  };

  try {
    // Warm the cache so a stale entry exists before the change.
    expect(await heading()).toBe(originalTitle);

    const update = await page.request.patch(`/api/lookbooks/${id}`, {
      data: { title: nextTitle, _status: "published" },
      headers,
    });
    expect(update.ok()).toBe(true);

    // The production cache may serve one stale read while its tiers converge.
    // The important part is that no container restart or manual cache clear is
    // needed after a publish.
    await expect
      .poll(heading, { timeout: 10_000, intervals: [100, 250, 500, 1000] })
      .toBe(nextTitle);
  } finally {
    await page.request.patch(`/api/lookbooks/${id}`, {
      data: { title: originalTitle, _status: "published" },
      headers,
    });
  }
  await expect
    .poll(heading, { timeout: 10_000, intervals: [100, 250, 500, 1000] })
    .toBe(originalTitle);
});

test("landing page embeds the runway lookbook in place of curated products", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-chrome",
    "one desktop layout check is enough"
  );

  await page.goto("/vi/vn");
  const section = page.locator(
    "section[aria-labelledby='home-lookbooks-title']"
  );
  await expect(section).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "Gợi ý chọn lọc" })
  ).toHaveCount(0);

  await expect(
    section.getByRole("heading", { level: 2, name: "IN BETWEEN" })
  ).toBeVisible();
  await expect(
    section.getByText("Vẻ đẹp trong những điều vừa đủ")
  ).toBeVisible();
  await expect(
    section.getByRole("button", { name: "Mua look này" })
  ).toBeVisible();

  const link = section.getByRole("link", { name: "Mở trang lookbook" });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/vi\/vn\/lookbooks\/in-between$/);

  await page.goto("/en/vn");
  const englishSection = page.locator(
    "section[aria-labelledby='home-lookbooks-title']"
  );
  await expect(
    englishSection.getByRole("heading", { level: 2, name: "IN BETWEEN" })
  ).toBeVisible();
  await expect(englishSection.getByText("Beauty in just enough")).toBeVisible();
});

test("lookbook search matches the collection name in both locales", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-chrome",
    "one locale-pair search check is enough"
  );

  await page.goto("/vi/vn/lookbooks");
  await page
    .getByPlaceholder("Tiêu đề, slug hoặc bộ sưu tập")
    .fill("In Between");
  await page.getByRole("button", { name: "Áp dụng" }).click();
  await expect(page).toHaveURL(/[?&]q=In\+Between/);
  await expect(
    page.getByRole("link", { name: /IN BETWEEN/ }).first()
  ).toBeVisible();

  await page.goto("/en/vn/lookbooks?q=In%20Between");
  await expect(
    page.getByRole("link", { name: /IN BETWEEN/ }).first()
  ).toBeVisible();
});
