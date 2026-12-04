import assert from "node:assert/strict";
import { test } from "node:test";

test("media hook rejects unprotected formats when protection is enabled", async () => {
  process.env.IMAGE_PROTECTION_URL = "http://127.0.0.1:8090";
  process.env.IMAGE_PROTECTION_ALLOW_UNPROTECTED = "false";
  const { protectMediaBeforeChange } = await import("./protect-media");

  await assert.rejects(
    () =>
      protectMediaBeforeChange({
        data: { filename: "clip.mp4", mimeType: "video/mp4" },
        req: {
          file: { data: Buffer.from("video"), mimetype: "video/mp4" },
          payloadUploadSizes: {},
        },
      } as never),
    /GIF, SVG and video/
  );
});
