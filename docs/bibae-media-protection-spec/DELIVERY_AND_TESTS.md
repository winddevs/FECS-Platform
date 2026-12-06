# Delivery plan and acceptance tests

## PR sequence

| PR  | Deliverable                                                                                    | Acceptance / dependency                                                                                                                                                |
| --- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 00  | Repo audit + ADR, dependency/license manifest, model binary API spike, feature flag            | Actual repo paths, existing infra reuse, build baseline, no production writes; document license, compute and signer blockers                                           |
| 01  | Policy schema, domain types, storage interfaces, registry migrations, auth and idempotent jobs | Schema validation, tenant isolation, immutable originals, state machine tests; migrations tested on disposable DB                                                      |
| 02  | Canonical image pipeline, deterministic placement, renderer                                    | Golden masks and logos, EXIF/ICC, native canvas, explicit fit, alpha support, exact overlap, fallback and pixel integrity tests                                        |
| 03  | Real vision adapter and model provisioning                                                     | Pinned artifacts, reviewed license, failure cases; test flat lay, accessories, people, cropped product; no automatic logo when coverage unknown                        |
| 04  | TrustMark adapter, token registry, QA gates, fingerprint                                       | Real binary roundtrip, token uniqueness, required decode on encoded bytes, full final-byte fidelity/texture checks and benchmark harness per IMAGE_QUALITY_STANDARD.md |
| 05  | Durable worker, retry/fencing, object finalization, C2PA adapter                               | Crash/replay/concurrency tests, validated final bytes, signer flags, optional vs required behavior                                                                     |
| 06  | Agent OS capability API + FECS connector                                                       | API contract and installation-scoped auth integration; sandbox destination, no Medusa/Payload imports in core; explicit publish                                        |
| 07  | Media Studio UI                                                                                | Policy, batch, preview/mask, review, verification, audit and publish flows; e2e and accessibility tests                                                                |
| 08  | Pilot, benchmark, security/load checks and release                                             | All release gates below, documented measured results and rollback; feature stays disabled if not met                                                                   |

Each PR must include relevant unit/integration tests, migration notes, actual commands and results, changed contract docs, risks and rollback. Do not skip PR gates to mark complete. Parallel work allowed only when dependency contract frozen. PR-00 audit may adjust framework but not security/quality semantics without ADR. Prefer existing CI and infra; use disposable integration environment. Suggested greenfield commands (adapt after audit): `pytest`, `ruff check`, `mypy`, migration upgrade on disposable Postgres, OpenAPI validation and consumer contract tests, frontend lint/build/e2e. Real-provider smoke tests separate from fast tests; missing model must report skipped with reason and block production gate, not pass.

## Quality metrics and proposed gates

Measure on canonical, aligned sRGB pixel arrays. Use SSIM (RGB channel_axis, data_range=255), PSNR (data_range=255), CIEDE2000 on color-managed Lab (D65); record library versions and mask coverage. B1 vs B2 isolates invisible perturbations. Apply all normative comparisons and metrics in IMAGE_QUALITY_STANDARD.md, including B2→F and B1→F against uncompressed references; identically encoded B1 control is diagnostic only. Report both full frame and garment ROI. Small SSIM windows or empty masks => metrics unavailable with explicit reason, require visual review; never substitute zero or success. Report per-image and distribution, worst cases; no averages hiding failures.

| Gate                                                     | Initial proposed value                                                                | Action on fail                                                                 |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Visible overlap / out-of-bounds                          | 0 nonzero alpha pixels                                                                | reject placement                                                               |
| Pixel changes outside logo support in B0→B1              | 0                                                                                     | fail renderer                                                                  |
| Each B1→B2, B2→F, B1→F SSIM / PSNR (full and ROI)        | >= .99 / >= 40 dB                                                                     | bounded retry; hold if unmet                                                   |
| Garment ΔE00 per mandatory comparison                    | mean <= 1.0; p95 <= 2.0; report max                                                   | retry/hold; inspect fabric                                                     |
| Worst eligible texture patch SSIM / gradient ratio       | >= .98 / .90–1.10                                                                     | hold degraded image                                                            |
| Preserve-mode geometry / lossless encode pixel integrity | exact dimensions / exact decoded RGB equality                                         | block                                                                          |
| Required watermark decode on final exact output          | present AND token exact (100% per output)                                             | block                                                                          |
| Required provenance                                      | signature valid AND configured trust accepted                                         | block                                                                          |
| SHA-256 / dimensions / immutable source                  | exact / expected / unchanged                                                          | block                                                                          |
| Channel robustness suite                                 | >=95% correct token recovery per channel and transformation class designated required | do not enable failing profile/channel                                          |
| Unwatermarked controls                                   | zero registered false matches in initial test corpus                                  | investigate/block, report sample size; not claim zero true false-positive rate |

The numeric targets are proposed, not measured. Human review is required for pilot including skin, highlights, weave/texture, smooth gradients, banding, logo legibility. Do not lower gates automatically. If an encoding format cannot satisfy thresholds, choose another approved policy revision. No claim of copyright proof or 100% removal resistance.

## Test matrix (minimum)

| ID  | Scenario                                                                                                    | Expected                                                                                   |
| --- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| P01 | E-commerce preset                                                                                           | width .07, opacity .30, margin .04; schema passes                                          |
| P02 | Invalid ratio/unknown field, both protection layers off, invisible-only fallback without required invisible | 422 / reject                                                                               |
| P03 | Policy changed during running job                                                                           | original policy snapshot/digest used                                                       |
| V01 | Light/dark studio, subject center, known masks                                                              | valid safe candidate and expected contrast color                                           |
| V02 | Dress hem/shoes in lower-right                                                                              | choose different candidate; zero overlap                                                   |
| V03 | Subject covers all corners and edges                                                                        | fallback reason or review; no visible logo                                                 |
| V04 | Missing, malformed, uncertain mask; detached accessory                                                      | fail closed or invisible-only; no unverified logo                                          |
| V05 | Semitransparent edge and mask dilation                                                                      | any nonzero alpha intersection rejects                                                     |
| V06 | EXIF rotated, ICC wide gamut, odd dimensions, alpha image                                                   | orientation once, proper sRGB, explicit alpha behavior                                     |
| V07 | Same pinned inputs/config repeated                                                                          | deterministic placement and B1 pixel result                                                |
| W01 | Actual TrustMark Q/BCH_5 binary token with leading zeros                                                    | exact 61-bit roundtrip, not ASCII conversion                                               |
| W02 | Same job retry / forced random collision                                                                    | stable token / collision recovered without reuse                                           |
| W03 | Provider unavailable, decode fail, wrong token                                                              | no publish; reason and bounded retries                                                     |
| W04 | Real encode/read-back JPEG/PNG/WebP configured formats                                                      | exact token, QA meets threshold or held                                                    |
| W05 | Unwatermarked / unknown / cross-tenant / copied token                                                       | scoped evidence status, no ownership assertion                                             |
| Q01 | Deliberate out-of-mask modification, color shift, resize                                                    | QA rejects, original unchanged                                                             |
| Q02 | Source within cap, source above cap, explicit fit, odd orientation                                          | preserve exact dimensions; over-cap holds; fit only once                                   |
| Q03 | Blurred small garment patch; noisy or sharpened patch; smooth ROI                                           | local gate rejects degradation; N/A texture requires review                                |
| Q04 | Both final and encoded control blurred, or JPEG 4:2:0 / Q90                                                 | direct uncompressed-reference gate catches degradation; reject invalid encoder flags       |
| Q05 | Provider rebuilds image from low-resolution input; dimension drift                                          | hold; original/native canvas preserved                                                     |
| Q06 | PNG/WebP lossless; JPEG 4:4:4; wide-gamut conversion                                                        | exact lossless pixels; read back final bytes and verify profile and all applicable floors  |
| Q07 | CDN/CMS re-encode, thumbnail substitution, double compression                                               | reject hash mismatch or require separate validated rendition; no preview publication       |
| Q08 | Quality failure despite successful token decode; missing ROI; PSNR infinity                                 | no publish on failure; explicit N/A review and correct identical-pixel semantics           |
| Q09 | Real fashion textures and actual channel downloads                                                          | per-image fidelity and recovery gates per IMAGE_QUALITY_STANDARD.md; block failing channel |
| C01 | Sign then verify with dev cert; mutate output                                                               | signature validation appropriate, mutation invalidates; dev trust distinct                 |
| C02 | Required signer unavailable; optional signer fails                                                          | block required; optional warn + review                                                     |
| J01 | Repeated request same idempotency key/body                                                                  | same job; mismatch 409                                                                     |
| J02 | Worker killed after object write/before DB commit; stale lease                                              | no public orphan, fencing stops stale commit, cleanup safe                                 |
| J03 | Cancel race with finalize, duplicate event delivery                                                         | legal state only, dedupe, no late publish                                                  |
| J04 | Approval without valid rendition; unauthorized publish                                                      | reject, no state change                                                                    |
| J05 | Publish retry after ambiguous external result                                                               | reconcile; no duplicate or blind retry                                                     |
| S01 | Cross-tenant asset/job/policy/verify/preview ID                                                             | 404 or scoped equivalent; no leaks                                                         |
| S02 | Expired token, revoked installation, missing scope                                                          | 401/403; worker rechecks publication grant                                                 |
| S03 | Decompression bomb, SVG script, path traversal, arbitrary URL, malformed image                              | reject within resource bounds; no egress/exec                                              |
| S04 | Logs/metrics/events                                                                                         | no raw tokens, secrets, GPS, signed URLs or image data                                     |
| U01 | Select channel, submit batch, review mask and compare, approve and publish sandbox                          | accurate states and explicit confirm; no mock masquerading as real                         |
| U02 | Invisible-only fallback / unavailable provider                                                              | clear reason, disabled invalid actions                                                     |
| U03 | Keyboard navigation, localization, screen reader                                                            | existing design system + accessible status                                                 |

## Benchmark protocol

Minimum initial set: 120 rights-cleared BiBae images stratified across studio light/dark, outdoor, full-length models, close-ups, flat lays, detached accessories, silk/satin/denim/knit/lace, dark and light garments; use multiple categories per image. Split tuning/holdout by photoshoot, e.g. 80/40, to avoid leakage. Add at least 120 unrelated unwatermarked controls; grow before broad rollout. Manually annotate protected regions on holdout; measure actual logo overlap against these annotations, not only predicted mask. Record miss rate, fallback rate, placement acceptance. Evaluate Q/P, strengths and licensed vision alternatives; select and pin one config per policy before holdout. Keep corpus manifest with rights, immutable source hashes, split, scene/material tags and reviewed masks; do not commit private photos to source control.

Transforms independently and in realistic combinations: JPEG Q90/75/60; WebP Q80; resize to 1080 and 720 long edge; centered/asymmetric 5/10/20% crops; square crop; modest brightness and screenshot simulation; evaluate authorized real Facebook/Instagram/Shopee/web download separately. Initially require JPEG Q75/90, resize 1080/720 without crop, and actual channel roundtrip for enabled profiles; other cases report exploratory until policy defines requirement. Record successes/total for each class with confidence interval; no pooling to hide weak class. Exclude no cases after observing results without documenting reasons. Report visual acceptance, SSIM/PSNR/ΔE00 distributions, decode rates, false matches, p50/p95 worker latency, memory, compute cost and failure/fallback by scene. Hardware and concurrency explicit; performance SLO chosen from measured load, not assumed. Threshold not met => keep relevant channel disabled, tune on tuning split and re-evaluate fresh holdout. No real platform tests without authorization.

## Release and rollback checklist

- [ ] IMAGE_QUALITY_STANDARD.md: no silent downscale, exact final-byte QA, garment texture tests and visual approval at 100%; actual encoder flags and channel fidelity verified.
- [ ] CI and all applicable real-provider tests pass; skipped production tests resolved.
- [ ] License/model hashes pinned, SBOM and approval recorded.
- [ ] Security review, tenant isolation, resource-limit and retry/fencing tests pass.
- [ ] QA and holdout benchmark pass enabled policies/channels; brand owner approves visual sample.
- [ ] Destination sandbox idempotency/reconciliation tested; credentials scoped; no public source access.
- [ ] Required signer production trust chain tested, if enabled; optional status clear.
- [ ] Monitoring, backups, registry/key recovery, runbook and rollback exercised.
- [ ] Pilot feature flag enabled only for authorized tenant and channel; shadow first, approve before publish.

Rollback: disable submission and publish feature flags, drain/cancel queued work safely, retain originals, registry, final artifacts and audit; revert application code compatibly with migrations; restore previous approved rendition by explicit destination update if supported. Never assume remote rollback possible. No destructive cleanup or automatic takedowns.
