import { listCategories } from "@lib/data/categories";
import { getCollectionByHandle, listCollections } from "@lib/data/collections";
import { listProductFilterOptions } from "@lib/data/product-options";
import { listProductTags } from "@lib/data/product-tags";
import { listProductTypes } from "@lib/data/product-types";
import { listRegions } from "@lib/data/regions";
import { localizedAlternates } from "@lib/seo/alternates";
import {
  buildBreadcrumbJsonLd,
  buildCollectionPageJsonLd,
} from "@lib/seo/breadcrumbs";
import { JsonLd } from "@lib/seo/json-ld";
import { visibleCategoryIds } from "@lib/util/category-visibility";
import { StoreCollection, StoreRegion } from "@medusajs/types";
import CollectionTemplate from "@modules/collections/templates";
import { SortOptions } from "@modules/store/components/refinement-list/sort-products";
import { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = {
  params: Promise<{ handle: string; countryCode: string; locale: string }>;
  searchParams: Promise<{
    page?: string;
    sortBy?: SortOptions;
    type_id?: string | string[];
    tag_id?: string | string[];
    category_id?: string | string[];
    option_value_id?: string | string[];
    price_from?: string;
    price_to?: string;
  }>;
};

function toArray(value: string | string[] | undefined): string[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

export const PRODUCT_LIMIT = 12;

export async function generateStaticParams() {
  const { collections } = await listCollections({
    fields: "*products",
  });

  if (!collections) {
    return [];
  }

  const countryCodes = await listRegions().then(
    (regions: StoreRegion[]) =>
      regions
        ?.map((r) => r.countries?.map((c) => c.iso_2))
        .flat()
        .filter(Boolean) as string[]
  );

  const collectionHandles = collections.map(
    (collection: StoreCollection) => collection.handle
  );

  const staticParams = countryCodes
    ?.map((countryCode: string) =>
      collectionHandles.map((handle: string | undefined) => ({
        countryCode,
        handle,
      }))
    )
    .flat();

  return staticParams;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params;
  const collection = await getCollectionByHandle(params.handle);

  if (!collection) {
    notFound();
  }

  const t = await getTranslations({
    locale: params.locale,
    namespace: "store.metadata",
  });

  const metadata = {
    title: `${collection.title} | BIBAE STUDIOS`,
    description: t("collectionDescription", { title: collection.title }),
    alternates: localizedAlternates({
      locale: params.locale,
      countryCode: params.countryCode,
      path: `/collections/${params.handle}`,
    }),
  } as Metadata;

  return metadata;
}

export default async function CollectionPage(props: Props) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const {
    sortBy,
    page,
    type_id,
    tag_id,
    category_id,
    option_value_id,
    price_from,
    price_to,
  } = searchParams;

  const collection = await getCollectionByHandle(params.handle).then(
    (collection: StoreCollection) => collection
  );

  if (!collection) {
    notFound();
  }

  const typeId = toArray(type_id);
  const tagId = toArray(tag_id);
  const categoryId = toArray(category_id);
  const optionValueId = toArray(option_value_id);

  const [types, tags, categories, optionValues] = await Promise.all([
    listProductTypes(),
    listProductTags(),
    listCategories(),
    listProductFilterOptions({ collection_id: collection.id }),
  ]);

  const visibleCategories = visibleCategoryIds(categories);

  const tNav = await getTranslations({
    locale: params.locale,
    namespace: "layout.sideMenu",
  });
  const basePath = `/${params.locale}/${params.countryCode}`;
  const path = `${basePath}/collections/${params.handle}`;

  return (
    <>
      <JsonLd
        id="collection-breadcrumb-json-ld"
        code={buildBreadcrumbJsonLd([
          { name: tNav("home"), path: basePath },
          { name: collection.title, path },
        ])}
      />
      <JsonLd
        id="collection-json-ld"
        code={buildCollectionPageJsonLd({
          name: collection.title,
          path,
          locale: params.locale,
        })}
      />
      <CollectionTemplate
        collection={collection}
        page={page}
        sortBy={sortBy}
        countryCode={params.countryCode}
        categories={categories
          .filter((category) => visibleCategories.has(category.id))
          .map((c) => ({ value: c.id, label: c.name }))}
        types={types.map((t) => ({ value: t.id, label: t.value }))}
        tags={tags.map((t) => ({ value: t.id, label: t.value }))}
        optionValues={optionValues.option_values}
        typeId={typeId}
        tagId={tagId}
        categoryId={categoryId}
        optionValueId={optionValueId}
        priceFrom={price_from}
        priceTo={price_to}
      />
    </>
  );
}
