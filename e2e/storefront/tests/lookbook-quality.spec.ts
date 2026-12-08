import { expect, test } from "@playwright/test";

declare global {
  interface Window {
    __lookbookQuality: { lcp: number; cls: number };
  }
}

const viewports = [
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet-breakpoint", width: 820, height: 1180 },
  { name: "desktop", width: 1440, height: 900 },
];

for (const viewport of viewports) {
  test(`Runway fits ${viewport.name} without layout shift or overflow`, async ({
    page,
  }) => {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.addInitScript(() => {
      window.__lookbookQuality = { lcp: 0, cls: 0 };
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          window.__lookbookQuality.lcp = entry.startTime;
        }
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & {
            hadRecentInput?: boolean;
            value?: number;
          };
          if (!shift.hadRecentInput) {
            window.__lookbookQuality.cls += shift.value ?? 0;
          }
        }
      }).observe({ type: "layout-shift", buffered: true });
    });

    await page.goto("/vi/vn/lookbooks/in-between");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(750);

    const root = page.locator('[data-variant="page"]');
    await expect(root).toBeVisible();
    const box = await root.boundingBox();
    expect(box).not.toBeNull();
    expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBeLessThanOrEqual(
      viewport.height + 1
    );

    const horizontalOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(horizontalOverflow).toBe(false);
    expect(pageErrors).toEqual([]);

    const metrics = await page.evaluate(() => window.__lookbookQuality);
    expect(metrics.cls).toBeLessThan(0.1);
    expect(metrics.lcp).toBeLessThan(2500);
  });
}

const cardViewports = [
  { name: "desktop", width: 1440, height: 900, minImageShare: 0.4 },
  { name: "mobile", width: 390, height: 844, minImageShare: 0.3 },
];

const LOOKBOOK_PATH = "/vi/vn/lookbooks/in-between";
// Reference geometry: rail = 372 / 1600 of the viewport, three equal cards.
const REFERENCE_RAIL_RATIO = 372 / 1600;
const PX_TOLERANCE = 2;

test("desktop layout follows the reference runway", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(LOOKBOOK_PATH);

  const stage = page.locator("[data-active-look]");
  const rail = page.getByRole("complementary", { name: /Mua look này/u });
  await expect(stage).toBeVisible();
  await expect(rail).toBeVisible();

  const stageBox = await stage.boundingBox();
  const railBox = await rail.boundingBox();
  expect(stageBox).not.toBeNull();
  expect(railBox).not.toBeNull();
  if (!(stageBox && railBox)) return;

  // Rail width and the three equal, contiguous cards.
  expect(
    Math.abs(railBox.width - 1440 * REFERENCE_RAIL_RATIO)
  ).toBeLessThanOrEqual(PX_TOLERANCE);
  const cards = rail.locator("[data-card-index]:not([inert])");
  await expect(cards).toHaveCount(3);
  const boxes = await Promise.all(
    (await cards.all()).map((card) => card.boundingBox())
  );
  boxes.forEach((box, index) => {
    expect(box).not.toBeNull();
    expect(
      Math.abs((box?.height ?? 0) - railBox.height / 3)
    ).toBeLessThanOrEqual(PX_TOLERANCE);
    expect(
      Math.abs((box?.y ?? 0) - (railBox.y + (railBox.height / 3) * index))
    ).toBeLessThanOrEqual(PX_TOLERANCE);
  });

  // Title top-left, look label bottom-left, controls bottom-right, hint centred.
  const title = await page.getByRole("heading", { level: 1 }).boundingBox();
  const label = await page
    .getByRole("heading", { level: 2, name: "Look 01" })
    .boundingBox();
  const next = await page
    .getByRole("button", { name: "Look tiếp theo" })
    .boundingBox();
  const hint = await page.getByText("Kéo hoặc cuộn để khám phá").boundingBox();
  expect(title && label && next && hint).toBeTruthy();
  if (!(title && label && next && hint)) return;

  expect(title.x - stageBox.x).toBeLessThan(stageBox.width * 0.08);
  expect(title.y - stageBox.y).toBeLessThan(stageBox.height * 0.15);
  expect(label.x - stageBox.x).toBeLessThan(stageBox.width * 0.08);
  expect(label.y - stageBox.y).toBeGreaterThan(stageBox.height * 0.8);
  expect(stageBox.x + stageBox.width - (next.x + next.width)).toBeLessThan(
    stageBox.width * 0.05
  );
  expect(next.y - stageBox.y).toBeGreaterThan(stageBox.height * 0.88);
  expect(
    Math.abs(hint.x + hint.width / 2 - (stageBox.x + stageBox.width / 2))
  ).toBeLessThanOrEqual(PX_TOLERANCE);

  // The reference has no counter between the buttons and no rail heading.
  await expect(page.getByText("01 / 06")).toHaveCount(0);
  const scrolled = await rail.evaluate((element) => {
    element.scrollTop = 80;
    return element.scrollTop;
  });
  expect(scrolled).toBe(0);
});

test("mobile rail is a horizontal strip of fixed-width cards", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(LOOKBOOK_PATH);
  const rail = page.getByRole("complementary", { name: /Mua look này/u });
  await expect(rail).toBeVisible();

  const railBox = await rail.boundingBox();
  expect(railBox?.height).toBe(190);
  const cards = rail.locator("[data-card-index]:not([inert])");
  expect(await cards.count()).toBeGreaterThanOrEqual(2);
  for (const card of await cards.all()) {
    const box = await card.boundingBox();
    expect(box?.width).toBe(160);
    expect(box?.height).toBe(190);
  }

  await page.getByRole("button", { name: "Look tiếp theo" }).click();
  await expect(rail.locator('[data-card-index="2"]')).toHaveCSS(
    "transform",
    "matrix(1, 0, 0, 1, 0, 0)"
  );
});

test("rail images are loaded before their card slides into view", async ({
  page,
}) => {
  await page.goto(LOOKBOOK_PATH);
  await page.waitForLoadState("networkidle");

  const images = page.locator("aside [data-card-index] img");
  expect(await images.count()).toBeGreaterThan(3);
  const pending = await images.evaluateAll(
    (nodes) =>
      nodes.filter(
        (node) =>
          !(node as HTMLImageElement).complete ||
          (node as HTMLImageElement).naturalWidth === 0
      ).length
  );
  expect(pending).toBe(0);
});

test("the look number rolls with the runway", async ({ page }) => {
  await page.goto(LOOKBOOK_PATH);
  const strip = page.locator('[class*="numberStrip"]');
  const windowBox = page.locator('[class*="numberWindow"]');
  await expect(strip).toBeAttached();
  await expect(strip).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");

  await page.getByRole("button", { name: "Look tiếp theo" }).click();
  const line = (await windowBox.boundingBox())?.height ?? 0;
  expect(line).toBeGreaterThan(0);
  await expect(strip).toHaveCSS("transform", `matrix(1, 0, 0, 1, 0, -${line})`);
});

test("wheel over the rail advances the runway like the stage", async ({
  page,
}) => {
  test.skip(
    (page.viewportSize()?.width ?? 0) < 1000,
    "mouse-driven reference interaction"
  );
  await page.goto(LOOKBOOK_PATH);
  const stage = page.locator("[data-active-look]");
  const rail = page.getByRole("complementary", { name: /Mua look này/u });
  await expect(stage).toHaveAttribute("data-active-look", "look-local-1");

  const box = await rail.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(
    (box?.x ?? 0) + (box?.width ?? 0) / 2,
    (box?.y ?? 0) + (box?.height ?? 0) / 2
  );
  for (let index = 0; index < 4; index += 1) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(40);
  }
  await expect(stage).toHaveAttribute("data-active-look", "look-local-2");
  await expect(rail.locator('[data-card-index="2"]')).toHaveCSS(
    "transform",
    "matrix(1, 0, 0, 1, 0, 0)"
  );
});

test("size picker opens over the card and closes with Escape", async ({
  page,
}) => {
  await page.goto(LOOKBOOK_PATH);
  const card = page.locator('[data-card-index="0"]');
  const open = card.getByRole("button", { name: "Chọn biến thể" });
  await open.click();

  const picker = card.getByRole("group", { name: "Chọn biến thể" });
  await expect(picker).toBeVisible();
  await expect(
    card.getByRole("button", { name: "S", exact: true })
  ).toBeVisible();
  await expect(
    card.getByRole("button", { name: "Thêm vào túi" })
  ).toBeDisabled();

  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  await expect(open).toBeFocused();
});

test("Shop the look lists every product of the look in a drawer", async ({
  page,
}) => {
  await page.goto(LOOKBOOK_PATH);
  const trigger = page.getByRole("button", { name: "Mua look này" });
  await trigger.click();

  const drawer = page.getByRole("dialog", { name: /Mua look này/u });
  await expect(drawer).toBeVisible();

  // The close button must be reachable, not under the sticky site header.
  // Poll: the drawer slides in over a quarter of a second.
  const close = drawer.getByRole("button", { name: "Đóng bảng" });
  await expect(close).toBeVisible();
  await expect
    .poll(() =>
      close.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const hit = document.elementFromPoint(
          box.x + box.width / 2,
          box.y + box.height / 2
        );
        return Boolean(hit && (hit === element || element.contains(hit)));
      })
    )
    .toBe(true);
  await expect(drawer.getByRole("article")).toHaveCount(2);
  await expect(
    drawer.getByRole("link", { name: /Quần short linen/u })
  ).toHaveAttribute("href", "/vi/vn/products/tailored-shorts");

  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

for (const viewport of cardViewports) {
  test(`every visible rail card shows its add button and a real product image on ${viewport.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await page.goto("/vi/vn/lookbooks/in-between");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600);

    const report = await page.evaluate(() => {
      const rail = document.querySelector("aside");
      const railBox = rail?.getBoundingClientRect();
      return [...document.querySelectorAll<HTMLElement>("[data-card-index]")]
        .filter((card) => {
          // A card cut by the edge of a scrolling rail is partly visible by
          // design; only cards fully inside the rail must be complete.
          const box = card.getBoundingClientRect();
          return (
            !card.inert &&
            !!railBox &&
            box.left >= railBox.left - 1 &&
            box.right <= railBox.right + 1 &&
            box.top >= railBox.top - 1 &&
            box.bottom <= railBox.bottom + 1
          );
        })
        .map((card) => {
          const cardBox = card.getBoundingClientRect();
          const button = card.querySelector<HTMLElement>("button[aria-label]");
          const image = card.querySelector<HTMLImageElement>("img");
          const buttonBox = button?.getBoundingClientRect();
          const imageBox = image?.getBoundingClientRect();
          return {
            // elementFromPoint ignores nothing: a button cut off by an
            // ancestor's overflow is not hit at its centre.
            buttonInsideCard:
              !!button &&
              !!buttonBox &&
              buttonBox.top >= cardBox.top - 1 &&
              buttonBox.bottom <= cardBox.bottom + 1 &&
              [
                [0.5, 0.5],
                [0.5, 0.15],
                [0.5, 0.85],
              ].every(([fx, fy]) => {
                const hit = document.elementFromPoint(
                  buttonBox.left + buttonBox.width * fx,
                  buttonBox.top + buttonBox.height * fy
                );
                return !!hit && (hit === button || button.contains(hit));
              }),
            buttonInsideRail:
              !!buttonBox &&
              !!railBox &&
              buttonBox.bottom <= railBox.bottom + 1,
            imageLoaded: !!image && image.naturalWidth > 0,
            imageHeight: Math.round(imageBox?.height ?? 0),
            cardHeight: Math.round(cardBox.height),
          };
        });
    });

    expect(report.length).toBeGreaterThan(0);
    for (const card of report) {
      expect(card.buttonInsideCard).toBe(true);
      expect(card.imageLoaded).toBe(true);
      // The image must use most of the card, not float as a small thumbnail.
      expect(card.imageHeight).toBeGreaterThan(
        card.cardHeight * viewport.minImageShare
      );
    }
  });
}
