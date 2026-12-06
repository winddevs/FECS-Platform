import { getCategoryByHandle, listCategories } from "@lib/data/categories";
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
import { StoreRegion } from "@medusajs/types";
import CategoryTemplate from "@modules/categories/templates";
import { SortOptions } from "@modules/store/components/refinement-list/sort-products";
import { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = {
  params: Promise<{
    category: string[];
    countryCode: string;
    locale: string;
  }>;
  searchParams: Promise<{
    sortBy?: SortOptions;
    page?: string;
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

export const instant = false;

export async function generateStaticParams() {
  const product_categories = await listCategories();

  if (!product_categories) {
    return [];
  }

  const countryCodes = await listRegions().then((regions: StoreRegion[]) =>
    regions?.map((r) => r.countries?.map((c) => c.iso_2)).flat()
  );

  const categoryHandles = product_categories.map(
    (category: any) => category.handle
  );

  const staticParams = countryCodes
    ?.map((countryCode: string | undefined) =>
      categoryHandles.map((handle: any) => ({
        countryCode,
        category: [handle],
      }))
    )
    .flat();

  return staticParams;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params;
  try {
    const productCategory = await getCategoryByHandle(params.category);

    const t = await getTranslations({
      locale: params.locale,
      namespace: "store.metadata",
    });

    const description =
      productCategory.description ||
      t("categoryDescription", { name: productCategory.name });

    return {
      title: `${productCategory.name} | BIBAE STUDIOS`,
      description,
      alternates: localizedAlternates({
        locale: params.locale,
        countryCode: params.countryCode,
        path: `/categories/${params.category.join("/")}`,
      }),
    };
  } catch {
    notFound();
  }
}

export default async function CategoryPage(props: Props) {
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

  const productCategory = await getCategoryByHandle(params.category);

  if (!productCategory) {
    notFound();
  }

  const typeId = toArray(type_id);
  const tagId = toArray(tag_id);
  const categoryId = toArray(category_id);
  const optionValueId = toArray(option_value_id);

  const [types, tags, optionValues] = await Promise.all([
    listProductTypes(),
    listProductTags(),
    listProductFilterOptions({ category_id: productCategory.id }),
  ]);

  const subcategories = productCategory.category_children?.map((c) => ({
    value: c.id,
    label: c.name,
  }));

  const tNav = await getTranslations({
    locale: params.locale,
    namespace: "layout.sideMenu",
  });
  const basePath = `/${params.locale}/${params.countryCode}`;
  const path = `${basePath}/categories/${params.category.join("/")}`;

  return (
    <>
      <JsonLd
        id="category-breadcrumb-json-ld"
        code={buildBreadcrumbJsonLd([
          { name: tNav("home"), path: basePath },
          { name: productCategory.name, path },
        ])}
      />
      <JsonLd
        id="category-json-ld"
        code={buildCollectionPageJsonLd({
          name: productCategory.name,
          description: productCategory.description,
          path,
          locale: params.locale,
        })}
      />
      <CategoryTemplate
        category={productCategory}
        sortBy={sortBy}
        page={page}
        countryCode={params.countryCode}
        subcategories={subcategories}
        types={types.map((t) => ({ value: t.id, label: t.value }))}
        tags={tags.map((t) => ({ value: t.id, label: t.value }))}
        optionValues={optionValues.option_values}
        typeId={typeId}
        tagId={tagId}
        categoryId={categoryId.length > 0 ? categoryId : productCategory.id}
        optionValueId={optionValueId}
        priceFrom={price_from}
        priceTo={price_to}
      />
    </>
  );
}
