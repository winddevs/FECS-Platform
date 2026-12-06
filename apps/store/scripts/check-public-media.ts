import "dotenv/config";
import config from "@payload-config";
import { getPayload } from "payload";

const payload = await getPayload({ config });
for (const overrideAccess of [false, true]) {
  try {
    const result = await payload.find({
      collection: "media",
      limit: 1,
      depth: 0,
      overrideAccess,
      select: {
        url: true,
        alt: true,
        protectionStatus: true,
        updatedAt: true,
        width: true,
        height: true,
      },
    });
    console.log("override", overrideAccess, "ok", result.docs.length);
  } catch (error) {
    console.log("override", overrideAccess, "error", error);
  }
}
process.exit(0);
