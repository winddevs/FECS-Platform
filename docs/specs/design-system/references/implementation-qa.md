# Implementation & visual QA

## Integration boundaries

- Audit actual repo first: framework, token/theme entry points, CMS schema and component registry, image loader/CDN, commerce client, locales, route semantics, existing tests.
- Map proposed tokens to existing semantics. Do not rename global tokens, add dependencies, alter unrelated theme or change route/contracts just for aesthetics. Prefer scoped editorial components when global changes would regress other surfaces.
- Payload CMS: reuse equivalent blocks. Candidate names: ImmersiveHero, SplitEditorial, FullBleedCampaign, EditorialCategoryGrid, AsymmetricEditorial, ShoppableLookbook, EditorialProductRail, MaterialStory, CampaignFilm, BrandStatement. Names are logical, not confirmed schema. Support localized copy/alt, desktop/mobile assets, focal points, ratios, CTA links, caption position, preview. Validate links and required media; legacy content has safe fallback. Any migration must be reversible and separately reviewed.
- Medusa: read actual product IDs, localized prices, variants, availability, region, cart state via existing services. Never hardcode demo mappings or stock. Preserve taxes, discounts, currency, inventory, checkout, SEO and permissions. External accessories must not enter internal cart.
- Lookbook data: verified outfit media, stable outfit ID, relation to verified product/variant, optional normalized hotspot and mobile-specific coordinates, separate external accessory label/link. Only show hotspots within visible crop, keyboard list always available. Analytics optional, use existing consent and event conventions; no personal details in event payload.
- No new backend contracts or production writes unless task explicitly authorizes them. Use staging or test fixtures. Avoid changing content without review.

## Verification checklist

| ID  | Check                                                                                    | Evidence                                                           |
| --- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| V01 | Full-bleed campaign width, no unintended margins/overflow                                | Browser screenshots at target widths                               |
| V02 | Image crop preserves face, garment, important detail; desktop/mobile art direction       | Visual QA at 1×/2× DPR                                             |
| V03 | Palette and hierarchy consistent; typography Vietnamese diacritics                       | Screenshot + computed styles                                       |
| V04 | Contrast 4.5:1 normal, 3:1 large/applicable non-text; focus visible                      | Automated audit + manual overlays                                  |
| V05 | Keyboard, escape, focus return, mobile targets, reduced motion                           | Interaction tests/manual                                           |
| V06 | Actual product/price/stock and locale; cart unchanged                                    | Integration tests with fixtures/staging                            |
| V07 | Lookbook opens/closes, product list accessible, external items separate                  | Browser tests                                                      |
| V08 | Responsive 320/390/768/1024/1440/1920, landscape, 200% zoom                              | Screenshots + no content clipping                                  |
| V09 | Responsive image selection, LCP image not lazy, dimensions reserved, errors handled      | Network/devtools trace                                             |
| V10 | No regressions in CMS preview, legacy blocks, navigation, SEO                            | Existing tests + staging                                           |
| V11 | Performance budget: target LCP ≤2.5s, CLS ≤0.1, INP ≤200ms at p75 field where measurable | Lab baseline and field telemetry separately; no fake field numbers |
| V12 | lint, typecheck, build and relevant tests                                                | Commands/results, note skipped checks                              |

Check image color/texture against source, not just file size. Test long product names and Vietnamese localization. If asset cannot load, provide a neutral placeholder with useful alt text and do not hide purchase information. No source asset or product metadata should be fabricated to pass a screenshot test.

## Agent handoff format

- Scope and reference direction.
- Existing components/tokens reused; proposed mappings and conflicts.
- Files changed and why; CMS/data compatibility.
- Desktop/mobile screenshots and key states if available.
- Test commands, actual results and untested items.
- Rollout and rollback: use existing feature flag or preview if available; revert scoped changes; preserve master media and legacy content.

This skill is a visual system and a workflow, not a mandate to refactor all storefront pages. If the repository or live assets are unavailable, report that and produce a standalone concept only.
