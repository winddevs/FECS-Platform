---
name: bibae-design-system
description: Design, implement, and review BiBae Studios customer-facing fashion storefront UI using Contemporary Editorial Luxury (70% COS-inspired, 30% TOTEME-inspired). Use for landing pages, campaign blocks, collections, product detail, shoppable lookbooks, brand stories, cart, checkout, responsive media, typography, color, component styling, and visual QA. Do not apply automatically to admin dashboards or unrelated brands.
---

# BiBae Studios — Design System

**Version 1.0.0 · 2026-12-08 · Contemporary Editorial Luxury**

## Objective

Build an image-first fashion flagship: modern, restrained, refined and easy to shop. COS-inspired clarity and scale (70%) form the base; TOTEME-inspired architectural compositions and warm editorial atmosphere (30%) add character. The ratio is creative direction, not a mathematical UI allocation. Preserve BiBae identity; never copy competitor assets, logos, copy or exact layouts.

## Required reading

- [Design style guide](references/design-style.md): visual rules, palette, typography, layouts, components, media and page recipes.
- [Implementation and QA](references/implementation-qa.md): repository workflow, integration boundaries and acceptance checks.
- [Design tokens JSON](tokens/design-tokens.json): portable primitive and semantic tokens.
- [CSS variables](tokens/bibae-tokens.css): reference adapter; map to existing framework rather than importing blindly.

## Non-negotiable rules

1. Use white `#FFFFFF` as the primary canvas and soft black `#171717` for primary text. Chalk `#F7F5F0`, warm stone `#F1EEE8`, taupe `#B4A698` are accents for editorial surfaces, not blanket page backgrounds. Taupe is decorative, not ordinary text on white.
2. Make campaign imagery full-bleed; use 50:50 split for core campaigns and selective 60:40 asymmetry for editorial storytelling. Preserve garment detail and use distinct desktop/mobile art direction when required.
3. Use simple sans-serif typography with Vietnamese support; regular-weight headlines, minimal copy, no all-caps Vietnamese paragraphs. Maintain accessible contrast, focus and target sizes.
4. No decorative card shadows, rounded campaign photos, gradients, glassmorphism, noisy badges, autoplay carousels or unnecessary animations. Functional overlays and controls may use exceptions justified by accessibility or existing platform requirements.
5. Keep commerce obvious: real prices, availability, sizes, accessible filters, cart and checkout. Never sacrifice function to look luxurious. Never invent products, prices, stock or look-to-product associations.
6. Lookbook starts as editorial photography. Reveal optional hotspots/product panel only through Shop the Look; always provide an equivalent keyboard-accessible product list. External accessories are separate, explicitly labelled and never presented as BiBae inventory.
7. Use existing CMS and commerce contracts. Reuse components and tokens; do not create a competing design system or silently change backend schema, checkout, SEO routes or unrelated pages.

## Execution workflow

1. Identify page, user intent, scope, and existing visual/component conventions. Read the references and inspect actual repo before coding. If missing, provide a design-only proposal and state assumptions.
2. Audit tokens, CMS blocks, product contracts, media variants, i18n, routing and existing accessibility. Map proposed tokens to current naming. Record conflicts rather than overwriting blindly.
3. Choose the page recipe and compose image hierarchy before decorative elements. Define mobile behavior, image crops, empty/error/loading states, and commerce interactions.
4. Implement the smallest coherent diff. Keep data dynamic and translations in the existing locale system. Do not use demo data in production. Add/migrate schema only if scoped and approved; maintain backward compatibility.
5. Run relevant lint/typecheck/build/tests and browser QA. Compare at 320/390/768/1024/1440/1920 CSS px; test keyboard, mobile, images, long Vietnamese copy and checkout paths in scope. See reference checklist.
6. Report changed files, token mapping, visual decisions, tests with actual results, screenshots if available, unresolved risks and rollout/rollback. Never claim checks not run.

## Priority when requirements conflict

Explicit task scope and existing brand assets > accessibility and commerce correctness (must remain intact) > semantic tokens and responsive rules > editorial composition preferences. If a desired visual treatment harms legibility, garment accuracy or buying flow, change the treatment and explain why. Do not treat reference numbers as permission to alter unrequested pages.
