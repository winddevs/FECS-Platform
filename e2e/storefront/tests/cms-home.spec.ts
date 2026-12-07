import { expect, test } from "@playwright/test";

const QA_EMAIL = "lookbook-qa@local.test";
const QA_PASSWORD = "LookbookLocal!2026";

type LandingBlock = {
  blockType: string;
  hero: { title: string; subtitle: string };
};

type PageDoc = {
  id: number;
  layout: LandingBlock[];
};

const findHome = async (
  request: import("@playwright/test").APIRequestContext,
  locale: "vi" | "en"
): Promise<PageDoc> => {
  const response = await request.get(
    `/api/pages?where[slug][equals]=home&locale=${locale}&depth=0&limit=1`
  );
  expect(response.ok()).toBeTruthy();
  const body = (await response.json()) as { docs: PageDoc[] };
  expect(body.docs).toHaveLength(1);
  return body.docs[0];
};

test("landing page comes from localized CMS blocks", async ({ request }) => {
  const [vi, en] = await Promise.all([
    findHome(request, "vi"),
    findHome(request, "en"),
  ]);

  const viBlock = vi.layout.find((block) => block.blockType === "biBaeLanding");
  const enBlock = en.layout.find((block) => block.blockType === "biBaeLanding");
  expect(viBlock).toBeTruthy();
  expect(enBlock).toBeTruthy();
  expect(viBlock?.hero.title).toBe("IN BETWEEN");
  expect(viBlock?.hero.subtitle).toBe("Vẻ đẹp trong những điều vừa đủ.");
  expect(enBlock?.hero.subtitle).toBe("Beauty in just enough.");
});

test("a CMS edit updates the storefront without affecting the other locale", async ({
  request,
}) => {
  const login = await request.post("/api/users/login", {
    data: { email: QA_EMAIL, password: QA_PASSWORD },
  });
  expect(login.ok()).toBeTruthy();
  const { token } = (await login.json()) as { token: string };
  const headers = {
    Authorization: `JWT ${token}`,
    "Content-Type": "application/json",
  };

  const home = await findHome(request, "vi");
  const originalLayout = home.layout;
  const marker = `CMS CHECK ${Date.now()}`;
  const changed = structuredClone(originalLayout);
  const block = changed.find((entry) => entry.blockType === "biBaeLanding");
  expect(block).toBeTruthy();
  if (!block) return;
  block.hero.title = marker;

  try {
    const update = await request.patch(`/api/pages/${home.id}?locale=vi`, {
      data: { layout: changed, _status: "published" },
      headers,
    });
    expect(update.ok()).toBeTruthy();

    await expect
      .poll(async () => {
        const html = await (await request.get("/vi/vn")).text();
        return html.includes(marker);
      })
      .toBe(true);

    const englishHtml = await (await request.get("/en/vn")).text();
    expect(englishHtml).not.toContain(marker);
  } finally {
    await request.patch(`/api/pages/${home.id}?locale=vi`, {
      data: { layout: originalLayout, _status: "published" },
      headers,
    });
  }
});
