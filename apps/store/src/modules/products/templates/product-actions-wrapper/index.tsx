import { listProducts } from "@lib/data/products";
import { HttpTypes } from "@medusajs/types";
import ProductActions from "@modules/products/components/product-actions";

/**
 * Fetches real time pricing for a product and renders the product actions component.
 */
export default async function ProductActionsWrapper({
  id,
  region,
}: {
  id: string;
  region: HttpTypes.StoreRegion;
}) {
  const product = await listProducts({
    // The store product endpoint accepts `id`, but the SDK's query type omits it.
    queryParams: {
      id: [id],
    } as unknown as HttpTypes.FindParams & HttpTypes.StoreProductParams,
    regionId: region.id,
  }).then(({ response }) => response.products[0]);

  if (!product) {
    return null;
  }

  return <ProductActions product={product} region={region} />;
}
