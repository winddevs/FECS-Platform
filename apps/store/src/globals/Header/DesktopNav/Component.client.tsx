"use client";

import LocalizedClientLink from "@modules/common/components/localized-client-link";
import type { Header } from "@payload-types";
import { ChevronDown, Menu, Search, User, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import type React from "react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import { CMSLink } from "@/components/Link";
import SearchModal from "@/modules/search/components/modal";
import { useHeaderTheme } from "@/providers/HeaderTheme";

const MENU_CLOSE_DELAY_MS = 200;

type NavItem = NonNullable<Header["navItems"]>[number];
type CmsLink = NonNullable<NonNullable<NavItem["linkFields"]>["link"]>;
type GroupFields = NonNullable<NavItem["groupFields"]>;

export type HeaderFallbackLink = {
  key: string;
  label: string;
  href: string;
};

type PrimaryEntry =
  | { kind: "cms"; key: string; link: CmsLink }
  | { kind: "fallback"; key: string; label: string; href: string }
  | { kind: "group"; key: string; label: string; links: CmsLink[] };

interface HeaderClientProps {
  data: Header;
  fallbackLinks: HeaderFallbackLink[];
  cartSlot: ReactNode;
  localeSlot: ReactNode;
}

const groupLinks = (groups: GroupFields["groups"]): CmsLink[] =>
  (groups ?? []).flatMap((group) =>
    (group.links ?? []).map((item) => item.link)
  );

const buildEntries = (
  data: Header,
  fallbackLinks: HeaderFallbackLink[]
): PrimaryEntry[] => {
  const entries: PrimaryEntry[] = [];

  for (const [index, item] of (data?.navItems ?? []).entries()) {
    const key = `nav-${item.id ?? index}`;
    if (item.type === "link" && item.linkFields?.link) {
      entries.push({ kind: "cms", key, link: item.linkFields.link });
    }
    if (item.type === "group" && item.groupFields) {
      entries.push({
        kind: "group",
        key,
        label: item.groupFields.label,
        links: groupLinks(item.groupFields.groups),
      });
    }
  }

  if (entries.length > 0) {
    return entries;
  }

  return fallbackLinks.map((link) => ({ kind: "fallback", ...link }));
};

export const HeaderClient: React.FC<HeaderClientProps> = ({
  data,
  fallbackLinks,
  cartSlot,
  localeSlot,
}) => {
  const t = useTranslations("layout.header");
  const tSearch = useTranslations("search");
  const tHeader = useTranslations("components.header");
  const { setHeaderTheme } = useHeaderTheme();
  const pathname = usePathname();

  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const burgerRef = useRef<HTMLButtonElement>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);

  const entries = useMemo(
    () => buildEntries(data, fallbackLinks),
    [data, fallbackLinks]
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setHeaderTheme(null);
    setOpenMenu(null);
    setDrawerOpen(false);
    setOpenSection(null);
  }, [pathname, setHeaderTheme]);

  const cancelClose = useCallback(() => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, []);

  const scheduleClose = useCallback(() => {
    cancelClose();
    closeTimer.current = setTimeout(
      () => setOpenMenu(null),
      MENU_CLOSE_DELAY_MS
    );
  }, [cancelClose]);

  useEffect(() => cancelClose, [cancelClose]);

  const openMenuNow = (key: string) => {
    cancelClose();
    setOpenMenu(key);
  };

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    burgerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!drawerOpen) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    drawerCloseRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeDrawer();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen, closeDrawer]);

  const renderEntry = (entry: PrimaryEntry) => {
    if (entry.kind === "fallback") {
      return (
        <LocalizedClientLink href={entry.href} className="sf-nav-link">
          {entry.label}
        </LocalizedClientLink>
      );
    }
    if (entry.kind === "cms") {
      return (
        <CMSLink {...entry.link} appearance="inline" className="sf-nav-link" />
      );
    }

    const isOpen = openMenu === entry.key;
    return (
      <>
        <button
          type="button"
          className="sf-nav-link"
          aria-expanded={isOpen}
          aria-controls={`nav-menu-${entry.key}`}
          onClick={() => (isOpen ? setOpenMenu(null) : openMenuNow(entry.key))}
        >
          {entry.label}
          <ChevronDown aria-hidden="true" />
        </button>
        <div
          id={`nav-menu-${entry.key}`}
          className={`sf-nav-dropdown${isOpen ? " is-open" : ""}`}
        >
          {entry.links.map((link, index) => (
            <CMSLink
              key={`${entry.key}-${index}`}
              {...link}
              appearance="inline"
              className="sf-nav-dropdown-link"
            />
          ))}
        </div>
      </>
    );
  };

  return (
    <>
      <div className="sf-header-inner">
        <div
          role="presentation"
          className="sf-header-left"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setOpenMenu(null);
            }
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) {
              setOpenMenu(null);
            }
          }}
        >
          <button
            ref={burgerRef}
            type="button"
            className="sf-icon-btn sf-burger"
            aria-label={t("openMenu")}
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen(true)}
          >
            <Menu aria-hidden="true" />
          </button>

          <nav className="sf-nav" aria-label={t("mainNav")}>
            {entries.map((entry) => (
              <div
                key={entry.key}
                className="sf-nav-item"
                onMouseEnter={
                  entry.kind === "group"
                    ? () => openMenuNow(entry.key)
                    : undefined
                }
                onMouseLeave={
                  entry.kind === "group" ? scheduleClose : undefined
                }
              >
                {renderEntry(entry)}
              </div>
            ))}
          </nav>
        </div>

        <LocalizedClientLink
          href="/"
          className="sf-logo"
          data-testid="nav-store-link"
        >
          BIBAE STUDIOS
        </LocalizedClientLink>

        <div className="sf-actions">
          <LocalizedClientLink
            href="/store"
            className="sf-action-link sf-shop-link"
          >
            {tHeader("shop")} ↗
          </LocalizedClientLink>
          <LocalizedClientLink href="/lookbooks" className="sf-action-link">
            {tHeader("lookbook")}
          </LocalizedClientLink>
          <button
            type="button"
            className="sf-icon-btn sf-search-trigger"
            aria-label={tSearch("title")}
            onClick={() => setSearchOpen(true)}
          >
            <Search aria-hidden="true" />
          </button>
          <div className="sf-actions-desktop flex items-center">
            {localeSlot}
          </div>
          <LocalizedClientLink
            href="/account"
            className="sf-icon-btn sf-account-link"
            aria-label={t("accountLabel")}
            data-testid="nav-account-link"
          >
            <User aria-hidden="true" />
          </LocalizedClientLink>
          {cartSlot}
        </div>
      </div>

      <SearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />

      {mounted &&
        createPortal(
          <>
            <div
              className={`sf-overlay${drawerOpen ? " is-open" : ""}`}
              onClick={closeDrawer}
              aria-hidden="true"
            />
            <div
              className={`sf-drawer${drawerOpen ? " is-open" : ""}`}
              role="dialog"
              aria-modal="true"
              aria-label={t("mobileNav")}
            >
              <div className="sf-drawer-head">
                <span className="sf-drawer-title">BIBAE STUDIOS</span>
                <button
                  ref={drawerCloseRef}
                  type="button"
                  className="sf-icon-btn"
                  aria-label={t("closeMenu")}
                  onClick={closeDrawer}
                >
                  <X aria-hidden="true" />
                </button>
              </div>
              <nav className="sf-drawer-nav" aria-label={t("mobileNav")}>
                {entries.map((entry) => {
                  if (entry.kind === "fallback") {
                    return (
                      <LocalizedClientLink
                        key={entry.key}
                        href={entry.href}
                        onClick={closeDrawer}
                      >
                        {entry.label}
                      </LocalizedClientLink>
                    );
                  }
                  if (entry.kind === "cms") {
                    return (
                      <CMSLink
                        key={entry.key}
                        {...entry.link}
                        appearance="inline"
                      />
                    );
                  }

                  const expanded = openSection === entry.key;
                  return (
                    <div key={entry.key}>
                      <button
                        type="button"
                        className="sf-drawer-accordion w-full"
                        aria-expanded={expanded}
                        aria-label={t("openSection", { label: entry.label })}
                        onClick={() =>
                          setOpenSection(expanded ? null : entry.key)
                        }
                      >
                        <span>{entry.label}</span>
                        <ChevronDown aria-hidden="true" />
                      </button>
                      <div className="sf-drawer-sub">
                        {entry.links.map((link, index) => (
                          <CMSLink
                            key={`${entry.key}-${index}`}
                            {...link}
                            appearance="inline"
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </nav>
              <div className="sf-drawer-foot">
                <button
                  type="button"
                  className="sf-link"
                  onClick={() => {
                    setDrawerOpen(false);
                    setSearchOpen(true);
                  }}
                >
                  {tSearch("title")}
                </button>
                <LocalizedClientLink
                  href="/account"
                  className="sf-link"
                  onClick={closeDrawer}
                >
                  {t("accountLabel")}
                </LocalizedClientLink>
                {localeSlot}
              </div>
            </div>
          </>,
          document.body
        )}
    </>
  );
};
