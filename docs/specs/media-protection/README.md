# BiBae Media Protection — Coding Agent Pack V1.1

Gói đặc tả để giao trực tiếp cho coding agent. Giải nén vào một thư mục tài liệu feature trong repo (không ghi đè AGENTS.md hiện có). Đọc AGENTS.md trước, sau đó các file còn lại. Tài liệu tiếng Anh để coding agent sử dụng nhất quán identifiers và hợp đồng kỹ thuật.

- `AGENTS.md`: nhiệm vụ, guardrails, thứ tự thực hiện.
- `IMPLEMENTATION_SPEC.md`: kiến trúc, thuật toán, API semantics, data model, UI, security.
- `IMAGE_QUALITY_STANDARD.md`: normative image fidelity, anti-blur, encoder, resolution and final-byte QA requirements.
- `DELIVERY_AND_TESTS.md`: PR roadmap, test matrix, benchmark, release/rollback.
- `contracts/openapi.json`: proposed OpenAPI 3.1 REST contract.
- `contracts/policy.schema.json`: JSON Schema 2020-12 for policy configuration.
- `policies/ecommerce.json`: sample policy, placeholder logo ID must be replaced with authorized real asset.

## Prompt giao agent

Read all files in this feature specification pack. Inspect the actual repository and existing Agent OS/FECS conventions first. Implement PR-00, then proceed to PR-01 and the subsequent PRs in DELIVERY_AND_TESTS.md in dependency order. Reuse existing infrastructure. Deliver working code and tests, not merely a plan. Record actual test results, decisions, blockers and migrations per PR. Do not access production, publish assets, or invent provider results. Preserve the platform-owned generic capability contract. Do not mark the feature production-ready until the release checklist is met.

## Changes in V1.1

Quality-first defaults: preserve resolution within the 4096 cap (hold above it), JPEG Q95–100 4:4:4, lossless PNG/WebP, final decoded image vs uncompressed reference, texture patch gates and mandatory channel tests. The proposed contract adds required fields; audit/migrate old drafts explicitly, do not mutate frozen policies.

## Status

Proposed spec; not a code implementation. No target repo, actual model runtime, brand asset, production credentials or image corpus was supplied. OpenAPI/policy are candidate contracts for repo audit, not existing endpoints. Numeric QA defaults require validation with BiBae images. No production actions performed.
