import { SubscriberArgs, type SubscriberConfig } from "@medusajs/framework";

import { parseAdminOrderRecipients } from "../lib/admin-order-recipients";
import { generateInvoicePdfWorkflow } from "../workflows/generate-invoice-pdf";
import { sendAdminOrderAlertWorkflow } from "../workflows/send-admin-order-alert";
import { sendOrderConfirmationWorkflow } from "../workflows/send-order-confirmation";
import { trackOrderPlacedWorkflow } from "../workflows/track-order-placed";

export default async function orderPlacedHandler({
  event: { data },
  container,
}: SubscriberArgs<{ id: string }>) {
  await trackOrderPlacedWorkflow(container).run({
    input: {
      order_id: data.id,
    },
  });

  // The invoice is attached to the single order confirmation email. A failure
  // to render it must never block the confirmation itself.
  let invoicePdfBase64: string | undefined;
  try {
    const {
      result: { pdf_buffer },
    } = await generateInvoicePdfWorkflow(container).run({
      input: {
        order_id: data.id,
      },
    });
    // Medusa notification attachments carry base64 content; the SMTP
    // provider forwards it as-is.
    invoicePdfBase64 = Buffer.from(pdf_buffer).toString("base64");
  } catch (error) {
    const logger = container.resolve("logger");
    logger.warn(
      `Could not generate the invoice for order ${data.id}; sending the confirmation without it: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }

  await sendOrderConfirmationWorkflow(container).run({
    input: {
      id: data.id,
      invoice_pdf_base64: invoicePdfBase64,
    },
  });
  await notifyAdmins(container, data.id);
}
/**
 * "New order" email to ADMIN_ORDER_EMAILS. Off when the variable is empty. It
 * runs after the customer's confirmation and must never fail the subscriber:
 * a retry would send the customer a second confirmation.
 */
async function notifyAdmins(
  container: SubscriberArgs<{ id: string }>["container"],
  orderId: string
) {
  const logger = container.resolve("logger");
  const { valid, invalid } = parseAdminOrderRecipients(
    process.env.ADMIN_ORDER_EMAILS
  );
  if (invalid.length > 0) {
    logger.warn(
      `ADMIN_ORDER_EMAILS: ignored ${invalid.length} invalid address(es).`
    );
  }
  if (valid.length === 0) {
    return;
  }
  try {
    await sendAdminOrderAlertWorkflow(container).run({
      input: { id: orderId, recipients: valid },
    });
  } catch (error) {
    logger.warn(
      `Could not send the admin alert for order ${orderId}: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }
}
export const config: SubscriberConfig = {
  event: "order.placed",
};
