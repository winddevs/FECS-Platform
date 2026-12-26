import assert from "node:assert/strict";
import { test } from "node:test";

import {
  adminOrderUrl,
  parseAdminOrderRecipients,
} from "./admin-order-recipients";
test("an unset or blank value means no recipients", () => {
  assert.deepEqual(parseAdminOrderRecipients(undefined), {
    valid: [],
    invalid: [],
  });
  assert.deepEqual(parseAdminOrderRecipients("  , ;  "), {
    valid: [],
    invalid: [],
  });
});
test("splits on commas, semicolons and whitespace", () => {
  const { valid } = parseAdminOrderRecipients(
    "a@shop.vn, b@shop.vn;c@shop.vn\nd@shop.vn"
  );
  assert.deepEqual(valid, ["a@shop.vn", "b@shop.vn", "c@shop.vn", "d@shop.vn"]);
});
test("removes duplicates regardless of case and reports invalid entries", () => {
  const result = parseAdminOrderRecipients(
    "Admin@shop.vn,admin@SHOP.vn,not-an-email,x@y"
  );
  assert.deepEqual(result.valid, ["Admin@shop.vn"]);
  assert.deepEqual(result.invalid, ["not-an-email", "x@y"]);
});
test("builds the admin order link from BACKEND_URL", () => {
  assert.equal(
    adminOrderUrl("http://localhost:9100/", "order_1"),
    "http://localhost:9100/app/orders/order_1"
  );
  assert.equal(adminOrderUrl(undefined, "order_1"), undefined);
  assert.equal(adminOrderUrl("  ", "order_1"), undefined);
});
