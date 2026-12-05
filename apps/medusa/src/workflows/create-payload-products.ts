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
import { createPayloadItemsStep } from "./steps/create-payload-items";
import { uploadProductMediaStep } from "./steps/upload-product-media";

type WorkflowInput = {
  product_ids: string[];
};

export const createPayloadProductsWorkflow = createWorkflow(
  "create-payload-products",
  (input: WorkflowInput) => {
    const { data: products } = useQueryGraphStep({
      entity: "product",
      fields: [
        "id",
        "title",
        "subtitle",
        "description",
        "created_at",
        "updated_at",
        "options.*",
        "variants.*",
        "variants.options.*",
        "variants.metadata",
        "thumbnail",
        "metadata",
        "images.*",
        "images.metadata",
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

    const createData = transform({ products, mediaMappings }, (data) => {
      const mediaMap = new Map(data.mediaMappings.map((m) => [m.productId, m]));

      return {
        collection: "products",
        items: data.products.map((product) => {
          const media = mediaMap.get(product.id);

          return {
            medusa_id: product.id,
            createdAt: product.created_at as string,
            updatedAt: product.updated_at as string,
            title: product.title,
            subtitle: product.subtitle,
            description: product.description || "",
            thumbnail: media?.thumbnailId || undefined,
            images: media?.imageIds?.length
              ? media.imageIds.map((id) => ({ image: id }))
              : undefined,
            options: product.options.map((option) => ({
              title: option.title,
              medusa_id: option.id,
            })),
            variants: product.variants.map((variant) => ({
              title: variant.title,
              medusa_id: variant.id,
              option_values: variant.options.map((option) => ({
                medusa_id: option.id,
                medusa_option_id: option.option?.id,
                value: option.value,
              })),
            })),
          };
        }),
      };
    });

    const { items } = createPayloadItemsStep(createData);

    const updateData = transform(
      {
        items,
        products,
        mediaMappings,
      },
      (data) => {
        const mediaUpdates = buildProductMediaUpdates(
          data.products,
          data.mediaMappings
        );
        const mediaByProduct = new Map(
          mediaUpdates.map((update) => [update.id, update])
        );

        return data.items.map((item: { medusa_id: string; id: number }) => {
          const media = mediaByProduct.get(item.medusa_id);
          return {
            id: item.medusa_id,
            ...(media?.thumbnail ? { thumbnail: media.thumbnail } : {}),
            ...(media?.images ? { images: media.images } : {}),
            ...(media?.variants ? { variants: media.variants } : {}),
            metadata: {
              ...media?.metadata,
              payload_id: item.id,
            },
          };
        });
      }
    );

    when({ updateData }, (data) => data.updateData.length > 0).then(() => {
      updateProductsWorkflow.runAsStep({
        input: {
          products: updateData,
        },
      });
    });

    return new WorkflowResponse({
      items,
    });
  }
);
