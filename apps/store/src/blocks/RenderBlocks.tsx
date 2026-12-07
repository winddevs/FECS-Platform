import type { Page } from "@payload-types";
import type { TypedLocale } from "payload";
import React, { Fragment } from "react";

import { ArchiveBlock } from "@/blocks/ArchiveBlock/Component";
import { Banner } from "@/blocks/Banner/Component";
import { BiBaeLandingBlock } from "@/blocks/BiBaeLanding/Component";
import { BlogContent } from "@/blocks/BlogContent/Component";
import { Callout } from "@/blocks/Callout/Component";
import { CallToActionBlock } from "@/blocks/CallToAction/Component";
import { CardGrid } from "@/blocks/CardGrid/Component";
import { ContentBlock } from "@/blocks/Content/Component";
import { ContentGrid } from "@/blocks/ContentGrid/Component";
import { FormBlock } from "@/blocks/Form/Component";
import { HoverCards } from "@/blocks/HoverCards/Component";
import { HoverHighlights } from "@/blocks/HoverHighlights/Component";
import { LinkGrid } from "@/blocks/LinkGrid/Component";
import { LogoGrid } from "@/blocks/LogoGrid/Component";
import { MediaBlock } from "@/blocks/MediaBlock/Component";
import { MediaContent } from "@/blocks/MediaContent/Component";
import { RelatedPosts } from "@/blocks/RelatedPosts/Component";
import { RunwayLookbookBlock } from "@/blocks/RunwayLookbook/Component";

const blockComponents = {
  archive: ArchiveBlock,
  content: ContentBlock,
  cta: CallToActionBlock,
  formBlock: FormBlock,
  mediaBlock: MediaBlock,
  mediaContent: MediaContent,
  relatedPosts: RelatedPosts,
  mediaContentAccordion: () => null,
  blogContent: BlogContent,
  callout: Callout,
  banner: Banner,
  contentGrid: ContentGrid,
  cardGrid: CardGrid,
  linkGrid: LinkGrid,
  hoverCards: HoverCards,
  hoverHighlights: HoverHighlights,
  logoGrid: LogoGrid,
};

export const RenderBlocks: React.FC<{
  blocks: Page["layout"][0][];
  locale: TypedLocale;
  countryCode: string;
}> = (props) => {
  const { blocks, locale, countryCode } = props;

  const hasBlocks = blocks && Array.isArray(blocks) && blocks.length > 0;

  if (hasBlocks) {
    return (
      <Fragment>
        {blocks.map((block, index) => {
          const { blockType } = block;

          if (blockType === "biBaeLanding") {
            return (
              <BiBaeLandingBlock
                key={index}
                {...(block as unknown as React.ComponentProps<
                  typeof BiBaeLandingBlock
                >)}
                locale={locale}
                countryCode={countryCode}
              />
            );
          }

          if (blockType === "runwayLookbook") {
            return (
              <div className="my-16" key={index}>
                <RunwayLookbookBlock
                  {...block}
                  locale={locale}
                  countryCode={countryCode}
                />
              </div>
            );
          }

          if (blockType && blockType in blockComponents) {
            const Block = blockComponents[blockType];

            if (Block) {
              const BlockComponent = Block as React.FC<Record<string, unknown>>;
              const blockProps = {
                ...(block as unknown as Record<string, unknown>),
                disableInnerContainer: true,
                locale,
                countryCode,
              };
              return (
                <div className="my-16" key={index}>
                  <BlockComponent {...blockProps} />
                </div>
              );
            }
          }
          return null;
        })}
      </Fragment>
    );
  }

  return null;
};
