# BiBae — Contemporary Editorial Luxury

Version 1.0.0 · 70% COS-inspired / 30% TOTEME-inspired

## 1. Creative direction

COS-inspired: full-bleed images, disciplined grid, crisp white canvas, restrained sans-serif, clear navigation and commerce. TOTEME-inspired: architectural 60:40 split, warm stone surfaces, art-directed crops, tactile detail and editorial pacing. BiBae owns its photography, product story, Vietnamese voice and styling. Do not reproduce a reference brand's protected assets or identity.

| Page             | COS / TOTEME (directional) | Intent                              |
| ---------------- | -------------------------- | ----------------------------------- |
| Landing          | 70 / 30                    | Campaign first, shopping second     |
| Collection / PLP | 85 / 15                    | Product discovery and filters       |
| Product / PDP    | 80 / 20                    | Garment detail and purchase clarity |
| Lookbook         | 60 / 40                    | Style inspiration and shop the look |
| Brand stories    | 55 / 45                    | Material, craft and atmosphere      |
| Cart / checkout  | 95 / 5                     | Trust, speed, clarity               |

These are creative weights, not proportions of pixels. Do not add editorial sections to checkout just to satisfy a ratio.

## 2. Identity palette

| Primitive  | HEX       | Usage                                   |
| ---------- | --------- | --------------------------------------- |
| Pure White | `#FFFFFF` | Main canvas, header, inverse text       |
| Chalk      | `#F7F5F0` | Secondary editorial surface             |
| Warm Stone | `#F1EEE8` | Story/Lookbook surface                  |
| Taupe      | `#B4A698` | Decorative accent, image placeholder    |
| Soft Black | `#171717` | Primary text, main CTA, optional footer |

Supporting UI colors (proposed extensions, not new brand accents): secondary text `#555555`, subtle divider `#D9D5CF`, strong control border `#767676`, focus `#171717` on light surfaces / `#FFFFFF` on dark, error `#A12622`, success `#245C40`. Status colors are functional and must be paired with text or icons; do not use for decorative merchandising.

Use semantic roles: canvas, editorial surface, text, text-muted, border, action, on-action, focus, status. Soft black on white is preferred. Taupe on white is not acceptable for body copy or essential icons. Subtle divider is decorative only; use strong border for controls needing a visible boundary. Check WCAG AA (4.5:1 normal text, 3:1 large text and applicable non-text controls). On images, use validated local scrim or move copy below; never assume a white overlay is readable. Palette proportions need not be measured; keep warm surfaces selective.

## 3. Typography

Use the existing licensed brand sans-serif if it supports Vietnamese; fallback `Arial, Helvetica, sans-serif` is safe for demo. Do not silently download proprietary typefaces or alter the logo. Use 400 regular / 500 medium / 600 functional emphasis. Avoid ultra-thin body text. Verify diacritics, numerals, line clipping and long labels.

| Role             | Mobile | Desktop  | Line-height | Weight  |
| ---------------- | ------ | -------- | ----------- | ------- |
| Campaign display | 36 px  | 56–64 px | 1.12        | 400     |
| Page H1          | 32 px  | 48 px    | 1.18        | 400     |
| Section H2       | 24 px  | 32 px    | 1.25        | 400     |
| H3               | 20 px  | 24 px    | 1.3         | 400–500 |
| Body             | 16 px  | 16 px    | 1.55        | 400     |
| Product/meta     | 14 px  | 14 px    | 1.45        | 400     |
| Eyebrow          | 12 px  | 12 px    | 1.5         | 500     |
| CTA              | 14 px  | 14 px    | 1.4         | 500     |

Display tracking -0.025em max; body normal; short eyebrows +0.08em, short uppercase CTA +0.04em only if legible. Use sentence case in Vietnamese; avoid uppercase long strings. Text story measure 40–65 characters approximately. Use CSS clamp with responsive fallbacks; no viewport-only text size.

## 4. Layout and spacing

Mobile <768 px; tablet 768–1023 px; desktop >=1024 px. Prefer existing compatible project breakpoints. Design grid: 4/8/12 columns respectively; campaign gap 0–4px (default 2px), product grid 8px mobile / 12px desktop, contained horizontal padding 16/24/48px. Full-bleed blocks have 0 outer horizontal padding. Contained text maximum ~640px; wider text sections only when justified. Use spacing scale 4,8,12,16,24,32,48,64,80,96,128px; section default 40px mobile (derived spacing) / 80px desktop. Campaigns may touch deliberately. Editorial and product image corners 0; no card shadows. Keep content in flow; no global overflow-x hiding to conceal bugs.

- Hero: near full available viewport (desktop 90%, mobile 85%); account for header, use svh fallback, allow content growth. Never force height at expense of product crop or access to controls. Caption below image by default; overlay optional with contrast review.
- Split: two 50:50 images desktop, one main image or stacked mobile; no carousel required. Use 60:40/40:60 selectively for story. Use CSS grid minmax(0,1fr).
- Category: 2–3 large editorial tiles desktop; 1–2 mobile. Portrait 2:3 or 3:4. No card borders.
- Product: 4 columns desktop, 3 tablet if suitable, 2 mobile; 3:4 image, name and price below. At 320px test legibility and permit one column if needed.
- Lookbook: 2–3 columns for outfit index; detail uses 60:40 or 50:50 image-to-info desktop; stacked on mobile; no fixed panel height that clips content.

## 5. Photography and media

| Type            | Source target (not browser payload) | Render intent                         |
| --------------- | ----------------------------------- | ------------------------------------- |
| Wide campaign   | 3840×2400                           | Art-directed full-bleed               |
| Split editorial | 1800×2400                           | 3:4 portrait / crop-approved viewport |
| Mobile campaign | 1440×1920                           | 3:4 portrait                          |
| Category        | 1600×2400                           | 2:3 or 3:4                            |
| Product         | 1800×2400                           | 3:4 consistent                        |
| Lookbook        | 1800×2700                           | 2:3 or art-directed 3:4               |

Natural/controlled light; tactile material, real garment color and proportion; consistent editing; no artificial blur or filters that misrepresent products. Use only authorized BiBae assets in production. Avoid upscaling low-res images. Maintain master, generate responsive AVIF/WebP variants with appropriate fallback; never re-encode already compressed derivatives. Preserve sRGB and check texture at 1×/2× DPR. `picture` or equivalent art direction; `srcset`/`sizes`, reserved dimensions, focal point per crop. Use cover only after crop review; use contain/natural ratio when necessary. Hero LCP eager/high priority as appropriate; lazy-load below fold. Watermark only per existing policy: preserve master, single derivative encode, suggested width 5–8%, opacity 25–35%, offset 3–5%; validate on final crop and avoid covering garments. Not a guarantee against copying.

## 6. Components

| Component        | Visual and behavior contract                                                                                                                                                            |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header           | White, clear navigation, existing wordmark, search/account/bag; suggested 76px desktop/64px mobile, allow growth. Menu keyboard accessible, no inaccessible hover-only paths.           |
| Primary CTA      | Soft black fill, white text, square, min 44px touch target; disabled/loading states explicit.                                                                                           |
| Secondary CTA    | White/transparent on light, 1px strong border, same height; visible hover/focus.                                                                                                        |
| Text link        | Underline or clear affordance; interactive region >=44px where practical; no decorative arrows required.                                                                                |
| Product tile     | 3:4 image, product title, actual localized price, variant/stock info where required. No fake urgency.                                                                                   |
| Editorial tile   | Full-size photo, short caption and meaningful link. Whole card may link if no nested controls.                                                                                          |
| Filter / size    | Text-first, clear selected state beyond color, disabled unavailable sizes, accessible labels.                                                                                           |
| Drawer / modal   | Flat surface, overlay only for functional isolation; focus trap for modal, escape, focus restore, scroll lock, safe-area handling.                                                      |
| Lookbook hotspot | Optional, only when user opens Shop the Look, 44px target, contrast and visible focus; keyboard equivalent list. Coordinates relative to rendered image transform; hide if cropped out. |
| Footer           | Plain white or soft black, link hierarchy, real contact/legal info, no decoration.                                                                                                      |

Motion 160–240ms for transitions; avoid scroll hijacking, parallax, forced autoplay. Respect prefers-reduced-motion. Provide real loading, empty, unavailable, image-failure and error states; no skeleton animation if reduced motion. Focus visible with 2px outline and 3px offset (adjust as needed). Ensure target 44px recommendation; do not shrink icon hit area to icon size.

## 7. Page recipes

**Landing:** header → immersive campaign → split collection story → shop by category → shoppable lookbook → new arrivals → material/brand story → footer. CMS may reorder. Full-bleed photo, sparse caption and one main action per section. Avoid repeated hero, multiple promotional banners and marquee unless explicitly requested.

**Collection:** concise heading, optional one editorial intro, actual product count, sort/filter, responsive product grid, pagination/loading behavior from existing implementation. No unnecessary hero blocking shopping.

**PDP:** large garment gallery (desktop roughly 60% space); information panel with name, price, fit, sizes, stock, add-to-cart, shipping/returns. Mobile image then information and reachable CTA. Sticky CTA only if it does not obscure content. No invented styling data.

**Lookbook:** collection index → outfit gallery → outfit detail → Shop the Look (disclosure, list or drawer) → Complete the Look (separate external accessories). Show true availability and actual product links. Never imply external items can be bought from BiBae. Keep optional tracking consent-aware. Do not force hotspots as sole way to purchase.

**Brand story:** 60:40 split with warm stone and detail photograph, one short heading, concise story, optional CTA. **Cart/checkout:** preserve current flow, simple neutral canvas, explicit price totals, validation, trust and error feedback. No editorial distraction.

## 8. Reference and status

Creative basis: user-approved 70% COS / 30% TOTEME and existing BiBae demo. Reference URLs: https://www.cos.com/en-ww/women · https://toteme.com/ · https://bibaestudios.com/vi/vn . This is a proposed internal style standard, not a measurement of those sites. Typography sizes, supporting colors, spacing and interactions are added design decisions pending production review. Existing demo images and product associations are not authoritative CMS records.
