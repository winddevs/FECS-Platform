import {
  getLookbookEditorial,
  getLookbookEditorialById,
} from "@lib/data/lookbooks";

import { isRunwayEnabled } from "@/modules/lookbook-studio/flags";
import { resolveRunwayDTO } from "@/modules/lookbook-studio/server/resolve-runway";
import { RunwayExperience } from "@/modules/runway/components/RunwayExperience";

type RunwayLookbookBlockProps = {
  lookbook: string | number | { id?: string | number; slug?: string | null };
  presentation?: "full" | "embedded" | null;
  ctaLabel?: string | null;
  locale: string;
  countryCode: string;
};

const relation = (
  value: RunwayLookbookBlockProps["lookbook"]
): { id: string | null; slug: string | null } => {
  if (typeof value === "string" || typeof value === "number") {
    return { id: String(value), slug: null };
  }
  return {
    id: value?.id === undefined ? null : String(value.id),
    slug: value?.slug ?? null,
  };
};

export const RunwayLookbookBlock = async ({
  lookbook,
  presentation = "embedded",
  ctaLabel,
  locale,
  countryCode,
}: RunwayLookbookBlockProps) => {
  if (!isRunwayEnabled()) return null;

  const ref = relation(lookbook);
  const editorial = ref.slug
    ? await getLookbookEditorial(ref.slug, locale)
    : ref.id
      ? await getLookbookEditorialById(ref.id, locale)
      : null;
  if (!editorial || editorial.looks.length === 0) return null;

  const data = await resolveRunwayDTO(editorial, locale, countryCode);
  const path = `/${locale}/${countryCode}/lookbooks/${editorial.slug}`;

  return (
    <section
      aria-label={editorial.title}
      data-presentation={presentation}
      style={{ width: "100%" }}
    >
      <header style={{ padding: "0 0 1.5rem" }}>
        <h2 style={{ margin: 0, fontSize: "clamp(1.75rem, 4vw, 3.5rem)" }}>
          {editorial.title}
        </h2>
        {editorial.description ? <p>{editorial.description}</p> : null}
      </header>
      <RunwayExperience data={data} variant="embedded" />
      {presentation === "full" ? (
        <p style={{ marginTop: "1rem" }}>
          <a href={path}>{ctaLabel || editorial.title}</a>
        </p>
      ) : null}
    </section>
  );
};

export default RunwayLookbookBlock;
