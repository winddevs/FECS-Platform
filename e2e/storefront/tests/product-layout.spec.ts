import { expect, test, type Page } from "@playwright/test";

const STORE_PATH = "/vi/vn/store";
const MAX_RELATED_PRODUCTS = 4;

const openFirstProduct = async (page: Page) => {
  const response = await page.request.get(STORE_PATH);
  expect(response.ok()).toBeTruthy();

  const html = await response.text();
  const productPath = /href="([^"]*\/products\/[^"]+)"/.exec(html)?.[1];
  expect(productPath).toBeTruthy();

  await page.goto(productPath ?? STORE_PATH);
  await expect(page.getByTestId("product-container")).toBeVisible();
};

test("product content fills the desktop column and keeps the breadcrumb on one line", async ({
  page,
}) => {
  await openFirstProduct(page);

  const grid = page.locator(".sf-pdp-grid");
  const info = page.locator(".sf-pdp-info");
  const breadcrumb = page.locator(".sf-pdp .sf-breadcrumb");
  await expect(grid).toBeVisible();
  await expect(info).toBeVisible();

  const [gridBox, infoBox, breadcrumbStyle] = await Promise.all([
    grid.boundingBox(),
    info.boundingBox(),
    breadcrumb.evaluate((element) => ({
      flexWrap: getComputedStyle(element).flexWrap,
      currentTextOverflow: getComputedStyle(
        element.querySelector("[aria-current='page']") ?? element
      ).textOverflow,
    })),
  ]);

  expect(gridBox).not.toBeNull();
  expect(infoBox).not.toBeNull();
  if (!gridBox || !infoBox) {
    return;
  }

  if ((page.viewportSize()?.width ?? 0) >= 1024) {
    expect(
      Math.abs(infoBox.x + infoBox.width - (gridBox.x + gridBox.width))
    ).toBeLessThanOrEqual(1);
  } else {
    expect(Math.abs(infoBox.width - gridBox.width)).toBeLessThanOrEqual(1);
  }
  expect(breadcrumbStyle.flexWrap).toBe("nowrap");
  expect(breadcrumbStyle.currentTextOverflow).toBe("ellipsis");
});

test("purchase controls expose readable, accessible state", async ({
  page,
}) => {
  await openFirstProduct(page);

  const price = page.locator(".sf-pdp-price");
  const addButton = page.getByTestId("add-product-button");
  await expect(price).toHaveAttribute("aria-live", "polite");
  await expect(price).toHaveAttribute("aria-atomic", "true");
  await expect(addButton).toBeVisible();

  const addButtonBox = await addButton.boundingBox();
  expect(addButtonBox).not.toBeNull();
  expect(addButtonBox?.height ?? 0).toBeGreaterThanOrEqual(52);
});

test("the product gallery is labelled as a carousel", async ({ page }) => {
  await openFirstProduct(page);

  const stage = page.locator(".sf-stage");
  await expect(stage).toHaveAttribute("role", "group");
  await expect(stage).toHaveAttribute("aria-roledescription", "carousel");
  await expect(stage).toHaveAttribute("aria-label", /.+/);
});

test("related products are limited to a focused recommendation row", async ({
  page,
}) => {
  await openFirstProduct(page);

  const related = page
    .getByTestId("related-products-container")
    .getByTestId("product-wrapper");
  const count = await related.count();
  expect(count).toBeLessThanOrEqual(MAX_RELATED_PRODUCTS);
});
