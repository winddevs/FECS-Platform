"use client";

import { applyPromotions, submitPromotionForm } from "@lib/data/cart";
import { convertToLocale } from "@lib/util/money";
import { HttpTypes } from "@medusajs/types";
import { Badge, Heading, Input, Label, Text } from "@medusajs/ui";
import Trash from "@modules/common/icons/trash";
import { useLocale, useTranslations } from "next-intl";
import React, { useActionState } from "react";

import ErrorMessage from "../error-message";
import { SubmitButton } from "../submit-button";

type DiscountCodeProps = {
  cart: HttpTypes.StoreCart & {
    promotions: HttpTypes.StorePromotion[];
  };
};

/** Codes the customer typed in; automatic promotions re-apply on their own. */
const toManualCodes = (
  promotions: { code?: string | null; is_automatic?: boolean | null }[]
): string[] =>
  promotions.flatMap((p) => (p.code && !p.is_automatic ? [p.code] : []));

const DiscountCode: React.FC<DiscountCodeProps> = ({ cart }) => {
  const t = useTranslations("checkout.discount");
  const locale = useLocale();
  const [isOpen, setIsOpen] = React.useState(false);

  const { promotions = [] } = cart;
  const removePromotionCode = async (code: string) => {
    const validPromotions = promotions.filter(
      (promotion) => promotion.code !== code
    );

    await applyPromotions(toManualCodes(validPromotions));
  };

  const addPromotionCode = async (formData: FormData) => {
    const code = formData.get("code");
    if (!code) {
      return;
    }
    const input = document.getElementById(
      "promotion-input"
    ) as HTMLInputElement;
    // `promo_codes` replaces the cart's codes, so resend the ones already applied.
    const codes = toManualCodes(promotions);
    codes.push(code.toString());

    await applyPromotions(codes);

    if (input) {
      input.value = "";
    }
  };

  const [message] = useActionState(submitPromotionForm, null);

  return (
    <div className="w-full bg-white flex flex-col">
      <div className="txt-medium">
        <form action={(a) => addPromotionCode(a)} className="w-full mb-5">
          <Label className="flex gap-x-1 my-2 items-center">
            <button
              onClick={() => setIsOpen(!isOpen)}
              type="button"
              className="txt-medium min-h-11 text-ui-fg-interactive hover:text-ui-fg-interactive-hover focus-visible:outline-2 focus-visible:outline-offset-2"
              data-testid="add-discount-button"
            >
              {t("add")}
            </button>

            {/* <Tooltip content="You can add multiple promotion codes">
              <InformationCircleSolid color="var(--fg-muted)" />
            </Tooltip> */}
          </Label>

          {isOpen && (
            <>
              <div className="flex w-full gap-x-2">
                <Input
                  className="size-full"
                  id="promotion-input"
                  name="code"
                  aria-label={t("inputLabel")}
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  autoFocus={false}
                  data-testid="discount-input"
                />
                <SubmitButton
                  variant="secondary"
                  data-testid="discount-apply-button"
                >
                  {t("apply")}
                </SubmitButton>
              </div>

              <ErrorMessage
                error={message}
                data-testid="discount-error-message"
              />
            </>
          )}
        </form>

        {promotions.some((promotion) => promotion.is_automatic) && (
          <p
            className="txt-small text-ui-fg-subtle mb-4"
            data-testid="invoice-discount-policy"
          >
            {t("invoicePolicy")}
          </p>
        )}
        {promotions.length > 0 && (
          <div className="w-full flex items-center">
            <div className="flex flex-col w-full">
              <Heading className="txt-medium mb-2">{t("applied")}</Heading>

              {promotions.map((promotion) => {
                return (
                  <div
                    key={promotion.id}
                    className="flex items-center justify-between w-full max-w-full mb-2"
                    data-testid="discount-row"
                  >
                    <Text className="flex gap-x-1 items-baseline txt-small-plus w-4/5 pr-1">
                      <span className="truncate" data-testid="discount-code">
                        <Badge
                          color={promotion.is_automatic ? "green" : "grey"}
                          size="small"
                        >
                          {promotion.code}
                        </Badge>{" "}
                        (
                        {promotion.application_method?.value !== undefined &&
                          promotion.application_method.currency_code !==
                            undefined && (
                            <>
                              {promotion.application_method.type ===
                              "percentage"
                                ? `${promotion.application_method.value}%`
                                : convertToLocale({
                                    amount: Number(
                                      promotion.application_method.value
                                    ),
                                    currency_code:
                                      promotion.application_method
                                        .currency_code,
                                    locale,
                                  })}
                            </>
                          )}
                        )
                        {/* {promotion.is_automatic && (
                          <Tooltip content="This promotion is automatically applied">
                            <InformationCircleSolid className="inline text-zinc-400" />
                          </Tooltip>
                        )} */}
                      </span>
                    </Text>
                    {!promotion.is_automatic && (
                      <button
                        className="flex items-center"
                        onClick={() => {
                          if (!promotion.code) {
                            return;
                          }

                          removePromotionCode(promotion.code);
                        }}
                        data-testid="remove-discount-button"
                      >
                        <Trash size={14} />
                        <span className="sr-only">{t("remove")}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default DiscountCode;
