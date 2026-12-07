import { expect, test } from "@playwright/test";

const LOOKBOOK_PATH = "/vi/vn/lookbooks/in-between";

test("runway fills the viewport below the current header", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(LOOKBOOK_PATH);

  const header = page.locator(".sf-header");
  const runway = page.locator('[data-variant="page"]');
  await expect(runway).toBeVisible();

  const [headerBox, runwayBox] = await Promise.all([
    header.boundingBox(),
    runway.boundingBox(),
  ]);
  expect(headerBox).not.toBeNull();
  expect(runwayBox).not.toBeNull();
  if (!headerBox || !runwayBox) return;

  expect(
    Math.abs(runwayBox.y - (headerBox.y + headerBox.height))
  ).toBeLessThanOrEqual(1);
  expect(Math.abs(runwayBox.y + runwayBox.height - 1000)).toBeLessThanOrEqual(
    1
  );
});

test("models use measured ground anchors instead of floating fallbacks", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(LOOKBOOK_PATH);

  const activeModel = page.locator(
    '[data-look-index="0"][aria-hidden="false"]'
  );
  await expect(activeModel).toHaveCount(1);

  const anchor = await activeModel.evaluate((element) => ({
    x: element.style.getPropertyValue("--anchor-x"),
    y: element.style.getPropertyValue("--anchor-y"),
    factor: element.style.getPropertyValue("--image-factor"),
  }));
  expect(anchor.x).not.toBe("-50%");
  expect(anchor.y).not.toBe("-100%");
  expect(anchor.factor).not.toBe("1");
});

test("model images are served as optimized WebP", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(LOOKBOOK_PATH);

  const image = page.locator('[data-look-index="0"][aria-hidden="false"] img');
  await expect(image).toBeVisible();
  await expect
    .poll(async () =>
      image.evaluate((element) => (element as HTMLImageElement).currentSrc)
    )
    .toContain(".webp");
  await expect
    .poll(async () =>
      image.evaluate((element) => (element as HTMLImageElement).naturalWidth)
    )
    .toBeGreaterThan(0);
});
