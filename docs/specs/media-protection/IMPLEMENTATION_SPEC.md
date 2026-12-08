# BiBae Fashion Image Protection Engine

**Implementation specification V1.1 — 2026-12-05**  
Audience: coding agents, platform engineers, media operators.  
Status: proposed, not implemented or benchmarked. Normative terms MUST / MUST NOT / SHOULD denote requirements. Contract files are companion artifacts. Defaults are proposals; repository conventions take precedence only via documented ADR.

## 1. Goal and scope

Protect fashion assets without obscuring garments or altering their perceived color and texture. Deliver visible adaptive watermark, invisible identity token, immutable registry, verification, quality gates and operator workflow. Each distributed rendition is attributable to an original and a frozen policy revision.

V1: still images JPEG/PNG/WebP input; output JPEG/PNG/WebP only when the selected providers and policy support that format. Single-frame images only; reject SVG input images, animated files, video and unsupported profiles. Trusted brand logo can be sanitized SVG or PNG. No automatic scraping, copyright takedown, generative retouching, DRM, partner surveillance, or guarantee against crop/removal. Copyright monitoring and video are later phases. Fingerprint and C2PA supplement, not prove copyright ownership.

### Required invariants

- `IMAGE_QUALITY_STANDARD.md` is normative: preserve native dimensions by default within configured limits, prohibit silent downscale/recompression and block degraded outputs. High visual fidelity is a hard release gate, not optional.
- Original is byte-immutable, access-controlled, hash-verified; no original URL in public client responses. A new original is a new version, never overwrite.
- No visible logo alpha intersects the protected mask. If uncertainty or no valid location: review or invisible-only according to explicit policy, never silently overlay the garment.
- Invisible watermark may change pixels. Quality must be measured, not marketed as lossless.
- A published rendition is the exact quality-checked and (if required) signed byte sequence. Resizing or recompressing downstream creates a new rendition and needs independent verification; disable dynamic CDN transforms for signed renditions.
- Tenant and installation isolation; no cross-tenant lookups or watermark-token enumeration.
- No business-system-specific fields in the core contract. SKU/collection linkage belongs in namespaced external references resolved by a connector, not in provider APIs.

## 2. Architecture and ownership

```mermaid
flowchart TD
  UI[Media Studio / FECS] --> OS[Agent OS capability gateway]
  OS --> API[Media Protection API]
  API --> DB[(Registry + durable job records)]
  API --> Q[Durable queue / outbox]
  Q --> W[Image worker]
  W --> V[Vision provider]
  W --> P[Deterministic placement + compositor]
  W --> M[Invisible provider]
  W --> QA[Quality gate]
  QA --> S[C2PA signer adapter]
  S --> F[Final decode / signature / hash verification]
  F --> B[(Private rendition store)]
  B --> R[Explicit approval + distribution adapter]
  W --> O[(Immutable original store)]
```

Agent OS: capability discovery, installation identity, grants, orchestration, policy and job visibility. Media service: technical validation, storage interfaces, execution and registry. FECS Outbound Connector: maps product and CMS media references to asset IDs, consumes approved rendition IDs, updates its own domain only after authorized publish. Core never imports Medusa or Payload. Use existing FECS connector runtime/sidecar if present; sidecar is an option, not a requirement. No n8n dependency.

Default if greenfield: FastAPI/Pydantic + Python image worker (Pillow/OpenCV/NumPy), PostgreSQL, S3-compatible private storage, existing durable queue or PostgreSQL lease/outbox if none. Prefer one deployable API and one worker with optional GPU profile, not microservice sprawl. Use Sharp/libvips only if existing media runtime makes it preferable; maintain one canonical color pipeline. UI follows existing stack. No framework migration. Proposed module layout (adapt to repo): `domain/{policy,asset,job,placement}`, `providers/{vision,watermark,signer,fingerprint}`, `application/{process,verify,publish}`, `infra/{db,storage,queue}`, `api`, `workers`, `tests`.

## 3. Providers and license gates

| Capability            | Default candidate                                                          | Requirements                                                                                                                                                                                                                                     |
| --------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Vision                | SAM 2 + licensed person/object detector, or existing segmentation provider | SAM 2 is prompt-driven, not a garment detector. Prompt boxes/points from detector or reviewed masks; union all subjects. Missing detector or low confidence => no automatic visible logo. Evaluate detached accessories, flat lays and closeups. |
| ImageSorcery MCP      | Optional dev/agent adapter                                                 | Tooling for detect/overlay etc.; not the placement engine. Repository MIT, default Ultralytics dependencies require review. Disable from default prod build until cleared.                                                                       |
| Invisible             | Adobe TrustMark Q baseline; P benchmark candidate                          | Pin library, model weights, strength and schema. MIT per upstream code/model docs. Variant-specific decoding.                                                                                                                                    |
| Invisible alternative | blind_watermark                                                            | Isolated optional benchmark adapter; confirm license and API of pinned release. Not automatic substitution without policy version.                                                                                                               |
| Fingerprint           | SHA-256 and PDQ                                                            | Exact hash over bytes; PDQ on canonical pixels, 256-bit signature, Hamming comparison. Threshold calibrated; no cross-tenant search.                                                                                                             |
| Provenance            | c2pa-rs or c2patool                                                        | Sign final format only with supported credentials. Validate cryptographic signature and trust separately. Dev self-signed certificates not trusted production identity.                                                                          |

Provider interface semantics (language-independent):

```
Vision.segment(canonical_pixels, hints) -> {mask, confidence, coverage_flags, model_revision}
Renderer.render(pixels, approved_logo, placement) -> pixels
Invisible.embed(pixels, token_bits, config) -> pixels
Invisible.decode(pixels, config) -> {present, token_bits?, schema?, provider_revision}
Fingerprint.compute(bytes, canonical_pixels) -> {sha256, pdq?, pdq_quality?}
Signer.sign(encoded_bytes, assertions, credential_ref) -> signed_bytes
Signer.validate(bytes) -> {signature_valid, trust_status, manifest_id?}
Storage.get(ref), put_if_absent(ref, bytes), head(ref)
```

Provider outputs are validated; mask must match canonical dimensions. Persist library/model version and checksum, config and result metrics. Sandbox fixtures cannot claim actual model inference. Do not download model weights at request time; provision and verify them in build/init. CI must reject missing license approvals for enabled production providers.

## 4. Policy and profiles

See `contracts/policy.schema.json` and `policies/ecommerce.json`. Values are BiBae defaults, not an industry standard. Tenant admins create immutable revisions; an active pointer can move, jobs pin revision + digest. Changing logo creates a new immutable asset version and policy revision. Validate schema at API boundary and worker execution. Hash canonical serialized policy (RFC 8785 or an existing documented canonicalization). All ratios normalized 0..1.

| Profile       | Width | Opacity | Margin | Fallback                         |
| ------------- | ----: | ------: | -----: | -------------------------------- |
| editorial     |  .055 |     .25 |    .05 | invisible_only                   |
| ecommerce     |   .07 |     .30 |    .04 | invisible_only                   |
| social        |   .09 |     .35 |    .04 | invisible_only                   |
| fabric_detail |   .05 |     .25 |    .04 | invisible_only, visible disabled |

Use white #FFFFFF or ash #555555; adapt local background, not whole image. Preserve aspect ratio of logo; no distortion. Margin ratio applied separately to width and height. Logo rendered at output resolution. No arbitrary text/font injection. Default invisible required; provenance optional until signing infra ready; review required by default; never enable both protection layers off for a protected channel. If no protection is allowed, use a separate explicit unprotected workflow (out of scope). If fallback is invisible-only, invisible MUST be required. No hidden per-job overrides; create a policy revision.

## 5. Processing algorithm (normative sequence)

1. Authenticate; resolve tenant, installation grants, original ID, policy version, channel; freeze request. Verify source and logo permissions and immutable hashes. Decode with strict resource bounds; validate file signature, dimensions and format, EXIF orientation exactly once, apply embedded ICC to sRGB using color management, retain source bytes. Reject unknown/unconvertible profile; document assumed sRGB for untagged input. Strip GPS and private EXIF in derivative. For alpha images flatten only with explicit configured background, otherwise reject; no arbitrary transparency changes.
2. Apply output.resize_mode: preserve oriented source dimensions by default, hold on exceeding cap; only explicit fit policy allows one antialiased downscale preserving aspect ratio. No crop or upscaling. See IMAGE_QUALITY_STANDARD.md. Transform/segment in final coordinate space; this is base reference image `B0`. All downstream geometry uses pixels of B0.
3. If visible enabled, obtain segmentation mask union (persons, garments, shoes, accessories, salient product regions). Use detector prompts + SAM 2 or alternative. Include disconnected objects. Reject invalid/empty mask when a subject is expected, conflicting detections, or incomplete coverage. A confidently empty background-only image may be processed only if classified as such by a validated provider/operator. Store coverage status, mask reference and model revision. Masks private. Unknown scenes fail closed for visible placement.
4. Dilate union mask by `ceil(mask_padding_ratio * min(W,H))`; default .02. Add manual exclusion masks if supplied via a reviewed workflow (not V1 public API). Convert logo to sanitized RGBA at target dimensions; support mask = alpha > 0 including antialiasing. Generate candidate origins within safe bounds: four corners first, then edge grid at step max(1, round(.02*min(W,H))). Enumerate preferred edge(s), with interior placements disabled V1. Ensure bounding box fits entire safe region. Deduplicate candidates, stable ordering. If candidate count exceeds resource cap, fail with review instead of ignoring protected regions.
5. For each candidate, reject if any nonzero alpha logo pixel intersects dilated mask, or lies outside safe margin. Measure local background under logo and small halo in sRGB-linear luminance. Evaluate white and ash when adaptive; estimate effective alpha-composited foreground contrast vs underlying background per supported pixel. Reject if median effective contrast < policy threshold (initial 1.10; calibrate visibility with brand reviewers). Normalize score components to [0,1]: distance=min(1, min mask distance / (.15*min(W,H))), cleanliness=1-clamp(local luminance std/.25), contrast=clamp((median ratio-1)/.5), composition=1 for preferred corner else .5 for other corners else .25, margin=1-clamp(distance to nearest safe edge/(.1*min(W,H))). Empty mask with validated background gets distance=1. Weighted score=.35 distance+.25 cleanliness+.20 contrast+.10 composition+.10 margin. Deterministic tie break: preferred corner, bottom-right, bottom-left, top-right, top-left, remaining candidates by y,x, then color order white/ash. Use documented quantization for stable tie comparisons.
6. If no valid candidate, `invisible_only` => skip visible with reason `NO_SAFE_PLACEMENT` / `MASK_UNCERTAIN`, continue if invisible required; `review` => stop job in `needs_review` without approved rendition. Do not force logo or reduce below policy opacity/size. A manual operator placement must pass same overlap and bounds rules. V1 review for unrenderable images means revise policy or source and create a new job.
7. Composite in linear-light sRGB, output sRGB; keep all pixels outside nonzero alpha unchanged at unencoded pixel stage. Store `B1` (visible or same as B0) transiently for QA, not permanently unless evidence retention requires. Record rectangle/color/alpha and overlap count. The provider is not allowed to change pixels outside logo support during visible stage.
8. If invisible required, allocate stable token and embed into B1, yielding B2; otherwise B2=B1. Keep native canvas and lossless intermediates. Encode once per attempt with JPEG Q95–100/4:4:4, PNG lossless or WebP lossless. Decode exact output; enforce B1→B2, B2→F, B1→F full-frame and ROI quality floors and local texture tests in IMAGE_QUALITY_STANDARD.md (F is final decoded bytes; repeat/confirm on signed bytes in step 9). Same-codec B1 control is diagnostic only. If failing, bounded retry using approved strength ladder [1.0, .8, 1.2] or policy list; start each attempt from B1 and same token, never lower quality or change dimensions/codec/protection. If all fail, hold or fail; no publish. Record all attempts.
9. Generate provenance manifest if enabled with minimal public asset/issuer references, action history and source ingredient only when safe. Sign after all pixel transforms. Validate signature and trust when required; never rewrite signed bytes. On final bytes decode watermark again if required, verify dimensions/format, calculate SHA-256 and PDQ. Confirm sign operation didn't change pixel data and bind final QA evidence to the final byte hash. A required signer failure blocks. Optional signer failure must be exposed and reviewed, not represented as signed.
10. Write final bytes to private immutable object key, verify checksum via read-back (or trustworthy storage checksum), atomically finalize registry/rendition/job with audit and outbox; DB failure leaves private orphan for garbage collection. A rendition is not public until explicitly approved and published. Never serve partially written bytes. Worker must be retry-safe after crash.

## 6. Invisible identity contract

TrustMark upstream documents 100 raw bits; BCH_5 usable payload 61 bits, BCH_4 68, BCH_3 75, BCH_SUPER 40. Default Q/BCH_5: random 61-bit token (CSPRNG, fixed-width binary string with leading zeroes). Serialize DB token as 61-character `[01]` string or binary with explicit bit length; never JS floating-point number. Use global uniqueness per provider/variant/schema via DB unique constraint; collision => regenerate before committing. Token allocated once per rendition identity, reused across retries. Token alone not secret or signature; no PII, SKU or partner name embedded. Check upstream pinned API for binary encoding mode and decode normalization; write real roundtrip test before adopting. Do not pass ASCII text if it changes bit capacity. Persist token hash or encrypted raw token plus indexed HMAC lookup; raw token accessible only to worker. Do not expose raw tokens in normal APIs/logs. Key rotation maintains lookup compatibility. Revoked identities retained as tombstones, never reassign token.

Decode returns evidence, not ownership verdict: `no_signal`, `unknown_token`, `registered_match`, `conflicting_evidence`, `provider_unavailable`. Only scoped tenant results returned; unauthorized matches are indistinguishable from unknown. False positives measured on unwatermarked control set; compare candidate against registered original/rendition fingerprint where available. A token can be copied; registered_match alone does not prove infringement. Variant mismatch may fail; verify bounded allowlisted historical decoder versions, not arbitrary model names. Expose method, confidence only if provider actually supplies calibrated confidence, and limitations. No numeric confidence invented.

## 7. Data model and concurrency

All rows include tenant_id (except global token uniqueness), UUID ID, created_at; timestamps UTC. Use composite tenant FKs and existing RLS/access conventions. Proposed logical tables:

- `assets`: original storage_ref + version, sha256, bytes, width/height, MIME, source refs JSON, status, creator. Unique tenant/storage/version; original never overwritten.
- `policies`: policy_id + revision, canonical JSON/digest, logo asset ref, lifecycle draft/active/retired. Unique tenant/policy/revision; revisions immutable after activation. Existing jobs may finish retired revisions unless revoked for safety.
- `jobs`: original ID, policy ID/revision/digest, installation, channel, request_digest, idempotency_key, state, stage, lease owner/expiry, fencing counter, attempts, error, rendition_id. Unique (tenant, installation, idempotency_key). Same key+same digest returns existing job; different digest => 409. Digest includes immutable source/version, policy and channel. Queue messages reference only job ID, no credentials.
- `renditions`: original ID, job ID unique, policy version/digest, channel, object ref, SHA-256, PDQ, dimensions, MIME, protection flags, placement JSON, quality result, manifest ID, trust status, approval/publish state, provider revisions. Bytes immutable; publication state separately audited.
- `watermark_identities`: rendition/job ID unique, provider + variant + schema, token lookup HMAC unique for token namespace, protected token, key version, revoked_at. Global uniqueness across tenants within namespace; avoid exposing collision info. Choose token allocation transaction before embed, handle uniqueness race by retry.
- `job_attempts`: job ID, fencing token, stage, timings, config snapshot, metrics, error. Append-only. `audit_events`: actor/installation, action, IDs, before/after state, correlation, time; no raw tokens/signed URLs/image content. `outbox_events`: event_id, aggregate ID, sequence, payload, delivery attempts.
- `verification_records`: input asset ref/hash, method, result, tenant-scoped match ID, trust status, audit correlation. Do not retain third-party evidence indefinitely; retention policy configurable.

Job state: `queued -> running -> needs_review | ready | failed | cancelled`; `needs_review` with a valid rendition can be approved => `ready`, rejected => `cancelled`; without valid rendition cannot approve (new policy/source/job). `ready -> publishing -> published`; transient publishing failure -> ready; permanent publishing failure -> failed with immutable rendition retained. Approval required policy holds successful job in needs_review. Failed/rejected/cancelled terminal; retry by new job unless worker retry before terminal. `published` terminal; withdrawal is a separate audited distribution action (later). Do not equate ready with public. Cancel only queued/running/needs_review/ready with atomic fencing; published and publishing cannot cancel. Workers renew leases and write state only if fence matches; bounded retry for transient failures (3 default exponential+jitter), never retry invalid data. Outbox at-least-once with event_id dedupe. External publish uses stable delivery idempotency key and reconciliation: after ambiguous success query destination if supported; otherwise hold for human review and never blindly duplicate.

## 8. API, authentication and connector

Machine-readable proposed API in `contracts/openapi.json`. Routes under `/v1/media-protection`; adapt prefix to existing gateway via ADR. Auth: existing Agent OS installation-scoped short-lived access token, not new login framework. Verify signature, issuer, audience, expiry, tenant, installation active, scopes and resource ownership on every call. Operator sessions use existing delegated permissions. Tenant from trusted claims, never request body. Scope split `media:read`, `media:write`, `media:approve`, `media:publish`, `media:verify`, `media:policy`. No token in URL/log. No static shared admin credential. Installation revoke blocks new calls and publication; recheck grants before worker external side effects. Registry read/search always scoped. Public original access prohibited. Preview URLs short TTL signed for authorized operators, served from private storage. Never accept arbitrary file URLs or filesystem paths. Input is asset ID resolved by trusted storage interface. Asset registration/upload reuses existing media ingestion; adapter translates external references. V1 API intentionally doesn't implement standalone upload service.

Capabilities (Agent OS naming proposed): `media.protection.plan` (dry-run via preview job in later revision), `media.protection.process`, `media.protection.get`, `media.protection.verify`, `media.protection.approve`, `media.protection.publish`, `media.protection.cancel`. Internal `segment`, `watermark.embed`, `fingerprint`, `sign` are provider functions, not agent tools that bypass gates. Do not advertise plan until implemented. MCP adapter optional; maps authenticated standard capability calls to same API, no extra privilege. No LLM in worker. FECS registers installation via existing onboarding, receives minimum scopes, maps its external asset reference to original asset ID, requests job and polls/consumes events, previews/approves if permitted, requests publish with approved destination key. Product/media update occurs only in connector with explicit publish permission, existing FECS transaction and idempotency. Do not embed FECS service URLs or schema in core. V1 publication destination `destination_id` from server-side allowlist scoped to tenant/installation (no arbitrary webhook URL). A mock destination only in dev/test.

Events: `media.job.updated`, `media.rendition.ready`, `media.rendition.published`, `media.job.failed`; payload {event_id, schema_version:1, tenant_id, installation_id, aggregate_id, sequence, occurred_at, state, rendition_id?}. No raw token, image bytes or private URLs. Existing event bus preferred; external webhook only if existing signed delivery infrastructure exists. Consumers dedupe and ignore older sequence, reconcile with GET.

## 9. End-user UI

Reuse existing UI and permissions. Media Protection workspace includes:

- Policy editor: profile selector, logo asset picker, width/opacity/margin sliders, preferred corner/color, protected subject indication, invisible/provenance toggles, review requirement. Show validation and immutable revision; save creates revision, never modifies jobs. Default preset ecommerce 7%,30%,4%, bottom-right, adaptive. Show required capability unavailable clearly.
- Batch selection: existing media library, channels, policy revision, count and estimate only if measured. Submission creates individual jobs and progress grouped client-side (bounded concurrency; bulk API later). Show per-image results, retry new job only after explicit action.
- Review: actual protected image, side-by-side source/control, mask overlay toggle, placement coordinates, reason for invisible-only, quality metrics, decode/signature results, warnings. Provide synchronized native-pixel 100% and 200% zoom, difference map, worst texture patch, actual codec flags and before/after dimensions per IMAGE_QUALITY_STANDARD.md. Approve only valid rendition and permission; reject and audit. Preview not publicly accessible. No fake inference in UI; distinguish demo from real.
- Job list: queued/running/review/ready/publishing/published/failed/cancelled; filter channel/policy, show stage, stable error codes. Cancel as contract. Publish confirmation lists destination and asset count; review and publish grants separate. Verify page selects existing ingested evidence image, shows match and limits without exposing raw token. Accessibility: keyboard navigation, labels, focus, status text not color only; localized Vietnamese/English via existing i18n.

## 10. Security and operations

Defaults (configurable with measured capacity): max compressed input 30 MiB, max 40 MP decoded, max side 12,000, output max 4,096; read header and limits before full allocation. Reject bombs/polyglots/truncated images; sandbox decoding with memory/time limits, no remote fetching, SVG scripts/external references/DTD forbidden; sanitize approved logos at ingestion. Worker temporary directories random/private and cleaned; no shell interpolation. Egress deny by default except approved storage/queue/DB/signing. Encryption at rest, TLS, KMS-managed keys, no credentials in repo. Separate least-privilege roles for source read, rendition write, publisher; public storage only approved output. Retention of temporary files 24h max, audit and original per tenant policy. GC orphan private files after grace period and reference check; never delete originals. Rate-limit per tenant, bound concurrent CPU/GPU jobs and verifier attempts, queue backpressure. Health liveness independent of model; readiness reflects required provider/model availability. Telemetry correlation IDs, queue depth, p95 stage latency, decode/QA failures, fallback ratio, GPU/CPU memory, publication failures; no PII or token labels. Alert on quality drift and stuck leases. Deployment behind feature flag, pilot tenant, shadow mode (no publish), rollback by disable publication/new submissions; retain registry and signed outputs. Do not destructive-down-migrate production.

## 11. Acceptance principles

Per-image gates and release benchmark described in `DELIVERY_AND_TESTS.md`. Every required gate fails closed; optional capability failure is visible and requires review. No assumption that 3–5% margin prevents crop, segmentation always works, or watermark survives all transformations. Quality threshold proposals must be calibrated using BiBae's approved sample set. Record failure cases and actual measurements. Benchmark channel-specific upload/download with authorized accounts, no production writes in agent workflow without approval.

## 12. Upstream references (reviewed 2026-12-04; pin exact revision during PR-00)

- https://github.com/sunriseapps/imagesorcery-mcp — tool surface and repository license; its default models are separately licensed.
- https://www.ultralytics.com/license — review dependencies and model rights; sidecar does not erase obligations.
- https://github.com/facebookresearch/sam2 — model/code license and prompted segmentation.
- https://github.com/adobe/trustmark ; https://github.com/adobe/trustmark/blob/main/python/CONFIG.md — variant, payload capacity and ECC options. Check binary API and model checksums in pinned revision.
- https://github.com/guofei9987/blind_watermark — alternate candidate.
- https://github.com/facebook/ThreatExchange/tree/main/pdq — perceptual hashing.
- https://github.com/contentauth/c2pa-rs ; https://github.com/contentauth/c2patool — manifest signing/validation.

No repository access, GPU capacity, brand logo, source photo set, production certificates, real connector contract or benchmark results were provided for this spec. Those are verification tasks, not assumptions of existing infrastructure.

### Contract clarifications

In V1 `invisible.required=false` means disabled (not best-effort). `quality.psnr_db` is null when not applicable; mathematically infinite PSNR from identical arrays is recorded as null with a documented identical-pixel flag in internal QA evidence, not invalid JSON infinity. Preview endpoint is an operator-only read with short-lived signed URL, never public. PNG and lossless WebP ignore `output.quality` but retain it as a policy field. V1.1 proposed schema requires resize_mode and enhanced fidelity floors; existing V1.0 drafts require explicit migration/revision, never silently reinterpret existing frozen policies. State updates and all mutating POST endpoints use idempotency semantics scoped by operation/resource as well as tenant and installation; creation job uniqueness uses the key described in section 7. V1 GET by ID is normative; job list/pagination and policy activation/list UI reuse the existing platform list infrastructure or add explicitly reviewed endpoints in PR-06, with updated OpenAPI. Synchronous verification must be bounded by timeout and rate limits; if the real runtime requires async verification, revise contract in PR-00 ADR before implementation.
