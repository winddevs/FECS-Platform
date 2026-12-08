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

test("shop rail follows runway motion without a native scrollbar", async ({
  page,
}) => {
  await page.goto("/vi/vn/lookbooks/in-between");
  const panel = page.getByRole("complementary", { name: /Mua look này/u });
  const productList = panel.locator('[class*="productList"]');
  await expect(productList).toBeVisible();

  const scrollbar = await productList.evaluate((element) => ({
    width: getComputedStyle(element).scrollbarWidth,
    scrollsVertically: element.scrollHeight > element.clientHeight,
    scrollsHorizontally: element.scrollWidth > element.clientWidth,
  }));
  expect(scrollbar.width).toBe("none");

  if ((page.viewportSize()?.width ?? 0) < 821) {
    expect(scrollbar.scrollsHorizontally).toBe(true);
    const scrollPosition = await productList.evaluate((element) => {
      element.scrollLeft = 120;
      return element.scrollLeft;
    });
    expect(scrollPosition).toBeGreaterThan(0);
    return;
  }

  // The two products in a look stay fully visible instead of being cropped by
  // a native scrollbar. Excess products can still scroll inside the rail.
  expect(scrollbar.scrollsVertically).toBe(false);
  expect(scrollbar.scrollsHorizontally).toBe(false);
  const panelBox = await panel.boundingBox();
  expect(panelBox).not.toBeNull();
  const cards = panel.locator("[data-card-index]");
  expect(await cards.count()).toBeGreaterThan(1);
  for (const card of await cards.all()) {
    const box = await card.boundingBox();
    expect(box).not.toBeNull();
    expect(box?.y ?? 0).toBeGreaterThanOrEqual((panelBox?.y ?? 0) - 1);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(
      (panelBox?.y ?? 0) + (panelBox?.height ?? 0) + 1
    );
  }

  const stage = page.locator("[data-active-look]");
  await expect(stage).toHaveAttribute("data-active-look", "look-local-1");
  const railBox = await panel.boundingBox();
  expect(railBox).not.toBeNull();
  await page.mouse.move(
    (railBox?.x ?? 0) + (railBox?.width ?? 0) * 0.5,
    (railBox?.y ?? 0) + (railBox?.height ?? 0) * 0.5
  );
  for (let index = 0; index < 4; index += 1) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(40);
  }
  await expect(stage).toHaveAttribute("data-active-look", "look-local-2");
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
