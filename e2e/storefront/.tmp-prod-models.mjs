import { readFile, writeFile } from "node:fs/promises";

import { chromium } from "@playwright/test";

const ADMIN_URL = "https://bibaestudios.com/admin";
const LOOKBOOK_ID = 3;
const EXPECTED_UPDATED_AT = "2026-12-08T20:05:21.602Z";
const STATE_PATH = "/tmp/lookbook-prod-model-state.json";
const AUTH_PATH = "/tmp/lookbook-prod-auth.json";
const RESULT_PATH = "/tmp/lookbook-prod-upload-result.json";
const ASSIGNMENTS = [
  ["D_180141", "look-1f097067-727e-42e3-8265-927846a55318"],
  ["D_180217", "look-dd189570-92d3-4997-a6ad-7c2340c08ca6"],
  ["D_180233", "look-779f0041-d4ff-4e34-99b1-537f1ab47fa9"],
  ["D_180279", "look-58872be6-af16-4032-a69b-b57167c1636b"],
  ["D_180348", "look-d729a3db-987a-495d-85e9-18dfdab913d6"],
  ["D_180470", "look-37c1d816-afb2-4ddd-9aa1-773423917c12"],
].map(([name, lookKey], index) => ({
  alt: `Model trình diễn Look 0${index + 1}`,
  file: `/tmp/lookbook-drive-cutouts/${name}-1600.webp`,
  lookKey,
  name,
}));

const localText = (value) => {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value.vi ?? null;
  }
  return value ?? null;
};
const relationId = (value) => {
  if (value && typeof value === "object" && "id" in value) return value.id;
  return value ?? null;
};
const normalizeLook = (look, modelImage = relationId(look.modelImage)) => ({
  id: look.id,
  lookKey: look.lookKey,
  modelImage,
  editorialOnly: look.editorialOnly === true,
  products: (look.products ?? []).map((item) => ({
    ...(item.id ? { id: item.id } : {}),
    product: relationId(item.product),
    variantHint: item.variantHint ?? null,
    editorialImage: relationId(item.editorialImage),
  })),
  title: localText(look.title),
  caption: localText(look.caption),
  alt: localText(look.alt),
});
const normalizeDocument = (doc, overrides = new Map()) => ({
  ...doc,
  looks: (doc.looks ?? []).map((look) =>
    normalizeLook(
      look,
      overrides.get(look.lookKey) ?? relationId(look.modelImage)
    )
  ),
});
const withoutVolatile = (doc) => {
  const copy = structuredClone(doc);
  delete copy.updatedAt;
  return copy;
};

const browser = await chromium.launch({ headless: false });
const context = await browser.newContext({
  viewport: { height: 900, width: 1440 },
});
const page = await context.newPage();

try {
  await page.goto(ADMIN_URL, { waitUntil: "domcontentloaded" });
  console.log("Please log in to Payload Admin.");

  const deadline = Date.now() + 10 * 60 * 1000;
  let user = null;
  while (Date.now() < deadline) {
    const me = await page
      .evaluate(async () => {
        const response = await fetch("/api/users/me", {
          credentials: "include",
        });
        if (!response.ok) return null;
        return response.json();
      })
      .catch(() => null);
    if (me?.user) {
      user = me.user;
      break;
    }
    await page.waitForTimeout(2000);
  }
  if (!user) throw new Error("Timed out waiting for login.");
  await context.storageState({ path: AUTH_PATH });
  console.log(`Authenticated as ${user.email ?? user.id}.`);

  const api = async (path, options = {}) =>
    page.evaluate(
      async ({ path: requestPath, options: requestOptions }) => {
        const response = await fetch(requestPath, {
          ...requestOptions,
          credentials: "include",
        });
        const text = await response.text();
        let body = null;
        try {
          body = text ? JSON.parse(text) : null;
        } catch {
          body = text;
        }
        return { body, ok: response.ok, status: response.status };
      },
      { path, options }
    );

  const current = await api(
    `/api/lookbooks/${LOOKBOOK_ID}?draft=true&depth=0&locale=all`
  );
  if (!current.ok) throw new Error(`Load lookbook failed: ${current.status}`);
  if (current.body.updatedAt !== EXPECTED_UPDATED_AT) {
    throw new Error(
      `Lookbook changed since the last check (${current.body.updatedAt}). No writes were made.`
    );
  }

  const before = current.body;
  const timestamp = new Date().toISOString().replaceAll(":", "-");
  const backupPath = `/tmp/lookbook-${LOOKBOOK_ID}-before-models-${timestamp}.json`;
  await writeFile(backupPath, JSON.stringify(before, null, 2));

  let state = { media: {} };
  try {
    state = JSON.parse(await readFile(STATE_PATH, "utf8"));
  } catch {
    // First run.
  }

  const uploaded = [];
  for (const assignment of ASSIGNMENTS) {
    let media = state.media[assignment.lookKey];
    if (!media) {
      const data = await readFile(assignment.file);
      const response = await page.evaluate(
        async ({ encoded, filename, alt }) => {
          const binary = Uint8Array.from(atob(encoded), (char) =>
            char.charCodeAt(0)
          );
          const form = new FormData();
          form.append(
            "file",
            new File([binary], filename, { type: "image/webp" })
          );
          form.append(
            "_payload",
            JSON.stringify({ alt, watermarkProfile: "editorial" })
          );
          const result = await fetch("/api/media", {
            body: form,
            credentials: "include",
            method: "POST",
          });
          const text = await result.text();
          let body = null;
          try {
            body = text ? JSON.parse(text) : null;
          } catch {
            body = text;
          }
          return { body, ok: result.ok, status: result.status };
        },
        {
          alt: assignment.alt,
          encoded: data.toString("base64"),
          filename: `${assignment.name}.webp`,
        }
      );
      if (!response.ok) {
        throw new Error(
          `Upload ${assignment.name} failed (${response.status}): ${JSON.stringify(response.body)}`
        );
      }
      media = response.body.doc;
      state.media[assignment.lookKey] = {
        filename: media.filename,
        id: media.id,
        protectionStatus: media.protectionStatus,
      };
      await writeFile(STATE_PATH, JSON.stringify(state, null, 2));
    }
    console.log(
      `${assignment.name}: media=${media.id}, protection=${media.protectionStatus}`
    );
    if (
      media.protectionStatus !== "protected" &&
      media.protectionStatus !== "visible_only"
    ) {
      throw new Error(
        `${assignment.name} is ${media.protectionStatus}; draft was not changed.`
      );
    }
    uploaded.push({ ...assignment, mediaId: media.id });
  }

  const overrides = new Map(
    uploaded.map((entry) => [entry.lookKey, entry.mediaId])
  );
  const afterDraft = normalizeDocument(before, overrides);
  const update = await api(
    `/api/lookbooks/${LOOKBOOK_ID}?draft=true&locale=vi&depth=0`,
    {
      body: JSON.stringify({ looks: afterDraft.looks }),
      headers: { "Content-Type": "application/json" },
      method: "PATCH",
    }
  );
  if (!update.ok) {
    throw new Error(
      `Draft update failed (${update.status}): ${JSON.stringify(update.body)}`
    );
  }

  const verified = await api(
    `/api/lookbooks/${LOOKBOOK_ID}?draft=true&depth=0&locale=all`
  );
  if (!verified.ok) throw new Error(`Verify failed: ${verified.status}`);
  const expected = normalizeDocument(before, overrides);
  const actual = normalizeDocument(verified.body);
  if (
    JSON.stringify(withoutVolatile(expected)) !==
    JSON.stringify(withoutVolatile(actual))
  ) {
    await writeFile(
      `${RESULT_PATH}.mismatch.json`,
      JSON.stringify({ actual, expected }, null, 2)
    );
    throw new Error("Unexpected changes after save. No publish was attempted.");
  }

  const readiness = await api(`/api/lookbooks/${LOOKBOOK_ID}/readiness`);
  const report = readiness.body?.report ?? null;
  await writeFile(
    RESULT_PATH,
    JSON.stringify(
      {
        backupPath,
        lookbookId: LOOKBOOK_ID,
        media: state.media,
        readiness: report,
        updatedAt: verified.body.updatedAt,
      },
      null,
      2
    )
  );

  console.log(
    JSON.stringify(
      {
        assigned: uploaded.map((entry) => ({
          lookKey: entry.lookKey,
          mediaId: entry.mediaId,
          name: entry.name,
        })),
        ready: report?.ready ?? null,
        issues: report?.issues ?? [],
      },
      null,
      2
    )
  );

  await page.goto(`${ADMIN_URL}/collections/lookbooks/${LOOKBOOK_ID}`, {
    waitUntil: "domcontentloaded",
  });
  console.log(
    `Draft saved. Browser left open at ${ADMIN_URL}/collections/lookbooks/${LOOKBOOK_ID}`
  );
  await page.waitForTimeout(5 * 60 * 1000);
} finally {
  await context.close();
  await browser.close();
}
