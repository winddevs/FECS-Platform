import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";

import { trackCartEventWorkflow } from "../../../workflows/track-cart-events";
import {
  trackProductViewWorkflow,
  trackSearchEventWorkflow,
} from "../../../workflows/track-user-events";

type AnalyticsEventBody = {
  event?: string;
  properties?: {
    product_id?: string;
    customer_id?: string;
    variant_id?: string;
    query?: string;
    results_count?: number;
    cart_id?: string;
  };
};

export const POST = async (req: MedusaRequest, res: MedusaResponse) => {
  const body = req.body as AnalyticsEventBody | null;
  const event = body?.event;
  const properties = body?.properties ?? {};

  try {
    switch (event) {
      case "product_viewed": {
        if (!properties.product_id) {
          return res.status(400).json({ error: "product_id is required" });
        }
        await trackProductViewWorkflow(req.scope).run({
          input: {
            product_id: properties.product_id,
            customer_id: properties.customer_id,
            variant_id: properties.variant_id,
          },
        });
        break;
      }

      case "search_performed": {
        if (!properties.query) {
          return res.status(400).json({ error: "query is required" });
        }
        await trackSearchEventWorkflow(req.scope).run({
          input: {
            query: properties.query,
            results_count: properties.results_count || 0,
            customer_id: properties.customer_id,
          },
        });
        break;
      }

      case "add_to_cart": {
        if (properties.cart_id) {
          await trackCartEventWorkflow(req.scope).run({
            input: {
              cart_id: properties.cart_id,
              event_type: "item_added",
              customer_id: properties.customer_id,
            },
          });
        }
        break;
      }

      default:
        return res.status(400).json({
          error: `Unsupported event type: ${event}`,
        });
    }

    return res.status(200).json({
      success: true,
      message: `Event ${event} tracked successfully`,
    });
  } catch (error) {
    console.error("Analytics tracking error:", error);
    return res.status(500).json({
      error: "Failed to track analytics event",
    });
  }
};
