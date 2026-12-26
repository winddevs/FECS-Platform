import { getDefaultEmailLocale } from "@ecommerce/email";
import {
  createWorkflow,
  transform,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { useQueryGraphStep } from "@medusajs/medusa/core-flows";

import { adminOrderUrl } from "../lib/admin-order-recipients";
import { sendNotificationStep } from "./steps/send-notification";
type WorkflowInput = {
  id: string;
  /** Already validated addresses (see parseAdminOrderRecipients). */
  recipients: string[];
};
/** "New order" email to the shop's own addresses, one notification each. */
export const sendAdminOrderAlertWorkflow = createWorkflow(
  "send-admin-order-alert",
  (input: WorkflowInput) => {
    const { data: orders } = useQueryGraphStep({
      entity: "order",
      fields: [
        "id",
        "display_id",
        "created_at",
        "locale",
        "metadata",
        "email",
        "currency_code",
        "total",
        "items.*",
        "shipping_address.*",
      ],
      filters: {
        id: input.id,
      },
    });
    const notifications = transform({ orders, input }, (data) => {
      const [order] = data.orders;
      return data.input.recipients.map((to) => ({
        to,
        channel: "email",
        template: "admin-order-placed",
        data: {
          order,
          // The shop team reads the email, not the customer: use the shop's
          // language (EMAIL_DEFAULT_LOCALE), not the order's.
          locale: getDefaultEmailLocale(),
          admin_url: adminOrderUrl(process.env.BACKEND_URL, order.id),
        },
      }));
    });
    const notification = sendNotificationStep(notifications);
    return new WorkflowResponse(notification);
  }
);
