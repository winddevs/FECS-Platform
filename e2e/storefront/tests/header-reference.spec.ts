import { expect, test } from "@playwright/test";

const HOME_PATH = "/vi/vn";

test("desktop header uses the localized CMS reference menu", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(HOME_PATH);

  const header = page.locator(".sf-header");
  await expect(header).toBeVisible();
  await expect(header).toHaveCSS("height", "76px");

  const navLinks = header.locator(".sf-nav .sf-nav-link");
  await expect(navLinks).toHaveCount(3);
  await expect(navLinks.nth(0)).toHaveText("Hàng mới");
  await expect(navLinks.nth(1)).toHaveText("Bộ sưu tập");
  await expect(navLinks.nth(2)).toHaveText("Lookbook");
  await expect(navLinks.nth(0)).toHaveAttribute(
    "href",
    /\/vi\/vn\/store\?sortBy=created_at$/
  );
  await expect(navLinks.nth(1)).toHaveAttribute(
    "href",
    /\/vi\/vn\/collections\/in-between$/
  );
  await expect(navLinks.nth(2)).toHaveAttribute("href", /\/vi\/vn\/lookbooks$/);
  await expect(header.locator(".sf-mega")).toHaveCount(0);

  const actionLinks = header.locator(".sf-actions .sf-action-link");
  await expect(actionLinks).toHaveCount(2);
  await expect(actionLinks.nth(0)).toHaveText("Cửa hàng ↗");
  await expect(actionLinks.nth(1)).toHaveText("Lookbook");
  await expect(actionLinks.nth(0)).toHaveAttribute("href", /\/vi\/vn\/store$/);
});

test("English header uses localized CMS labels", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/en/vn");

  const navLinks = page.locator(".sf-header .sf-nav .sf-nav-link");
  await expect(navLinks).toHaveCount(3);
  await expect(navLinks.nth(0)).toHaveText("New arrivals");
  await expect(navLinks.nth(1)).toHaveText("Collections");
  await expect(navLinks.nth(2)).toHaveText("Lookbook");
  await expect(
    page.locator(".sf-header .sf-actions .sf-action-link").first()
  ).toHaveText("Shop ↗");
});

test("mobile header keeps the reference menu in an accessible drawer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(HOME_PATH);

  const burger = page.getByRole("button", { name: "Mở menu" });
  await expect(burger).toBeVisible();
  await burger.click();

  const drawer = page.getByRole("dialog", { name: "Điều hướng di động" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("link", { name: "Hàng mới" })).toBeVisible();
  await expect(drawer.getByRole("link", { name: "Bộ sưu tập" })).toBeVisible();
  await expect(drawer.getByRole("link", { name: "Lookbook" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(burger).toBeFocused();

  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
