import type { OptionValueGroup } from "@lib/data/product-options";
import { HttpTypes } from "@medusajs/types";
import SkeletonProductGrid from "@modules/skeletons/templates/skeleton-product-grid";
import RefinementList from "@modules/store/components/refinement-list";
import { SortOptions } from "@modules/store/components/refinement-list/sort-products";
import PaginatedProducts from "@modules/store/templates/paginated-products";
import { Suspense } from "react";

import type { FilterOption } from "../../../types/filters";
import PageHero from "../../store/components/page-hero";

export default function CollectionTemplate({
  sortBy,
  collection,
  page,
  countryCode,
  categories,
  types,
  tags,
  optionValues,
  typeId,
  tagId,
  categoryId,
  optionValueId,
  priceFrom,
  priceTo,
}: {
  sortBy?: SortOptions;
  collection: HttpTypes.StoreCollection;
  page?: string;
  countryCode: string;
  categories?: FilterOption[];
  types?: FilterOption[];
  tags?: FilterOption[];
  optionValues?: Record<string, OptionValueGroup>;
  typeId?: string[];
  tagId?: string[];
  categoryId?: string[];
  optionValueId?: string[];
  priceFrom?: string;
  priceTo?: string;
}) {
  const pageNumber = page ? parseInt(page) : 1;
  const sort = sortBy || "created_at";

  return (
    <>
      <PageHero title={collection.title} />
      <div className="sf-listing small:flex-row small:items-start small:gap-10">
        <RefinementList
          sortBy={sort}
          categories={categories}
          types={types}
          tags={tags}
          optionValues={optionValues}
        />
        <div className="w-full min-w-0">
          <Suspense
            fallback={
              <SkeletonProductGrid
                numberOfProducts={collection.products?.length}
              />
            }
          >
            <PaginatedProducts
              sortBy={sort}
              page={pageNumber}
              collectionId={collection.id}
              categoryId={categoryId}
              countryCode={countryCode}
              typeId={typeId}
              tagId={tagId}
              optionValueId={optionValueId}
              priceFrom={priceFrom}
              priceTo={priceTo}
            />
          </Suspense>
        </div>
      </div>
    </>
  );
}
