import type { BigNumberValue, OrderDTO } from "@medusajs/framework/types";
import type { ReactElement } from "react";
import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Link,
  Preview,
  Section,
  Tailwind,
  Text,
  pixelBasedPreset,
} from "react-email";

import {
  type EmailLocale,
  INTL_LOCALE_TAGS,
  emailCopy,
  formatEmailDate,
  resolveOrderLocale,
} from "../i18n";
const emailTheme = {
  presets: [pixelBasedPreset],
  theme: {
    extend: {
      colors: {
        background: "#ffffff",
        border: "#e5e7eb",
        foreground: "#1a1a1a",
        muted: { DEFAULT: "#f7f7f7", foreground: "#737373" },
        primary: { DEFAULT: "#27272a", foreground: "#fbfbfb" },
      },
      fontFamily: {
        sans: ["Inter", "Helvetica", "Arial", "sans-serif"],
      },
    },
  },
};
type AdminOrderPlacedEmailProps = {
  order: OrderDTO;
  /** Overrides the locale resolved from `order.locale` / `order.metadata.locale`. */
  locale?: EmailLocale;
  /** Link to the order in the Medusa Admin. Hidden when empty. */
  admin_url?: string;
};
const formatAmount = (
  formatter: Intl.NumberFormat,
  value: BigNumberValue | undefined
): string => {
  if (typeof value === "number") {
    return formatter.format(value);
  }
  if (typeof value === "string") {
    return formatter.format(Number.parseFloat(value));
  }
  return value?.toString() ?? "";
};
function AdminOrderPlacedEmailComponent({
  order,
  locale: localeOverride,
  admin_url,
}: AdminOrderPlacedEmailProps): ReactElement {
  const locale = localeOverride ?? resolveOrderLocale(order);
  const copy = emailCopy[locale].adminOrderPlaced;
  const { brand, footerRights } = emailCopy[locale].common;
  const address = order.shipping_address;
  const customerName = (
    locale === "vi"
      ? [address?.last_name, address?.first_name]
      : [address?.first_name, address?.last_name]
  )
    .filter(Boolean)
    .join(" ");
  const customerLines = [customerName, order.email, address?.phone].filter(
    Boolean
  );
  const addressLines = [
    address?.address_1,
    address?.address_2,
    [address?.city, address?.province].filter(Boolean).join(", "),
  ].filter(Boolean);
  // Medusa v2 amounts are major units (250000 VND, 19.99 USD): no scaling.
  const formatter = new Intl.NumberFormat(INTL_LOCALE_TAGS[locale], {
    style: "currency",
    currencyDisplay: "narrowSymbol",
    currency: order.currency_code,
  });
  return (
    <Tailwind config={emailTheme}>
      <Html lang={locale}>
        <Head />
        <Preview>{copy.preview(order.display_id)}</Preview>
        <Body className="bg-muted font-sans py-10">
          <Container className="bg-background border border-border rounded-[19px] mx-auto max-w-[520px] overflow-hidden">
            <Section className="bg-primary px-10 py-6">
              <Text className="text-primary-foreground text-base font-bold tracking-tight m-0">
                {brand}
              </Text>
            </Section>
            <Section className="px-10 pt-10 pb-6">
              <Text className="inline-block bg-muted border border-border rounded-full text-muted-foreground text-[11px] font-semibold uppercase tracking-widest px-3 py-1 m-0 mb-6">
                {copy.badge}
              </Text>
              <Heading
                as="h1"
                className="text-foreground text-2xl font-bold tracking-tight leading-snug m-0 mb-3"
              >
                {copy.heading(order.display_id)}
              </Heading>
              <Text className="text-muted-foreground text-sm leading-6 m-0 mb-1">
                {copy.intro}
              </Text>
              <Text className="text-muted-foreground text-sm leading-6 m-0">
                {copy.orderDate(formatEmailDate(order.created_at, locale))}
              </Text>
            </Section>
            <Section className="px-10 pb-6">
              <Text className="text-foreground text-sm font-semibold m-0 mb-2">
                {copy.customerHeading}
              </Text>
              {customerLines.map((line) => (
                <Text
                  key={line}
                  className="text-muted-foreground text-sm leading-5 m-0"
                >
                  {line}
                </Text>
              ))}
            </Section>
            <Section className="px-10 pb-6">
              <Text className="text-foreground text-sm font-semibold m-0 mb-2">
                {copy.itemsHeading}
              </Text>
              {order.items?.map((item) => (
                <Section key={item.id} className="border-b border-border py-2">
                  <Text className="text-foreground text-sm m-0">
                    {item.product_title}
                    {item.variant_title ? ` - ${item.variant_title}` : ""}
                  </Text>
                  <Text className="text-muted-foreground text-xs m-0">
                    {copy.quantity(item.quantity)} ·{" "}
                    {formatAmount(formatter, item.total)}
                  </Text>
                </Section>
              ))}
              <Text className="text-foreground text-sm font-semibold mt-4 mb-0">
                {copy.total}: {formatAmount(formatter, order.total)}
              </Text>
            </Section>
            {addressLines.length > 0 ? (
              <Section className="px-10 pb-6">
                <Text className="text-foreground text-sm font-semibold m-0 mb-2">
                  {copy.shippingAddressHeading}
                </Text>
                {addressLines.map((line) => (
                  <Text
                    key={line}
                    className="text-muted-foreground text-sm leading-5 m-0"
                  >
                    {line}
                  </Text>
                ))}
              </Section>
            ) : null}
            {admin_url ? (
              <Section className="px-10 pb-8 text-center">
                <Link
                  href={admin_url}
                  className="bg-primary text-primary-foreground text-sm font-semibold rounded-[15px] px-7 py-3.5 no-underline inline-block"
                >
                  {copy.openInAdmin}
                </Link>
              </Section>
            ) : null}
            <Section className="border-t border-border mx-10" />
            <Section className="px-10 py-6">
              <Text className="text-muted-foreground text-xs leading-5 m-0">
                {copy.reference(order.id)}
              </Text>
              <Text className="text-muted-foreground text-xs leading-5 m-0">
                {footerRights(new Date().getFullYear())}
              </Text>
            </Section>
          </Container>
        </Body>
      </Html>
    </Tailwind>
  );
}
export const AdminOrderPlacedEmail = (props: AdminOrderPlacedEmailProps) => (
  <AdminOrderPlacedEmailComponent {...props} />
);
