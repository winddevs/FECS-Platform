import { expect, test } from "@playwright/test";

const HOME_PATH = "/vi/vn";

test("landing follows the COS 70 / TOTEME 30 reference composition", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-chrome",
    "desktop composition only"
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(HOME_PATH);

  const home = page.locator(".sf-reference-home:visible");
  await expect(home).toBeVisible();
  const sections = await home
    .locator("[data-landing-section]")
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("data-landing-section"))
    );
  expect(sections).toEqual([
    "campaign",
    "new-arrivals",
    "editorial",
    "selected-pieces",
    "closing",
  ]);
  await expect(
    page.locator("section[aria-labelledby='home-lookbooks-title']")
  ).toHaveCount(0);

  const productGrid = page.locator(".sf-reference-product-grid");
  await expect(productGrid).toBeVisible();
  await expect(productGrid).toHaveCSS("gap", "4px");
  expect(
    await productGrid.evaluate(
      (element) =>
        getComputedStyle(element).gridTemplateColumns.split(" ").length
    )
  ).toBe(4);
  await expect(page.locator(".sf-reference-section-head h2").first()).toHaveCSS(
    "font-size",
    "25px"
  );

  const editorial = page.locator(".sf-reference-editorial");
  const [editorialBox, mediaBox] = await Promise.all([
    editorial.boundingBox(),
    page.locator(".sf-reference-editorial-media").boundingBox(),
  ]);
  expect(editorialBox).not.toBeNull();
  expect(mediaBox).not.toBeNull();
  if (!editorialBox || !mediaBox) return;
  expect(mediaBox.width / editorialBox.width).toBeGreaterThan(0.58);
  expect(mediaBox.width / editorialBox.width).toBeLessThan(0.62);

  await expect(page.locator(".sf-reference-closing")).toHaveCSS(
    "background-color",
    "rgb(247, 245, 240)"
  );
  await expect(page.locator(".sf-reference-closing")).toHaveCSS(
    "text-align",
    "center"
  );
});

test("landing reference art direction collapses cleanly on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(HOME_PATH);

  await expect(page.locator(".sf-campaign-panel:visible")).toHaveCount(1);
  await expect(page.locator(".sf-reference-product-grid")).toHaveCSS(
    "grid-template-columns",
    /^\S+ \S+$/
  );
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
