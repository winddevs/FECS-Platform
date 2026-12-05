import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";

import { resolveSeedImagePath, seedImageFilenameFromUrl } from "./seed-media";

const seedRoot = join(process.cwd(), "seed-assets", "in-between");

test("resolves only a registered seed filename below the seed root", () => {
  const path = resolveSeedImagePath({
    metadata: { seed_image_file: "bb-01.jpg" },
    root: seedRoot,
  });

  assert.equal(path, join(seedRoot, "bb-01.jpg"));
});

test("maps a legacy absolute seed path to the trusted basename", () => {
  const path = resolveSeedImagePath({
    metadata: {
      seed_image_path:
        "/Users/phong/Documents/Vi/FECS-Platform/apps/medusa/seed-assets/in-between/bb-02.jpg",
    },
    root: seedRoot,
  });

  assert.equal(path, join(seedRoot, "bb-02.jpg"));
});

test("rejects traversal, arbitrary files and unregistered seed names", () => {
  for (const metadata of [
    { seed_image_file: "../bb-01.jpg" },
    { seed_image_file: "/etc/passwd" },
    { seed_image_path: "../../../../../etc/passwd" },
    { seed_image_file: "not-a-seed-image.jpg" },
  ]) {
    assert.equal(
      resolveSeedImagePath({ metadata, root: seedRoot }),
      null,
      JSON.stringify(metadata)
    );
  }
});

test("recognizes legacy public seed URLs without fetching them", () => {
  assert.equal(
    seedImageFilenameFromUrl(
      "http://localhost:8000/products/in-between/bb-03.jpg"
    ),
    "bb-03.jpg"
  );
  assert.equal(
    seedImageFilenameFromUrl("https://bibae-seed.local/in-between/bb-05.jpg"),
    "bb-05.jpg"
  );
  assert.equal(
    seedImageFilenameFromUrl(
      "https://evil.example.com/products/in-between/bb-05.jpg"
    ),
    "bb-05.jpg"
  );
  assert.equal(
    seedImageFilenameFromUrl("https://evil.example.com/other/bb-05.jpg"),
    null
  );
  assert.equal(
    seedImageFilenameFromUrl(
      "https://evil.example.com/products/in-between/../secret.jpg"
    ),
    null
  );
});
