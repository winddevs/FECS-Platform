import { expect, test, type Page } from "@playwright/test";

const HOME_PATH = "/vi/vn";
const STORE_PATH = "/vi/vn/store";

const openFirstProduct = async (page: Page) => {
  await page.goto(STORE_PATH);
  const productPath = await page
    .locator('[data-testid="product-wrapper"]')
    .first()
    .getAttribute("href");
  expect(productPath).toBeTruthy();
  await page.goto(productPath ?? STORE_PATH);
  await expect(page.getByTestId("product-container")).toBeVisible();
};

const expectNoHorizontalOverflow = async (page: Page) => {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
};

test("landing uses a static editorial campaign on a white canvas", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(HOME_PATH);

  const campaign = page.locator(".sf-campaign:visible");
  await expect(campaign).toBeVisible();
  await expect(campaign.locator(".sf-campaign-media > figure")).toHaveCount(2);
  await expect(
    campaign.locator("[aria-roledescription='carousel']")
  ).toHaveCount(0);
  await expect(page.locator(".sf-marquee")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const styles = await page.evaluate(() => ({
    background: getComputedStyle(document.body).backgroundColor,
    headingFont: getComputedStyle(document.querySelector("h1")!).fontFamily,
  }));
  expect(styles.background).toBe("rgb(255, 255, 255)");
  expect(styles.headingFont.toLowerCase()).not.toContain("cormorant");
  await expectNoHorizontalOverflow(page);
});

test("landing art direction uses one campaign crop on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(HOME_PATH);

  const panels = page.locator(".sf-campaign-panel");
  await expect(panels).toHaveCount(2);
  await expect(panels.first()).toBeVisible();
  await expect(panels.last()).toBeHidden();
  await expect(page.locator(".sf-campaign-copy h1")).toHaveCSS(
    "font-size",
    "38px"
  );
  await expectNoHorizontalOverflow(page);
});

test("collection grid follows four, three and two column breakpoints", async ({
  page,
}) => {
  for (const [width, columns] of [
    [1920, 4],
    [1440, 4],
    [1024, 4],
    [768, 3],
    [390, 2],
    [320, 2],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(STORE_PATH);
    const grid = page.locator('[data-testid="products-list"]:visible');
    await expect(grid).toBeVisible();
    const actualColumns = await grid.evaluate(
      (element) =>
        getComputedStyle(element).gridTemplateColumns.split(" ").length
    );
    expect(actualColumns, `columns at ${width}px`).toBe(columns);
    await expect(page.locator(".sf-page-hero:visible")).toHaveCSS(
      "background-color",
      "rgb(255, 255, 255)"
    );
    await expectNoHorizontalOverflow(page);
  }
});

test("product detail keeps a 60:40 editorial grid and square controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openFirstProduct(page);

  const grid = page.locator(".sf-pdp-grid");
  const gallery = page.locator(".sf-gallery");
  const info = page.locator(".sf-pdp-info");
  const [gridBox, galleryBox, infoBox] = await Promise.all([
    grid.boundingBox(),
    gallery.boundingBox(),
    info.boundingBox(),
  ]);
  expect(gridBox).not.toBeNull();
  expect(galleryBox).not.toBeNull();
  expect(infoBox).not.toBeNull();
  if (!gridBox || !galleryBox || !infoBox) return;

  expect(galleryBox.width / gridBox.width).toBeGreaterThan(0.56);
  expect(galleryBox.width / gridBox.width).toBeLessThan(0.62);
  await expect(page.locator(".sf-pdp-title")).toHaveCSS("font-weight", "400");
  await expect(page.locator(".sf-size").first()).toHaveCSS(
    "border-radius",
    "0px"
  );
  await expectNoHorizontalOverflow(page);
});
