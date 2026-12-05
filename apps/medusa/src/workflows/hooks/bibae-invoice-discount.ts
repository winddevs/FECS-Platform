import { PromotionActions } from "@medusajs/framework/utils";
import { StepResponse } from "@medusajs/framework/workflows-sdk";
import { updateCartPromotionsWorkflow } from "@medusajs/medusa/core-flows";

import {
  BIBAE_INVOICE_DISCOUNT_FLAG,
  shouldApplyInvoiceDiscount,
} from "../../lib/bibae/invoice-discounts";

/**
 * Makes BIBAE invoice discounts non-combinable with manual vouchers.
 *
 * Automatic promotions are evaluated on every cart refresh. We expose a
 * boolean in the promotion context that is false as soon as the resulting
 * cart would contain a non-BIBAE promotion code. The three invoice-tier
 * promotions require this flag, so only the manual promotion is applied.
 */
updateCartPromotionsWorkflow.hooks.setPromotionContext(
  async ({ cart, action, promo_codes }) => {
    const cartPromotionCodes = (
      (cart.promotions ?? []) as { code?: string | null }[]
    ).flatMap((promotion) => (promotion.code ? [promotion.code] : []));
    const eligible = shouldApplyInvoiceDiscount({
      action: action ?? PromotionActions.REPLACE,
      promoCodes: promo_codes,
      cartPromotionCodes,
    });

    return new StepResponse({
      metadata: {
        ...cart.metadata,
        [BIBAE_INVOICE_DISCOUNT_FLAG]: eligible,
      },
    });
  }
);
