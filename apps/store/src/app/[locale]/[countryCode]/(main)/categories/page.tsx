import { listCategories } from "@lib/data/categories";
import { localizedAlternates } from "@lib/seo/alternates";
import { visibleCategoryIds } from "@lib/util/category-visibility";
import LocalizedClientLink from "@modules/common/components/localized-client-link";
import PageHero from "@modules/store/components/page-hero";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

type Props = {
  params: Promise<{ locale: string; countryCode: string }>;
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale, countryCode } = await props.params;
  const t = await getTranslations({
    locale,
    namespace: "store.categoriesPage",
  });

  return {
    title: t("title"),
    description: t("description"),
    alternates: localizedAlternates({
      locale,
      countryCode,
      path: "/categories",
    }),
  };
}

export default async function CategoriesPage(props: Props) {
  const { locale } = await props.params;
  const [categories, t] = await Promise.all([
    listCategories({ limit: 100 }),
    getTranslations({ locale, namespace: "store.categoriesPage" }),
  ]);

  const visible = visibleCategoryIds(categories);
  const topCategories = categories.filter(
    (category) => !category.parent_category && visible.has(category.id)
  );

  return (
    <>
      <PageHero
        title={t("title")}
        description={t("description")}
        data-testid="categories-page-title"
      />
      <div className="sf-listing">
        {topCategories.length === 0 ? (
          <div className="w-full">
            <p>{t("empty")}</p>
            <LocalizedClientLink href="/store" className="sf-chip mt-4">
              {t("browseAll")}
            </LocalizedClientLink>
          </div>
        ) : (
          <div className="grid w-full gap-8 small:grid-cols-2">
            {topCategories.map((category) => {
              const children = (category.category_children ?? []).filter(
                (child) => visible.has(child.id)
              );

              return (
                <section key={category.id}>
                  <h2 className="text-2xl font-normal">
                    <LocalizedClientLink
                      href={`/categories/${category.handle}`}
                    >
                      {category.name}
                    </LocalizedClientLink>
                  </h2>
                  {category.description && (
                    <p className="mt-2 text-sm text-muted-foreground">
                      {category.description}
                    </p>
                  )}
                  {children.length > 0 && (
                    <ul className="mt-4 flex flex-wrap gap-2">
                      {children.map((child) => (
                        <li key={child.id}>
                          <LocalizedClientLink
                            href={`/categories/${child.handle}`}
                            className="sf-chip"
                          >
                            {child.name}
                          </LocalizedClientLink>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
