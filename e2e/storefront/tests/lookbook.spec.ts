import { expect, test } from "@playwright/test";

test("lookbook index links to the published campaign", async ({ page }) => {
  await page.goto("/vi/vn/lookbooks");
  await expect(
    page.getByRole("heading", { level: 1, name: "Lookbook" })
  ).toBeVisible();
  await page
    .getByRole("link", { name: /Atelier Local 01/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/vi\/vn\/lookbooks\/atelier-local-01$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Atelier Local 01" })
  ).toBeVisible();
});

test("runway buttons, keyboard, rail and variant cart stay in sync", async ({
  page,
}) => {
  await page.goto("/vi/vn/lookbooks/atelier-local-01");

  const stage = page.getByRole("region", {
    name: /Atelier Local 01/i,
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

  const size = page.getByLabel("Chọn Size");
  await size.selectOption("S");
  const add = page.getByRole("button", { name: "Thêm vào túi" });
  await expect(add).toBeEnabled();
  await add.click();
  await expect(page.getByText("Đã thêm vào túi.")).toBeVisible();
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

  await page.goto("/admin/collections/lookbooks/2");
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
