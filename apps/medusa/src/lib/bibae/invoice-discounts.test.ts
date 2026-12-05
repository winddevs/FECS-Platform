import assert from "node:assert/strict";
import { test } from "node:test";

import {
  BIBAE_INVOICE_DISCOUNTS,
  invoiceDiscountForAmount,
  shouldApplyInvoiceDiscount,
} from "./invoice-discounts";

test("the invoice discount tiers follow the BIBAE thresholds", () => {
  assert.equal(invoiceDiscountForAmount(1_499_999), null);
  assert.equal(invoiceDiscountForAmount(1_500_000)?.percentage, 3);
  assert.equal(invoiceDiscountForAmount(2_499_999)?.percentage, 3);
  assert.equal(invoiceDiscountForAmount(2_500_000)?.percentage, 7);
  assert.equal(invoiceDiscountForAmount(3_999_999)?.percentage, 7);
  assert.equal(invoiceDiscountForAmount(4_000_000)?.percentage, 10);
  assert.equal(invoiceDiscountForAmount(10_000_000)?.percentage, 10);
});

test("only the matching tier is active at each threshold", () => {
  for (const amount of [1_500_000, 2_500_000, 4_000_000]) {
    const matches = BIBAE_INVOICE_DISCOUNTS.filter(
      (discount) =>
        amount >= discount.minimum &&
        (discount.maximum === null || amount < discount.maximum)
    );
    assert.equal(matches.length, 1);
  }
});

test("the invoice discount does not combine with manual promotion codes", () => {
  assert.equal(
    shouldApplyInvoiceDiscount({
      action: "add",
      promoCodes: ["WELCOME10"],
      cartPromotionCodes: [],
    }),
    false
  );
  assert.equal(
    shouldApplyInvoiceDiscount({
      action: "replace",
      promoCodes: ["BIBAE-INVOICE-7", "WELCOME10"],
      cartPromotionCodes: [],
    }),
    false
  );
});

test("the invoice discount applies without a manual promotion", () => {
  assert.equal(
    shouldApplyInvoiceDiscount({
      action: "replace",
      promoCodes: ["BIBAE-INVOICE-7"],
      cartPromotionCodes: [],
    }),
    true
  );
  assert.equal(
    shouldApplyInvoiceDiscount({
      action: "add",
      promoCodes: [],
      cartPromotionCodes: ["BIBAE-INVOICE-3"],
    }),
    true
  );
});

test("removing the last manual promotion restores the invoice discount", () => {
  assert.equal(
    shouldApplyInvoiceDiscount({
      action: "remove",
      promoCodes: ["WELCOME10"],
      cartPromotionCodes: ["WELCOME10", "BIBAE-INVOICE-7"],
    }),
    true
  );
});
