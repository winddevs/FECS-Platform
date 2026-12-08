# AGENTS.md — BiBae Media Protection

Read `IMPLEMENTATION_SPEC.md`, `DELIVERY_AND_TESTS.md`, `IMAGE_QUALITY_STANDARD.md`, `contracts/openapi.json`, `contracts/policy.schema.json` and `policies/ecommerce.json` before editing. These files define a proposed V1.1 contract; they are not evidence that the target repository already implements it.

## Mission

Implement Fashion Image Protection as a generic Media Protection capability, with BiBae fashion presets and a FECS connector. Agent OS owns the standard; FECS consumes it. Preserve original bytes and product appearance. Do not require an LLM for ordinary processing.

## Operating rules

1. Inspect repository instructions, architecture, existing auth, tenancy, storage, asset model, job infrastructure, connector conventions, migrations, UI design system and CI. Record actual paths and gaps in `docs/media-protection/repo-audit.md`. Reuse infrastructure; do not create duplicate services or auth frameworks.
2. Resolve collisions between the proposed contract and current platform standards in an ADR. Preserve semantics; update contract and tests together. Do not overwrite existing AGENTS.md; merge relevant guidance or keep this in the feature directory.
3. Start PR-00, then PR-01 and continue in order in `DELIVERY_AND_TESTS.md`. Keep diffs reviewable. Implement tests and run applicable checks for each PR. Report actual commands/results; never claim tests that were not run.
4. No production writes, public publishing, third-party credentials, mass downloads or paid services without explicit authorization. Use local fixtures, fake storage and sandbox identities. Never export private images to an external model without consent.
5. Pin dependencies and model artifacts, including checksums and license review. No Ultralytics dependency in the default production profile until approved. No mock provider in a production environment. If model/hardware/certificate is missing, fail closed for required capabilities; flag blockers, do not fabricate results.
6. Implement deterministic geometry and explicit state transitions; never let an LLM bypass quality gates. Do not silently publish without required protection. Store image originals immutable and private, derived artifacts separately.
7. For unresolved decisions use the defaults in the spec. If a security or data-integrity decision cannot be resolved from the repo, isolate the change, record blocker and continue on unrelated safe work.
8. At the end of each PR report: files changed, migrations, contract changes, tests, benchmark status, risks, rollback and next PR. Do not call V1 production-ready before all applicable release gates pass.

## Mandatory image quality

Implement IMAGE_QUALITY_STANDARD.md as release-blocking. Never silently downscale, re-encode from thumbnails, blur, smooth or reduce export quality. Verify exact final bytes against uncompressed reference with local garment texture metrics. Do not publish failed/unknown quality outputs or allow approval to override numeric gates.

## Initial task to execute

Perform repository audit and implement PR-00. Then implement PR-01 if the audit identifies a safe integration path. Do not stop after generating a plan: write code and tests. Continue sequentially in subsequent PRs or within the current working session when authorized.
