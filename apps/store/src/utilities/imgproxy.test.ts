import assert from "node:assert/strict";
import { test } from "node:test";

import { buildImgproxyURL, IMGPROXY_WIDTHS, pickWidth } from "./imgproxy";

test("imgproxy keeps high-resolution masters available to the hero", (t) => {
  const previousBaseURL = process.env.NEXT_PUBLIC_IMGPROXY_URL;
  process.env.NEXT_PUBLIC_IMGPROXY_URL = "https://img.example.com/";
  t.after(() => {
    if (previousBaseURL === undefined) {
      delete process.env.NEXT_PUBLIC_IMGPROXY_URL;
    } else {
      process.env.NEXT_PUBLIC_IMGPROXY_URL = previousBaseURL;
    }
  });

  assert.equal(IMGPROXY_WIDTHS.at(-1), 3840);
  assert.equal(pickWidth(2560), 3840);
  assert.equal(pickWidth(3840), 3840);

  const url = buildImgproxyURL(
    "https://cdn.example.com/cms/media/hero.jpg?v=hero-1",
    3840
  );
  assert.match(url ?? "", /^https:\/\/img\.example\.com\/hero-1\/w3840\//);
});
