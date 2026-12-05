import {
  createWorkflow,
  transform,
  when,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import {
  updateProductsWorkflow,
  useQueryGraphStep,
} from "@medusajs/medusa/core-flows";

import { buildProductMediaUpdates } from "../lib/media/product-media-updates";
import { uploadProductMediaStep } from "./steps/upload-product-media";

type WorkflowInput = {
  product_ids: string[];
};

/**
 * Copies Medusa originals to Payload and rewrites the product records to the
 * protected derivatives. Run before making `ecommerce-medusa` private.
 */
export const backfillProductMediaWorkflow = createWorkflow(
  "backfill-product-media",
  (input: WorkflowInput) => {
    const { data: products } = useQueryGraphStep({
      entity: "product",
      fields: [
        "id",
        "thumbnail",
        "metadata",
        "images.*",
        "images.metadata",
        "variants.*",
        "variants.metadata",
      ],
      filters: {
        id: input.product_ids,
      },
      options: {
        throwIfKeyNotFound: true,
      },
    });

    const mediaMappings = uploadProductMediaStep({
      products,
    });

    const updates = transform({ products, mediaMappings }, (data) =>
      buildProductMediaUpdates(data.products, data.mediaMappings)
    );

    when({ updates }, (data) => data.updates.length > 0).then(() => {
      updateProductsWorkflow.runAsStep({
        input: {
          products: updates,
        },
      });
    });

    const updatedCount = transform({ updates }, (data) => data.updates.length);

    return new WorkflowResponse({
      updated: updatedCount,
      mappings: mediaMappings,
    });
  }
);
