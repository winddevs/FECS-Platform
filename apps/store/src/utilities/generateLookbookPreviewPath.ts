import type { PayloadRequest } from "payload";

type Props = {
  slug: string;
  locale?: string;
  countryCode?: string;
  req: PayloadRequest;
};

/** Authenticated admin preview entry for a draft lookbook. */
export const generateLookbookPreviewPath = ({
  slug,
  locale,
  countryCode,
  req,
}: Props): string => {
  const selectedLocale =
    locale ?? (typeof req.locale === "string" ? req.locale : "vi");
  const selectedCountry =
    countryCode ?? process.env.NEXT_PUBLIC_DEFAULT_REGION ?? "vn";
  const params = new URLSearchParams({
    slug,
    locale: selectedLocale,
    countryCode: selectedCountry,
    previewSecret: process.env.PREVIEW_SECRET || "",
  });
  return `/next/lookbook-preview?${params.toString()}`;
};
