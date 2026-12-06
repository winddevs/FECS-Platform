import type { Payload } from "payload";

import {
  LOOKBOOK_LIMITS,
  LOOKBOOK_MEDIA_POLICY_VERSION,
  type ReadinessReport,
  type StudioIssue,
  issue,
} from "./contracts";

export type StructuralLook = {
  lookKey?: unknown;
  title?: unknown;
  alt?: unknown;
  modelImage?: unknown;
  editorialOnly?: unknown;
  products?: unknown;
};

export type StructuralLookbook = {
  title?: unknown;
  slug?: unknown;
  cover?: unknown;
  looks?: unknown;
};

type LookProductInput = {
  product?: unknown;
  variantHint?: unknown;
};

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const present = (value: unknown): boolean =>
  value !== null && value !== undefined && value !== "";
const text = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

/** Checks that do not need a database or an external commerce call. */
export const findStructuralIssues = (
  lookbook: StructuralLookbook
): StudioIssue[] => {
  const issues: StudioIssue[] = [];

  if (!text(lookbook.title)) {
    issues.push(issue("LOCALE_REQUIRED", "title"));
  }
  if (!SLUG_PATTERN.test(text(lookbook.slug))) {
    issues.push(issue("LOCALE_REQUIRED", "slug"));
  }
  if (!present(lookbook.cover)) {
    issues.push(issue("COVER_REQUIRED", "cover"));
  }

  const looks = Array.isArray(lookbook.looks) ? lookbook.looks : [];
  if (looks.length === 0) {
    issues.push(issue("LOOK_REQUIRED", "looks"));
  }
  if (looks.length > LOOKBOOK_LIMITS.maxLooks) {
    issues.push(issue("LOOK_LIMIT", "looks"));
  }

  const seenKeys = new Set<string>();
  looks.forEach((rawLook, index) => {
    const look = (rawLook ?? {}) as StructuralLook;
    const path = `looks.${index}`;
    const lookKey = text(look.lookKey);

    if (!lookKey || seenKeys.has(lookKey)) {
      issues.push(
        issue("DUPLICATE_LOOK_KEY", `${path}.lookKey`, {
          lookKey: lookKey || undefined,
        })
      );
    } else {
      seenKeys.add(lookKey);
    }

    if (!text(look.title) || !text(look.alt)) {
      issues.push(
        issue("LOCALE_REQUIRED", `${path}.title`, {
          lookKey: lookKey || undefined,
        })
      );
    }
    if (!present(look.modelImage)) {
      issues.push(
        issue("MEDIA_REQUIRED", `${path}.modelImage`, {
          lookKey: lookKey || undefined,
        })
      );
    }

    const products = Array.isArray(look.products) ? look.products : [];
    if (products.length > LOOKBOOK_LIMITS.maxProductsPerLook) {
      issues.push(
        issue("LOOK_PRODUCT_LIMIT", `${path}.products`, {
          lookKey: lookKey || undefined,
        })
      );
    }
    if (products.length === 0 && look.editorialOnly !== true) {
      issues.push(
        issue("PRODUCTS_REQUIRED", `${path}.products`, {
          lookKey: lookKey || undefined,
        })
      );
    }

    products.forEach((rawProduct, productIndex) => {
      const product = (rawProduct ?? {}) as LookProductInput;
      if (!present(product.product)) {
        issues.push(
          issue(
            "PRODUCT_MAPPING_INVALID",
            `${path}.products.${productIndex}.product`,
            { lookKey: lookKey || undefined }
          )
        );
      }
    });
  });

  return issues;
};

export const createReadinessReport = ({
  lookbookId,
  revision,
  issues,
  checkedAt = new Date().toISOString(),
}: {
  lookbookId: string;
  revision: string;
  issues: StudioIssue[];
  checkedAt?: string;
}): ReadinessReport => ({
  lookbookId,
  revision,
  checkedAt,
  policyVersion: LOOKBOOK_MEDIA_POLICY_VERSION,
  ready: !issues.some((entry) => entry.severity === "blocker"),
  issues,
});

export type LookbookReadinessLoader = (
  payload: Payload,
  lookbook: Record<string, unknown>
) => Promise<StudioIssue[]>;

/** Kept as a named export so tests and callers can compose other checks. */
export const mergeIssues = (...groups: StudioIssue[][]): StudioIssue[] =>
  groups.flat();
