# BiBae Runway — Grounded Studio UI patch

**Scope:** visual and motion replacement for the existing FECS Lookbook Studio v2.1. This is not a new app, schema migration, backend implementation, or production release. `design-reference.png` is the approved generated concept, not an implementation screenshot. Do not use the mockup as an actual page background or product asset.

## Files

- `components/RunwayExperience.tsx`: React 19 client component, editorial layout, runway interaction, product cards, optional preview mode.
- `components/runway.module.css`: scoped warm cyclorama background, contact/cast shadows, responsive layout, typography.
- `motion/depth.ts`: pure perspective and layer selection; no third-party motion dependency.
- `contracts.ts`: frontend-only proposed DTO based on Master Spec v2.1 §10.2, with optional public-safe `groundAnchor` geometry.
- `tests/depth.test.cjs`, `tests/layout_smoke.py`: geometry tests.

## Install / integrate in FECS

1. Inspect actual `apps/store/src/modules/runway/` (or current equivalent), existing Lookbook DTO, motion controller, page/block and product UI. Do not replace backend or duplicate types. Commit the current working version first. Use this patch as source, merge it into the repo conventions. Preserve existing CMS preview, consent, placement, analytics, cart, checkout, external redirect, concept interest, authentication and localization. Keep existing design-system modal/bottom sheet and add-all flow if available; this reference uses a rail below the stage on mobile and per-item actions, not a new modal or batch cart.
2. Merge the CSS and `motion/depth.ts`; replace/adapt the old stage and model positioning, removing old shadows, old transform and full-card vertical layout. Do not run both controllers. Import the CSS module from the component or adjust path. This patch assumes a real local `RunwayDTO` supplied by the server; never pass full Payload docs or unprotected assets.
3. Merge `groundAnchor` into the existing public image projection for **runway model cutouts only**. Generate or manually verify it against the exact delivered protected asset revision. If image is already tightly cropped to its visible silhouette, fallback is `{top:0,footX:.5,footY:1,subjectWidth:.8}`. For padded or off-centre images this fallback is not accurate; require reviewed geometry before publishing. Do not expose private original URL, protection manifest or object key. Recalculate coordinates when derivative crop changes; resizing without crop retains normalized geometry. Never add watermark by CSS, crop away watermark, overwrite originals, or send source imagery to external services. If the asset is a solid studio rectangle instead of an approved alpha cutout, reject it for this stage (retain existing editorial fallback).
4. Map the existing commerce/actions. **Only internal items** may display price/select variants/add to cart. Use real server-side validation and cart revalidation, preserve existing unknown-outcome reconciliation. External product links must use the existing local tracking redirect and context validation; never pass arbitrary merchant URLs to the component. Connect `observeItem` to the existing consent-aware viewability/deduplication observer. Also preserve existing look-view, look-navigation, conversion and placement instrumentation; this patch does not invent those events. Reuse existing analytics and cart adapter, not mocks.
5. Use `mode="full"` on the lookbook page or existing full embedded section; `mode="preview"` on homepage for lighter preview without product rail. Existing homepage title/header and route layout remain unchanged. Use CMS placement configuration, not a hardcoded campaign. Preserve direct collection shopping. On homepage scroll vertically normally; drag/swipe horizontally or use buttons to change look. Horizontal wheel works only when stage itself has focus.
6. Use existing approved image delivery helper / Next Image wrapper as appropriate; the reference uses native `img` with DTO `srcSet`. Verify CDN width presets, alpha preservation, quality and responsive image candidates; no new image processing service. Preserve product image aspect ratios. Use the actual loaded BiBae editorial serif by setting `--bibae-editorial-font` in the scoped theme; Georgia fallback included. Remove synthetic test copy from CMS content, not by hardcoding replacement text.
7. Run repository typecheck/lint, storefront build, desktop/mobile Playwright, visual diff against `design-reference.png`, real image review, cart/redirect/analytics checks. Do not deploy production without operator approval.

### Integration contract (illustrative, not actual FECS function names)

Inside the existing client boundary, receive server-prepared `data` and wire actual existing client adapters/hooks:

```tsx
<RunwayExperience
  data={data}
  mode="full"
  actions={{
    addItem: existingAddAdapter,
    interest: existingInterestAdapter,
    observeItem: existingConsentAwareObserver,
  }}
/>
```

`addItem` must resolve only on verified successful mutation and throw on failure/unknown outcome. `interest` resolves only when the real action succeeds. `observeItem` is a browser callback, not a Server Component prop; keep it in client adapter. It returns cleanup and observes actual visible cards only. The existing adapter must carry published revision and placement context to server. No adapter = PDP link / no interest button. This is deliberate; do not simulate cart success. Errors lock the affected UI until real reconciliation or page reload; integrate existing FECS error recovery instead of blind retry. Do not remove existing add-all or mobile bottom sheet if already implemented.

## Ground anchor and perspective

```
scale = 0.72 ** depth
height = foregroundHeight * scale
footY = horizonY + (foregroundFootY - horizonY) * scale
x = vanishingX + (foregroundX - vanishingX) * scale
```

For an image of W×H pixels, `top` is the top of the visible subject / H, `footY` is the lowest actual shoe contact / H, `footX` is the midpoint of supporting shoes / W, `subjectWidth` is the visible subject width / W. All are normalized, not screen coordinates. Example: 400×1000 PNG, head at y=50, shoe at y=920, center support x=200, visible width 160 gives `{top:.05,footY:.92,footX:.5,subjectWidth:.4}`. Image translate and shadow origin use the same anchor; opacity wraps at zero; blur is CSS only, max 5 screen pixels, zero at depth 0. Contact shadow is compact; cast shadow extends right at a consistent angle. Check actual studio lighting direction; adjust cast orientation to match assets. The floor is CSS, not a baked image. If art direction demands photographic floor texture, use a licensed separate scene plate without people and keep the same floor horizon/lighting. No generative alteration of garment pixels.

## Acceptance criteria

- At rest, foreground image remains sharp and full-body (head, hem, shoes), supported by a tight shoe shadow. Transparent padding must not create gaps. Review actual photos at desktop 1440, tablet 1024, mobile 390 and 320 widths; no overflow, clipping of foreground, or overlap with editorial/controls. Wide poses may need per-asset safe framing or approved recrop.
- Warm studio wall/floor looks continuous; rear models share one vanishing point and coherent cast shadows, not opaque floating rectangles. No blur on active model at rest. Inspect transitions both directions, 1/2/3/4/5/6/24 looks, reduced-motion, pointer cancel and scrolling. Stable look counter and rail key. No auto animation when idle.
- Product cards match the currently displayed look, including when changing rapidly. Size/color never silently defaults. Internal price from Medusa, external no price or cart CTA, tracked external navigation works. Actual product association must be verified by editor; screenshot mockup data is not authoritative.
- No regressions to watermark, embargo, publish guard, CMS, cart, consent, attribution or production release controls. Use approved protected derivatives only. No static reference mockup as background.

## Tests included / actual verification

From this directory:

```bash
tsc motion/depth.ts --target ES2020 --module commonjs --outDir .test-build --strict
node tests/depth.test.cjs
python tests/layout_smoke.py # Playwright + Chromium, change executable path if necessary
```

Performed in preparation environment: pure TS strict compile + unit assertions passed; TSX transpile syntax check passed; Chromium synthetic cutout CSS test passed at 1440×900, 1024×768, 390×844, 320×568 (shoe anchor gap <1px, contact center gap <2px, no horizontal overflow). The synthetic CSS fixture is not a running React page and does not validate actual motion, photo quality or live integration. React/Next and FECS repo not available here; full typecheck, hydration, browser interactions, real product data and image QA remain required in FECS. Reference code intentionally does not reproduce unknown repo functions or replace backend. No production changes made.
