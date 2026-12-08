import { expect, test } from "@playwright/test";

test("a single lookbook redirects the index to its detail page", async ({
  page,
}) => {
  await page.goto("/vi/vn/lookbooks");
  await expect(page).toHaveURL(/\/vi\/vn\/lookbooks\/[^/]+$/u);
  await expect(
    page.getByRole("heading", { level: 1, name: /Atelier Local 01/iu })
  ).toBeVisible();

  await page.goto("/en/vn/lookbooks");
  await expect(page).toHaveURL(/\/en\/vn\/lookbooks\/[^/]+$/u);
});

test("landing lookbook CTA links directly to the only lookbook", async ({
  page,
}) => {
  await page.goto("/vi/vn");
  const editorial = page.locator("section[data-landing-section='editorial']");
  const cta = editorial.getByRole("link", { name: "Khám phá Lookbook" });
  await expect(cta).toHaveAttribute("href", /\/vi\/vn\/lookbooks\/[^/]+$/u);

  await page.goto("/en/vn");
  const englishEditorial = page.locator(
    "section[data-landing-section='editorial']"
  );
  const englishCta = englishEditorial.getByRole("link", {
    name: "Explore the Lookbook",
  });
  await expect(englishCta).toHaveAttribute(
    "href",
    /\/en\/vn\/lookbooks\/[^/]+$/u
  );
});
