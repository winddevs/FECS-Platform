import config from "@payload-config";
import { getPayload } from "payload";

/**
 * Medusa ids of the products an editor has marked "New design", the most
 * recently marked first.
 *
 * Returns `null` when the CMS cannot be read, so the caller can tell "nothing
 * is marked" (`[]`, show nothing) from "the lookup failed" (show a fallback).
 */
export const listNewDesignIds = async (
  limit: number
): Promise<string[] | null> => {
  try {
    const payload = await getPayload({ config });
    const { docs } = await payload.find({
      collection: "products",
      where: { isNewDesign: { equals: true } },
      // `createdAt` breaks ties between products ticked in the same instant,
      // for example by one bulk edit.
      sort: ["-newDesignAt", "-createdAt"],
      limit,
      pagination: false,
      depth: 0,
      select: { medusa_id: true },
      // Reading is public, so enforce the real read rule instead of bypassing.
      overrideAccess: false,
    });
    return docs.flatMap((doc) =>
      typeof doc.medusa_id === "string" && doc.medusa_id !== ""
        ? [doc.medusa_id]
        : []
    );
  } catch (error) {
    console.error(
      `Failed to list new designs: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
    return null;
  }
};
