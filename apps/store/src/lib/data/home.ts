import { listCategories } from "@lib/data/categories";
import { listNewDesignIds } from "@lib/data/new-designs";
import { listProducts } from "@lib/data/products";
import { getRegion } from "@lib/data/regions";
import { visibleCategoryIds } from "@lib/util/category-visibility";
import {
  getProductImages,
  getProductThumbnail,
} from "@lib/util/payload-images";
import { HttpTypes } from "@medusajs/types";
import { cache } from "react";

import type { StoreProductWithPayload } from "../../types/global";
import { orderByIds } from "../new-design";

const LATEST_LIMIT = 8;
const TILE_LIMIT = 3;

export type HomeTile = {
  id: string;
  title: string;
  href: string;
  image: string | null;
};

export type HomeData = {
  region: HttpTypes.StoreRegion;
  latest: StoreProductWithPayload[];
  /** Products an editor marked "New design", most recently marked first. */
  newDesigns: StoreProductWithPayload[];
  tiles: HomeTile[];
  /** Up to four product photos, used as hero / banner backdrops. */
  backdrops: (string | null)[];
};

/** Largest available photo of a product, or `null` when it has none. */
export const productPhoto = (product?: StoreProductWithPayload) => {
  if (!product) {
    return null;
  }
  return (
    getProductImages(product)[0]?.url ??
    getProductThumbnail(product)?.url ??
    null
  );
};

/** Store API filters that the SDK's `StoreProductParams` type leaves out. */
type ProductQuery = HttpTypes.FindParams &
  HttpTypes.StoreProductParams & {
    id?: string[];
    collection_id?: string[];
    category_id?: string[];
  };

const fetchProducts = async (
  countryCode: string,
  queryParams: ProductQuery
): Promise<StoreProductWithPayload[]> => {
  try {
    const { response } = await listProducts({ countryCode, queryParams });
    return response.products as StoreProductWithPayload[];
  } catch {
    return [];
  }
};

/**
 * Products marked "New design" in the CMS, in the CMS order. Medusa decides
 * which of them can be sold, so a draft or an unpublished product is skipped
 * and the CMS list is read a little longer than the page shows.
 *
 * Returns `null` when the CMS lookup fails; `[]` means no product is marked.
 */
const fetchNewDesigns = async (
  countryCode: string
): Promise<StoreProductWithPayload[] | null> => {
  const ids = await listNewDesignIds(LATEST_LIMIT);
  if (ids === null) {
    return null;
  }
  if (ids.length === 0) {
    return [];
  }
  const products = await fetchProducts(countryCode, {
    id: ids,
    limit: ids.length,
  });
  return orderByIds(ids, products);
};

/**
 * Everything the home page needs, fetched once per request. Each part
 * degrades to an empty list, so a store with no collections or categories
 * still renders a complete page.
 */
export const getHomeData = cache(
  async (countryCode: string): Promise<HomeData | null> => {
    const region = await getRegion(countryCode);
    if (!region) {
      return null;
    }

    const [latest, markedNewDesigns, categories] = await Promise.all([
      fetchProducts(countryCode, {
        limit: LATEST_LIMIT,
        order: "-created_at",
      }),
      fetchNewDesigns(countryCode),
      listCategories({ limit: 100 }).catch(
        () => [] as HttpTypes.StoreProductCategory[]
      ),
    ]);

    const visibleCategories = visibleCategoryIds(categories);
    const tileCategories = categories
      .filter(
        (category) =>
          !category.parent_category && visibleCategories.has(category.id)
      )
      .slice(0, TILE_LIMIT);
    const tileProducts = await Promise.all(
      tileCategories.map((category) =>
        fetchProducts(countryCode, {
          category_id: [category.id],
          limit: 1,
        })
      )
    );

    const tiles: HomeTile[] = tileCategories.map((category, index) => ({
      id: category.id,
      title: category.name,
      href: `/categories/${category.handle}`,
      image: productPhoto(tileProducts[index]?.[0]),
    }));

    return {
      region,
      latest,
      // A CMS outage must not blank the section, so it falls back to the
      // newest uploads. An empty list from a healthy CMS is a real answer.
      newDesigns: markedNewDesigns ?? latest,
      tiles,
      backdrops: [0, 1, 2, 3].map((index) => productPhoto(latest[index])),
    };
  }
);
