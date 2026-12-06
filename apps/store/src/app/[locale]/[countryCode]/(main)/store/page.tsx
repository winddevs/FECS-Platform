import { listCategories } from "@lib/data/categories";
import { listCollections } from "@lib/data/collections";
import { listProductFilterOptions } from "@lib/data/product-options";
import { listProductTags } from "@lib/data/product-tags";
import { listProductTypes } from "@lib/data/product-types";
import { localizedAlternates } from "@lib/seo/alternates";
import { visibleCategoryIds } from "@lib/util/category-visibility";
import SkeletonProductGrid from "@modules/skeletons/templates/skeleton-product-grid";
import type { SortOptions } from "@modules/store/components/refinement-list/sort-products";
import StoreTemplate from "@modules/store/templates";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(props: {
  params: Promise<{ locale: string; countryCode: string }>;
}): Promise<Metadata> {
  const { locale, countryCode } = await props.params;
  const t = await getTranslations({ locale, namespace: "store.metadata" });

  return {
    title: t("title"),
    description: t("description"),
    alternates: localizedAlternates({ locale, countryCode, path: "/store" }),
  };
}

type Params = {
  searchParams: Promise<{
    sortBy?: SortOptions;
    page?: string;
    type_id?: string | string[];
    tag_id?: string | string[];
    collection_id?: string | string[];
    category_id?: string | string[];
    option_value_id?: string | string[];
    price_from?: string;
    price_to?: string;
  }>;
  params: Promise<{
    countryCode: string;
  }>;
};

function toArray(value: string | string[] | undefined): string[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

export default async function StorePage(props: Params) {
  const { countryCode } = await props.params;

  return (
    <Suspense fallback={<SkeletonProductGrid />}>
      <StoreContent
        searchParams={props.searchParams}
        countryCode={countryCode}
      />
    </Suspense>
  );
}

async function StoreContent({
  searchParams,
  countryCode,
}: {
  searchParams: Promise<{
    sortBy?: SortOptions;
    page?: string;
    type_id?: string | string[];
    tag_id?: string | string[];
    collection_id?: string | string[];
    category_id?: string | string[];
    option_value_id?: string | string[];
    price_from?: string;
    price_to?: string;
  }>;
  countryCode: string;
}) {
  const {
    sortBy,
    page,
    type_id,
    tag_id,
    collection_id,
    category_id,
    option_value_id,
    price_from,
    price_to,
  } = await searchParams;

  const typeId = toArray(type_id);
  const tagId = toArray(tag_id);
  const collectionId = toArray(collection_id);
  const categoryId = toArray(category_id);
  const optionValueId = toArray(option_value_id);

  const [types, tags, categories, { collections }, optionValues] =
    await Promise.all([
      listProductTypes(),
      listProductTags(),
      listCategories(),
      listCollections(),
      listProductFilterOptions(),
    ]);

  const visibleCategories = visibleCategoryIds(categories);

  return (
    <StoreTemplate
      sortBy={sortBy}
      page={page}
      countryCode={countryCode}
      categories={categories
        .filter((category) => visibleCategories.has(category.id))
        .map((c) => ({
          value: c.id,
          label: c.name,
        }))}
      collections={collections.map((c) => ({
        value: c.id,
        label: c.title,
      }))}
      types={types.map((t) => ({
        value: t.id,
        label: t.value,
      }))}
      tags={tags.map((t) => ({
        value: t.id,
        label: t.value,
      }))}
      optionValues={optionValues.option_values}
      typeId={typeId}
      tagId={tagId}
      collectionId={collectionId}
      categoryId={categoryId}
      optionValueId={optionValueId}
      priceFrom={price_from}
      priceTo={price_to}
    />
  );
}
