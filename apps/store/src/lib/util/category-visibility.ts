export type CategoryVisibilityNode = {
  id: string;
  parent_category?: { id: string } | null;
  products?: unknown[] | null;
};

/**
 * IDs of categories that have products, plus their ancestors.
 *
 * The category list comes from Medusa with direct products expanded, so a
 * parent that only has products in a child is found by walking up the tree.
 */
export const visibleCategoryIds = (
  categories: CategoryVisibilityNode[]
): Set<string> => {
  const visible = new Set(
    categories
      .filter((category) => (category.products?.length ?? 0) > 0)
      .map((category) => category.id)
  );
  const parentById = new Map(
    categories.map((category) => [
      category.id,
      category.parent_category?.id ?? null,
    ])
  );

  let changed = true;
  while (changed) {
    changed = false;
    for (const id of visible) {
      const parentId = parentById.get(id);
      if (parentId && !visible.has(parentId)) {
        visible.add(parentId);
        changed = true;
      }
    }
  }

  return visible;
};
