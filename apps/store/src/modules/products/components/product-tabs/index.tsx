"use client";

import { HttpTypes } from "@medusajs/types";
import Back from "@modules/common/icons/back";
import FastDelivery from "@modules/common/icons/fast-delivery";
import Refresh from "@modules/common/icons/refresh";
import { useTranslations } from "next-intl";

import Accordion from "./accordion";

type ProductTabsProps = {
  product: HttpTypes.StoreProduct;
};

type SizeGuideRow = {
  size: string;
  bust: number;
  waist: number;
  hip: number;
};

type DetailField = {
  label: string;
  value: string | null | undefined;
};

const getMetadataText = (
  product: HttpTypes.StoreProduct,
  key: string
): string | null => {
  const value = product.metadata?.[key];
  return typeof value === "string" && value.trim().length > 0 ? value : null;
};

const isSizeGuideRow = (value: unknown): value is SizeGuideRow => {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const row = value as Record<string, unknown>;
  return (
    typeof row.size === "string" &&
    typeof row.bust === "number" &&
    typeof row.waist === "number" &&
    typeof row.hip === "number"
  );
};

const parseSizeGuide = (product: HttpTypes.StoreProduct): SizeGuideRow[] => {
  const raw = product.metadata?.size_chart;
  if (typeof raw !== "string") {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isSizeGuideRow) : [];
  } catch {
    return [];
  }
};

const ProductTabs = ({ product }: ProductTabsProps) => {
  const t = useTranslations("products.tabs");
  const sizeGuide = parseSizeGuide(product);
  const tabs = [
    {
      label: t("productInformation"),
      component: <ProductInfoTab product={product} />,
    },
    ...(sizeGuide.length > 0
      ? [
          {
            label: t("sizeGuide"),
            component: <SizeGuideTab product={product} rows={sizeGuide} />,
          },
        ]
      : []),
    {
      label: t("shippingReturns"),
      component: <ShippingInfoTab />,
    },
  ];

  return (
    <div className="w-full">
      <Accordion type="multiple">
        {tabs.map((tab) => (
          <Accordion.Item
            key={tab.label}
            title={tab.label}
            headingSize="medium"
            value={tab.label}
          >
            {tab.component}
          </Accordion.Item>
        ))}
      </Accordion>
    </div>
  );
};

const ProductInfoTab = ({ product }: ProductTabsProps) => {
  const t = useTranslations("products.tabs");
  const detailFields: DetailField[] = [
    {
      label: t("productCode"),
      value: getMetadataText(product, "product_code"),
    },
    { label: t("color"), value: getMetadataText(product, "color") },
    { label: t("material"), value: product.material },
    { label: t("fit"), value: getMetadataText(product, "fit") },
    { label: t("design"), value: getMetadataText(product, "design") },
    { label: t("model"), value: getMetadataText(product, "model_info") },
    { label: t("gift"), value: getMetadataText(product, "gift") },
    { label: t("type"), value: product.type?.value },
    { label: t("origin"), value: product.origin_country },
    {
      label: t("weight"),
      value: product.weight
        ? t("weightValue", { weight: product.weight })
        : null,
    },
    {
      label: t("dimensions"),
      value:
        product.length && product.width && product.height
          ? t("dimensionsValue", {
              length: product.length,
              width: product.width,
              height: product.height,
            })
          : null,
    },
  ];
  const visibleFields = detailFields.filter(
    (field): field is { label: string; value: string } => Boolean(field.value)
  );
  const careInstructions = getMetadataText(product, "care_instructions");

  return (
    <div className="py-4 text-sm leading-6 text-[var(--sf-ink-soft)]">
      {visibleFields.length > 0 && (
        <dl className="sf-pdp-specs">
          {visibleFields.map((field) => (
            <div key={field.label}>
              <dt>{field.label}</dt>
              <dd>{field.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {careInstructions && (
        <div className="sf-pdp-care">
          <h3>{t("care")}</h3>
          <p className="whitespace-pre-line">{careInstructions}</p>
        </div>
      )}
    </div>
  );
};

const SizeGuideTab = ({
  product,
  rows,
}: {
  product: HttpTypes.StoreProduct;
  rows: SizeGuideRow[];
}) => {
  const t = useTranslations("products.tabs");
  const note = getMetadataText(product, "size_note") ?? t("sizeGuideNote");

  return (
    <div className="sf-size-guide">
      <p>{t("sizeGuideIntro")}</p>
      <div className="sf-size-table-wrap">
        <table className="sf-size-table">
          <caption className="sf-visually-hidden">
            {t("sizeGuideTitle")}
          </caption>
          <thead>
            <tr>
              <th scope="col">{t("size")}</th>
              <th scope="col">{t("bust")}</th>
              <th scope="col">{t("waist")}</th>
              <th scope="col">{t("hip")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.size}>
                <th scope="row">{row.size}</th>
                <td>{row.bust}</td>
                <td>{row.waist}</td>
                <td>{row.hip}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="sf-size-guide-note">{note}</p>
    </div>
  );
};

const ShippingInfoTab = () => {
  const t = useTranslations("products.tabs");
  return (
    <div className="py-4 text-sm leading-6 text-[var(--sf-ink-soft)]">
      <div className="grid grid-cols-1 gap-y-6">
        <div className="flex items-start gap-x-2">
          <FastDelivery />
          <div>
            <span className="font-semibold">{t("fastDeliveryTitle")}</span>
            <p className="max-w-sm">{t("fastDeliveryText")}</p>
          </div>
        </div>
        <div className="flex items-start gap-x-2">
          <Refresh />
          <div>
            <span className="font-semibold">{t("exchangesTitle")}</span>
            <p className="max-w-sm">{t("exchangesText")}</p>
          </div>
        </div>
        <div className="flex items-start gap-x-2">
          <Back />
          <div>
            <span className="font-semibold">{t("returnsTitle")}</span>
            <p className="max-w-sm">{t("returnsText")}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProductTabs;
