# BiBae Lookbook Studio — Unified Master Specification v2.0

**Version:** 2.0 | **Date:** 06/12/2026 | **Status:** Proposed / implementation-ready after repository discovery

**Single source of truth.** Supersedes Runway v1.0 and Studio v1.1. Full-scope unified implementation program; incremental PRs and independent safety gates, not independent version projects. No need to read earlier specs for implementation.

**Baseline:** FECS as-built commit `362cf4c`, supplied `architecture-live.html`. **Visual reference:** `bibae-runway-lookbook.html` / `bibae-runway-lookbook.zip`; https://motionsites.ai/?prompt=vell-lookbook. No production use of prototype assets/branding.

AS-BUILT = stated by supplied architecture, not independently verified deployed state. PROPOSED = new contract or decision; actual repository conventions and measured constraints must be verified at ST-00. Preserve existing architecture and strict security/media/commerce invariants. Full scope is authorized for planning and local/staging implementation, not automatic deployment or external spending. Conditional dependencies must be reported, not fabricated.

## Mục lục

- 1. Mục tiêu, phạm vi và cách triển khai
- 2. Lookbook Studio — capability contract
- 3. Architecture decision — ADR-RWY-001
- 4. Repository mapping và preflight
- 5. CMS content model — Lookbooks
- 6. Collection Manager — schema and lifecycle
- 7. Admin UX — Studio workspace and editor journey (P0)
- 8. Media pipeline — bảo toàn chất lượng ảnh thời trang
- 9. Media Protection Studio — bulk upload, review, collection QA (P0)
- 10. Read model và API contract
- 11. Motion design và UI engineering
- 12. Cache, SEO và localization
- 13. Publishing Manager — commands, placements and scheduling
- 14. Commerce Analytics and Motion Preset Library (P2)
- 15. Security, failure modes và observability
- 16. Performance & QA acceptance
- 17. Acceptance, release gates and operations
- 18. Rollout, migration và rollback
- 19. Repository integration and engineering plan (v2.0)
- 20. Source traceability & decisions pending verification
- 21. Coding agent handoff — single authoritative prompt

## 1. Mục tiêu, phạm vi và cách triển khai

BiBae Lookbook Studio là capability editorial commerce của FECS, bao gồm quản lý chiến dịch, phối look, xử lý media, trình diễn Runway, xuất bản và đo lường hiệu quả. Nhân viên ra mắt collection mới không cần sửa code hoặc deploy lại. Runway Engine là một presentation engine bên trong Studio.

### 1.1 Phạm vi một lần triển khai (full program)

| Nhóm                 | Phạm vi bàn giao v2.0                                                                                                                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0 — Foundation/Core | Payload Lookbooks, Library, duplicate, bulk upload, Media Review, alpha/watermark QA, Look Composer, exact-revision publish, preview, route/block, SSR, Runway motion, real Medusa cart, vi/en, CI, backup/rollback |
| P1 — Lifecycle       | Private staging/embargo, featured placement, archive, scheduled publish, background removal evaluation and integration when verified                                                                                |
| P2 — Optimization    | Consent-aware analytics/report, versioned motion presets, multi-item shopping when existing commerce contract supports safe outcomes                                                                                |

P0/P1/P2 là thứ tự dependency và release gate trong **cùng một chương trình v2.0**, không phải ba phiên bản hay ba dự án. Agent phải lập kế hoạch toàn bộ scope từ đầu, triển khai các PR liên tục, không dừng chỉ vì đã xong P0. Không cần hỏi lại owner để chuyển sang PR kế tiếp trong phạm vi đã duyệt, nhưng không tự mua dịch vụ, gửi ảnh ra ngoài, thêm hạ tầng có chi phí hoặc mutate production. Khi thiếu dependency/permission/provider, ghi blocker, giữ flag tương ứng off, tiếp tục công việc độc lập; không giả lập chức năng thành công hoặc tuyên bố full delivery khi còn blocker.

Core commerce: 1–24 looks, mỗi look 0–6 sản phẩm (0 chỉ editorial có chủ ý); drag/swipe/wheel/keyboard, synchronized counter/rail, infinite loop khi đủ look, no autoplay default, responsive, static/no-JS fallback; price/availability/variant thật, cart/checkout hiện hành. Tất cả ảnh public phải được bảo vệ, ảnh người mẫu có alpha thật và foreground sắc nét. Không hardcode USD, mùa thời trang, số model hay product count từ prototype.

### 1.2 Non-goals và giới hạn quyền

Không tạo ứng dụng, database, commerce backend, hệ thống auth/cart/wishlist, watermark pipeline hoặc event bus thứ hai. Không thay ERP, FG, MTO/MTS, payOS, J&T, event catalogue hay checkout. Không iframe demo, Three.js/WebGL mặc định, hotlink hoặc sao chép branding/ảnh Maison Vell. Không tự nâng framework hoặc sửa toàn bộ nợ kỹ thuật unrelated. Chỉ dùng ảnh đã được phép sử dụng. Auto cutout, order attribution, add-all và runner scheduling phải qua gate kỹ thuật tương ứng; giữ manual workflow an toàn nếu thiếu điều kiện. Không triển khai thêm vendor hoặc microservice nếu chưa có ADR và phê duyệt cần thiết.

## 2. Lookbook Studio — capability contract

Đây là capability thống nhất; không dựng hai collection hay hai motion engine. Các invariant media, commerce, security và performance áp dụng xuyên suốt chương trình. Các tên field, action, quyền, SLA và phase dưới đây đều PROPOSED; không phải API đang chạy.

### 2.1 Tên và bounded context

**BiBae Lookbook Studio** là tên hiển thị chung trong Payload Admin, tài liệu, capability inventory. `lookbooks` tiếp tục là collection slug; `runwayLookbook` tiếp tục là block; `modules/runway` là presentation engine. Không đổi route, slug, ID hay data chỉ để rename branding. `modules/lookbook-studio` là thư mục đề xuất chứa orchestration, admin UI, publishing, media QA và analytics adapter. Không tạo app, service, DB, Redis queue hoặc ERP module riêng chỉ cho Studio.

| Capability         | Trách nhiệm                                              | System of record                                         |
| ------------------ | -------------------------------------------------------- | -------------------------------------------------------- |
| Collection Manager | Season, campaign, lookbook list, clone, archive, filter  | Payload Lookbooks                                        |
| Media Protection   | Upload, protected derivative, QA, processing/review      | Payload Media + Image Protection Engine                  |
| Look Composer      | Stable look keys, reorder, product picker, variant hints | Payload Lookbooks + catalogue mirror                     |
| Runway Engine      | CSS/RAF depth, presets, SSR, accessible presentation     | Next.js storefront                                       |
| Publishing Manager | Validate, preview, versions, publish/unpublish, schedule | Payload drafts/version + existing jobs if verified       |
| Commerce Analytics | Engagement, product clicks, confirmed cart outcomes      | Existing analytics adapter; no new source of sales truth |

Medusa Product Collection là nhóm hàng hóa; Lookbook là nội dung editorial. Một Medusa collection có thể được nhiều lookbook tham chiếu, và lookbook có thể phối sản phẩm từ nhiều collection. Collection Manager không tạo/copy/delete Medusa product collection, sản phẩm, variant hay inventory. Cho phép lookbook không có collectionRef. Không đồng nhất slug/ID hai hệ thống.

```mermaid
flowchart TB
  Editor[Payload Admin - Lookbook Studio] --> Manager[Collection Manager]
  Manager --> Composer[Look Composer]
  Composer --> LB[(Payload Lookbooks and versions)]
  Editor --> Media[Media Protection and QA]
  Media --> Engine[Existing Image Protection Engine]
  Media --> Assets[(Existing Media and storage)]
  Composer --> Assets
  Composer --> Catalog[Existing CMS Products mapping]
  Catalog --> Medusa[Medusa commerce]
  Editor --> Publish[Publishing Manager]
  Publish --> LB
  Publish --> Media
  Publish --> Medusa
  LB --> SSR[SSR and public DTO]
  Assets --> SSR
  Medusa --> SSR
  SSR --> Runway[Runway Engine / static fallback]
  Runway --> Cart[Existing cart / checkout]
  Runway --> Analytics[Consent-aware analytics adapter]
```

### 2.2 Delivery maturity

P0/P1/P2 theo §1.1 và kế hoạch PR thống nhất tại §19.1. Nếu chức năng đã có, xác minh và tái sử dụng, không reimplement. Flags độc lập; phase chưa qua gate không được public. Tất cả phase đều được đưa vào kế hoạch lần này; khả năng auto cutout, attribution và multi-item shopping phụ thuộc hợp đồng/provider thực tế. Bất kỳ phần nào chưa đạt phải có blocker, owner và evidence thay vì gắn nhãn hoàn thành.

## 3. Architecture decision — ADR-RWY-001

**AS-BUILT:** `apps/store` chứa Next.js 16.3.0-canary.95, React 19.2 và Payload CMS 3.86 nhúng trong cùng app. `apps/medusa` là Medusa 2.18, sở hữu catalogue, region, giá, inventory, cart/order. Hai DB PostgreSQL `cms` và `medusa` tách biệt. Storefront gọi Payload Local API và Medusa JS SDK phía server. Production được tài liệu hóa là hai DigitalOcean droplet, Cloudflare/nginx ở biên; ảnh đi qua imgproxy nếu cấu hình.

**PROPOSED:** Runway là feature module trong `apps/store`; animation engine là thư viện TS thuần bên trong feature, client component chỉ phụ trách trình diễn và input. Server component đọc CMS, hydrate commerce theo region và render SSR. Payload quản lý editorial, Medusa vẫn là commerce source of truth. Không phụ thuộc vào kết nối trực tiếp DB Medusa hoặc Payload REST từ client.

```mermaid
flowchart TD
  E[Editor - Payload Admin] --> L[Lookbooks collection / Pages block]
  E --> M[Media collection]
  M --> P[Image Protection Engine - private]
  P --> O[Original private]
  P --> D[Approved derivative: staged or public]
  L --> S[Next.js Server Component - apps/store]
  S --> L
  S -->|Existing SDK - region context| C[Medusa Store API]
  D -->|Only released public derivative| I[imgproxy / Cloudflare]
  S --> R[Runway Client Island + SSR fallback]
  I --> R
  R -->|Existing validated cart action| S
  C --> K[Existing cart and checkout]
```

| Dữ liệu                                                                  | Chủ sở hữu                      | Quy tắc                                                |
| ------------------------------------------------------------------------ | ------------------------------- | ------------------------------------------------------ |
| Lookbook, thứ tự look, caption, campaign                                 | Payload CMS                     | Editorial only                                         |
| Media, alt, derivative, protection manifest                              | Payload Media + existing engine | Public chỉ derivative đã duyệt và đủ điều kiện release |
| Product/variant ID, price, currency, availability, sales channel, region | Medusa                          | Không sao chép làm nguồn sự thật vào CMS               |
| Cart, auth, order, payment, MTO/MTS                                      | Medusa + storefront hiện hữu    | Không tạo state commerce thứ hai                       |
| Position, active look, animation, selection                              | Client Runway                   | Ephemeral, không persist frame                         |

## 4. Repository mapping và preflight

### 4.1 Điểm tích hợp được sơ đồ xác nhận

| Path hiện hữu theo as-built                                   | Vai trò                                                                |
| ------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `apps/store/src/payload.config.ts`                            | Register collection/block theo convention thực tế                      |
| `apps/store/src/collections/Products.ts`                      | CMS mirror/editorial sản phẩm; khảo sát field chứa Medusa ID và access |
| `apps/store/src/collections/Media.ts`                         | Media relationship, protectionStatus/Manifest                          |
| `apps/store/src/plugins/index.ts`                             | S3 storage, plugin dịch admin và CMS integration                       |
| `apps/store/src/lib/image-protection/`                        | Client, storage, hook bảo vệ media                                     |
| `apps/store/src/utilities/imgproxy.ts`                        | Helper URL ảnh public                                                  |
| `apps/store/src/lib/data/`                                    | SDK, region, cart, cookies, product data                               |
| `apps/store/src/app/[locale]/[countryCode]/(main)/layout.tsx` | Layout storefront hiện hữu; không thêm blocking fetch toàn site        |
| `apps/store/src/proxy.ts`                                     | locale/region/admin language                                           |
| `apps/store/src/app/sitemap.ts`, `app/robots.ts`, `lib/seo`   | SEO                                                                    |
| `apps/store/src/migrations`                                   | CMS migrations                                                         |
| `apps/medusa/src/links/product-payload.ts`                    | Liên kết product–Payload; chỉ khảo sát, không thay đổi core            |
| `e2e/storefront`, `.github/workflows/ci.yml`                  | Tests và CI                                                            |
| `infra/docker/store.Dockerfile`, `scripts/deploy.sh`          | Build/release                                                          |

### 4.2 Cấu trúc đề xuất (điều chỉnh theo convention repo)

```text
apps/store/src/
  collections/Lookbooks.ts
  blocks/RunwayLookbook/config.ts
  blocks/RunwayLookbook/Component.tsx
  modules/runway/
    components/RunwayExperience.tsx
    components/RunwayStage.tsx
    components/ProductRail.tsx
    components/LookCounter.tsx
    components/ShopLookPanel.tsx
    components/RunwayStatic.tsx
    motion/depth.ts
    motion/controller.ts
    motion/useRunwayMotion.ts
    server/get-lookbook.ts
    server/resolve-products.ts
    server/to-public-dto.ts
    contracts.ts
    runway.module.css
    __tests__/
  app/[locale]/[countryCode]/(main)/lookbooks/[slug]/page.tsx
  migrations/<generated-migration>
e2e/storefront/<runway-spec>
docs/bibae-runway-lookbook.md
```

Trước khi viết code, agent MUST đọc AGENTS.md, package/lockfile, TDD v2.0 nếu có, CMS Pages/ReusableContent block renderer, existing preview, hooks/access, Products mapping, Media image sizes, imgproxy preset thực tế, component product/variant/cart, SEO helper, next-intl routing và test scripts. Ghi `repo-discovery.md` liệt kê path xác nhận, field mapping, version, hiện trạng alpha, cache và gaps; nếu khác tài liệu, dùng repo hiện tại làm chuẩn và ghi delta. Không nâng Next/Medusa hay cài dependency mới chỉ để làm animation; không sửa code generated bằng tay.

## 5. CMS content model — Lookbooks

Collection slug đề xuất: `lookbooks`; draft/version dùng convention Payload đang có. `id` nội bộ của look dùng stable row id (hoặc field riêng nếu row id không phù hợp), không dùng index làm khóa. Chỉ một canonical route cho mỗi slug, slug không đổi theo locale trong v2.0. Slug uniqueness kiểm bằng DB/config hiện hành; không đè CMS catch-all route.

| Field                     | Kiểu                         | Quy tắc                                                                                                   |
| ------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------- |
| title                     | localized text               | required                                                                                                  |
| slug                      | text unique                  | required, lowercase URL-safe                                                                              |
| description               | localized textarea/rich text | editorial, render qua renderer an toàn                                                                    |
| cover                     | upload → Media               | required, ảnh public đã duyệt                                                                             |
| collectionRef             | optional relationship/ID     | chỉ thêm nếu mapping hiện hữu rõ; không bắt buộc                                                          |
| looks                     | array                        | 1–24, 3–12 khuyến nghị                                                                                    |
| looks[].lookKey           | stable ID                    | unique trong document; không đổi khi reorder                                                              |
| looks[].title, caption    | localized text               | required title, caption optional                                                                          |
| looks[].modelImage        | upload → Media               | required, transparent full-body                                                                           |
| looks[].alt               | localized text               | required, mô tả outfit                                                                                    |
| looks[].products          | array                        | 0–6, thứ tự biên tập                                                                                      |
| products[].product        | relationship → Products      | required, resolve Medusa ID server-side                                                                   |
| products[].variantHint    | optional text                | Medusa variant ID, chỉ là gợi ý, xác thực thuộc product                                                   |
| products[].editorialImage | optional upload → Media      | ảnh override đã bảo vệ; không override giá                                                                |
| theme                     | select                       | `studio-light` / `studio-dark`; không cho arbitrary CSS/JS                                                |
| presentation              | group                        | loop boolean default true; `preset` key `runway-v1` (one canonical field); autoplay không hỗ trợ mặc định |
| seo                       | group/plugin hiện hữu        | title/description/OG theo convention                                                                      |
| _status                   | Payload drafts               | draft / published                                                                                         |

Không thêm trạng thái published riêng cạnh `_status`. Draft có thể thiếu dữ liệu (theo khả năng validation drafts của repo); publish phải kiểm đủ title/slug/alt/asset, key không trùng, product ref hợp lệ, variant hint đúng product, giới hạn counts. Nếu Medusa timeout không được coi là product hợp lệ: giữ draft, báo editor thử lại. Một product tạm hết hàng vẫn được publish nhưng phải hiển thị đúng trạng thái commerce. Với look không bán hàng, editor phải đánh dấu editorial-only (field boolean đề xuất) và không có CTA mua.

### Access và phiên bản

- Dùng access helper/role đã có. Theo sơ đồ, role CMS admin/public là riêng với ERP RBAC; không tự thêm 15 ERP roles vào Payload. Admin được create/update/delete/publish. Public chỉ đọc published, không đọc phiên bản nháp, manifest nội bộ hoặc private object key.
- Payload Local API mặc định có thể bypass access; explicit `overrideAccess: false` với public read, filter `_status=published`, select allowlist và depth giới hạn. Preview riêng có auth CMS, `no-store`, `noindex`; không bật preview chỉ bằng query param.
- Public REST/GraphQL phải kiểm access giống Local API. Nếu raw collection relationship làm lộ field private, giới hạn field access/read hoặc chỉ cung cấp public DTO qua server; agent phải test toàn bộ bề mặt, không chỉ UI.
- Hook publish/unpublish/delete/change slug/media: invalidate cache tag/paths; giữ phiên bản theo policy CMS. Không hard-delete media đang được dùng. Unpublish không xóa product. Khi product/media bị xóa ngoài CMS, storefront degrade an toàn và báo editor, không crash.

### CMS Block và quy trình editor

Block `runwayLookbook` gồm relationship `lookbook`, presentation `full`/`embedded` và CTA xem toàn bộ (localized optional). Không duplicate looks vào Pages. Full page có header/footer storefront; embedded block scoped CSS, không scroll hijack. Editor vào `/admin`, menu “BiBae Lookbook Studio”, tạo draft, nhập title/slug, upload Media đã bảo vệ, thêm/reorder looks, chọn product từ catalogue mirror, preview desktop/mobile và publish. Preview cần thể hiện trạng thái ảnh và liên kết chưa hợp lệ. Dùng translation admin hiện có. Header/Footer hoặc page builder có thể đặt link đến lookbook; không sửa cấu trúc navigation toàn site bắt buộc.

## 6. Collection Manager — schema and lifecycle

### 6.1 Studio metadata — bổ sung cùng schema tại §5

Reuse Payload drafts and versions; do not create a second editorial database or a parallel `publishedStatus`. Design the full schema during discovery; add fields with the corresponding implementation in reviewed additive migrations. Do not introduce unused speculative fields or a second Lookbooks collection.

| Proposed field             | Type                                           | Phase / semantics                                                 |
| -------------------------- | ---------------------------------------------- | ----------------------------------------------------------------- |
| season                     | optional text or controlled taxonomy           | P0; e.g. SS27, FW26; no yearly code hardcoding                    |
| campaignLabel              | optional localized text                        | P0; editor-facing campaign metadata                               |
| collectionRef              | optional existing mapping to Medusa Collection | P0 if supported; no fake mapping                                  |
| contentKind                | enum `runway` / `editorial`                    | P0; editorial can use static renderer, no forced animation        |
| archivedAt                 | nullable timestamp on versioned content        | P1; removes from active catalogue/index, not a publication status |
| presentation.preset        | allowlisted key `runway-v1`                    | P0; add presets only with P2 implementation                       |
| presentation.presetVersion | immutable semantic version or versioned key    | P2; old campaigns remain visually stable                          |
| sourceLookbookId           | optional admin-only provenance                 | P0 duplicate; no public serializing                               |

Add indexes for actual query patterns (slug, publication, season/updatedAt if useful); confirm Payload schema/migration output. `archivedAt` change requires publish when it affects public listing; draft change must not alter current public snapshot. If using non-versioned placement config, enforce publication and archive checks at read time. Keep date timezone separate from locale. `lookKey` immutable within document; duplicate creates fresh keys, product relationships reference originals, array order is not identity. Validate duplicate IDs, max counts and optimistic concurrency. Do not overwrite a published snapshot while an editor is saving a draft.

### 6.2 Lifecycle semantics

| Operation       | Result / public effect                                                                                         |
| --------------- | -------------------------------------------------------------------------------------------------------------- |
| Create          | Draft only; no route/index, may have missing assets                                                            |
| Edit published  | New draft/version; previous published snapshot still live until successful publish                             |
| Validate        | Derived readiness report for exact revision, policy and asset revisions; no new lifecycle state                |
| Preview         | Authenticated, no-store/noindex, read-only; cannot mutate live cart unintentionally                            |
| Publish         | Revalidate exact revision; publish via Payload native mechanism; invalidate dependent caches                   |
| Unpublish       | Public route and block removed/404 or approved redirect; version history and assets retained                   |
| Archive         | P1: published lookbook still directly accessible, removed from active placements; archive index can list it    |
| Restore archive | P1: validate again, publish archive flag change; does not automatically feature it                             |
| Delete          | Admin-only explicit confirmation; refuse referenced document by default; no cascading Media or Medusa deletion |

If native Payload drafts behavior differs from these semantics, discover and implement compatible solution before claiming the workflow. A readiness report is never permission to publish stale revisions. A transient Medusa outage must not overwrite a valid published snapshot. Existing published lookbook only degrades for invalid/withdrawn media or commerce outage as in §15. SEO for archive direct URL remains canonical if published; sitemap policy explicitly chosen, default include published archive; unpublished never listed. Archive is not a security boundary.

### 6.3 Duplicate command (P0)

Admin picks source (explicit current published or own draft version), enters unique new title/slug, optional season. Command copies editorial settings, look order, content localization, relationships to Media and products. Do not copy published status, schedule, archive/featured placement, version history, analytics counters, external identifiers or signed URLs. New document draft only, fresh IDs and keys, no extra copy of binary originals. Re-evaluate asset policy and product mappings. New draft references same Media immutable revisions; replacing image in one campaign creates a new Media revision/record per actual policy, not mutation of every shared campaign.

Use server-side command with auth/CSRF per repo; bounded validation, expected source revision, idempotency key for repeated submissions (reuse native durable facility if present; otherwise unique target slug and durable operation record only if necessary). Collision returns conflict; no silent overwrite or partial success. Retrying after unknown outcome queries target draft/operation before new write. Return new ID and warnings. Test concurrent double-click, invalid source access, duplicate slug and preservation of source.

## 7. Admin UX — Studio workspace and editor journey (P0)

Register collection group/labels through existing Payload admin translation and customization conventions. Do not replace Payload Admin or create second login. Basic native list/edit forms preferred; add custom views only for features not supported natively, verify actual extension APIs in ST-00. Vietnamese default, English translation keys; accessibility keyboard/focus and loading/error/empty states.

### 7.1 Screens and actions

| Screen            | Required behavior                                                                                                                                                                                                                                              |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lookbook Library  | Search title/slug, filter season and publication/readiness, sort updated; pagination server-side; display cover, look count, status, last edit. New / Duplicate / Edit / Preview. Archive/feature/schedule actions visible only when respective phase enabled. |
| General           | title/slug, localized description, season/campaign, optional Medusa collection reference, SEO/cover; display existing published version separate from edited draft.                                                                                            |
| Look Composer     | Reorder using stable IDs; keyboard move up/down; selected look full-body preview, alt/caption, add/remove products, search using bounded queries, variant hint validated; explicit editorial-only mode. No direct price edit.                                  |
| Media Review      | Per asset upload/protection/QA state, thumbnails, alpha preview on light/dark background, issues/retry; no public URL to clean image; show policy/version, reviewer and last processed time.                                                                   |
| Preview & Publish | Desktop/mobile view, readiness report grouped by issue, link to field, published vs draft indication, manual publish/unpublish; disable publish on blockers and recheck server-side.                                                                           |
| Analytics (P2)    | Date range, campaign/locale/region, data freshness and consent coverage, counts and definitions; hide when adapter unavailable.                                                                                                                                |

Editor happy path: create new collection in Medusa only when business needs it → open Studio Library → New or Duplicate → select collection reference → bulk upload licensed prepared cutouts → review protection and quality → compose looks → preview on phone/desktop → validate/publish → attach existing Pages block/navigation link or choose featured placement (P1). No code change, deployment or new product import required for existing catalogue. Old campaign can remain live/archived without modifying old orders.

### 7.2 Permission model

Baseline CMS admin/public access as-built, R-01/R-02 fixes must be verified. P0 use existing admin role, no privilege escalation; all studio mutations, originals/review reports and previews require CMS authorization; server rechecks every command. Future split capability permissions `lookbook:edit`, `lookbook:review-media`, `lookbook:publish`, `lookbook:schedule`, `lookbook:analytics` are logical permissions, not actual roles or API keys; implement only through verified CMS access extension, not Medusa ERP roles. Public cannot run commands. No browser exposes server secrets. Local API overrideAccess false + appropriate user context for editor/public; privileged operations explicitly gated. Audit actor/target/revision/action/outcome with existing CMS audit/version mechanism or minimal append-only Studio operation log if no mechanism exists; no private key/URL/PII in logs. Maker-checker optional policy P1, not assumed present.

## 8. Media pipeline — bảo toàn chất lượng ảnh thời trang

### 8.1 Tái sử dụng hạ tầng đang có

AS-BUILT: `protectMediaBeforeChange` gọi `POST /v1/protect` cho original và từng size, nhận PNG + `X-BIBAE-Manifest`, `X-BIBAE-Manifest-Id`, đọc full manifest và ghi `Media.protectionStatus`, `Media.protectionManifest`. Engine có `editorial|ecommerce|social`, dùng ImageSorcery detector chọn vùng tránh. Original private `cms/originals`, public derivative `cms/media` khi protection bật. R2 cần `S3_ORIGINALS_BUCKET` riêng không public. imgproxy v4.0.17 có 14 preset, max width 2048, chỉ đọc prefix public; master engine max 2048px theo sơ đồ deploy. Không mặc định engine đã deploy. ImageSorcery hiện dùng để detector vùng đặt logo; sơ đồ không xác nhận có endpoint tự cắt nền.

PROPOSED flow:

```text
Licensed original (private)
  -> approved full-body transparent cutout (private working master)
  -> existing media protection hook, profile editorial (nếu cấu hình phù hợp)
  -> protected transparent derivative + manifest (approved, private staging for embargo; public only when eligible)
  -> imgproxy / Cloudflare / responsive srcset
  -> active model sharp; rear depth blur by CSS only
```

Không dùng sprite sheet 960px như prototype; mỗi model là asset riêng. Nếu cutout do editor chuẩn bị trước upload, file đó là original của Media record và lưu private; ảnh RAW/studio ban đầu vẫn được giữ theo quy trình studio, không upload trực tiếp vào public bucket. Không tách nền sau watermark: có thể xóa dấu, làm sai provenance. Không dùng CSS mask để giả transparency, không chuyển thành JPEG. Agent kiểm tra engine xử lý alpha ở decode/composite/encode, watermark blend premultiplied alpha, resize và imgproxy output WebP có giữ alpha thật hay không. Nếu chưa hỗ trợ, phải có patch nhỏ tách PR, unit test alpha + pixel diff, trước khi bật production. Không bypass engine bằng URL clean hoặc SVG nhúng base64.

### 8.2 Asset quality contract (mục tiêu đề xuất)

- Full body nguyên vẹn, không crop đầu/giày/gấu, biên tóc và vải mỏng sạch, không halo trắng/đen; canvas có margin an toàn, chân căn nhất quán. Chuẩn hóa aspect/canvas theo bộ ảnh; lưu width/height thực. Master đầu vào đề xuất 2048–3200px chiều dài lớn nhất, PNG RGBA 8-bit sRGB hoặc WebP lossless được engine hỗ trợ. Giữ nguyên file clean private; engine hiện giới hạn master 2048px, không hứa public 3200px. Chỉ nâng giới hạn sau benchmark riêng và phê duyệt hạ tầng.
- Derivative active có đủ pixel theo kích thước hiển thị × DPR, không upscale từ ảnh nhỏ; nếu bị giới hạn 2048 hoặc master thấp hơn thì giảm kích thước hiển thị/ghi nhận giới hạn, không giả độ nét. Các lớp xa chọn preset nhỏ hơn. Kiểm tra chiều rộng và chiều cao thực (ảnh dọc có thể bị giới hạn theo chiều dài lớn nhất). Không tự tạo width ngoài `IMGPROXY_WIDTHS`. Nếu build thiếu `NEXT_PUBLIC_IMGPROXY_URL`, chỉ dùng Next image optimization hoặc public derivative đã duyệt và đã kiểm alpha. Không fallback private original.
- Ưu tiên protected PNG master hoặc WebP lossless/near-lossless nếu pipeline cho phép. WebP delivery đề xuất quality 85–92 cho active; không giả định preset hiện tại dùng mức này, kiểm config và benchmark. Mục tiêu không nén lặp lossy, chỉ encode phân phối từ master đã bảo vệ; tránh sharpen quá mức, thay đổi hue, gamma, texture. Không tự thêm preset thứ 15 nếu chưa thống nhất nginx/helper/cache.
- Watermark editorial: dùng cấu hình logo của engine, chữ mảnh ~5–8% chiều ngang, opacity 25–35%, cách mép an toàn khoảng 3–5% là điểm khởi đầu; trên ảnh transparent phải đặt vào vùng pixel nhìn thấy và tránh chi tiết trang phục, mặt, tay, phụ kiện. Không đặt trên vùng alpha=0 rồi coi là đã bảo vệ; không để CSS crop che watermark. Nếu không có vùng an toàn, `manual_review`; editor thay asset/cấu hình trong quy trình có audit, không tự bỏ watermark.
- `protected` và `visible_only` chỉ được chấp nhận theo policy editorial đã duyệt; mặc định P0 chấp nhận cả hai khi có derivative hợp lệ, có watermark thật và đáp ứng release policy (private staged nếu embargo). `manual_review`, thiếu manifest/status, engine tắt, original/public key trùng hoặc chưa kiểm quyền → không publish runway mới. Nếu policy bắt buộc invisible provenance, chỉ `protected`. Không coi invisible watermark được giữ sau WebP/resize nếu chưa thử verifier thực tế. Không tự đặt status bằng client. Kiểm ngay khi render với media đang linked; nếu asset sau publish không còn đủ điều kiện thì không trả URL asset đó, degrade sang look hợp lệ hoặc fallback an toàn.
- Kiểm tra output PNG alpha nguyên vẹn ngoài vùng logo (pixel alpha diff hoặc ngưỡng đã thống nhất), composite trên trắng/đen/nền studio. Kiểm sharpness ở zoom 100%, chi tiết đường may, màu chất liệu; so protected master với cutout cùng kích thước/cùng color profile, ngoài mask watermark. Mục tiêu SSIM >=0.98 ngoài mask cho master sau watermark, >=0.96 cho WebP cùng resolution (đề xuất, không phải số đã đo); ghi kết quả và ảnh crop QA, kết hợp review trực quan; không che lỗi bằng metric toàn ảnh có nhiều transparent pixels. Kiểm provenance sau biến đổi nếu được yêu cầu.

### 8.3 Delivery và vận hành ảnh

- Không request tất cả 24 master một lúc. Active preload đúng 1 ảnh LCP khi route standalone, next prefetch khi idle; các model còn lại decode theo cửa sổ visible. Reserve geometry để tránh CLS. Card ảnh dùng rendition nhỏ, không dùng full-body master thay thumbnail. Ngân sách gợi ý active <=500 KB, next/background <=200 KB mỗi ảnh, thumbnail <=80 KB; nếu không đạt mà giảm chất lượng gây hại, report trade-off để duyệt thay vì nén phá texture.
- URL cache immutable một năm ở imgproxy; khi thay asset/version phải đổi URL theo version/key hiện hữu, không ghi đè nội dung dưới URL cũ. Kiểm Cloudflare/cache purge khi gỡ nhầm asset; unpublish CMS không đồng nghĩa thu hồi ảnh đã tải/cached. Có quy trình revoke/purge public derivative nếu cần, không xóa original private tùy tiện.
- Ngăn SSRF: build URL từ Media record và allowlisted host/prefix qua helper; không nhận arbitrary URL do browser/editor nhập; không cấp imgproxy quyền đọc originals. Cấp credential tối thiểu read-only public derivatives. Strip EXIF/PII theo pipeline đã có. Xác nhận anonymous GET tới original MinIO/R2 bị 403/404; kiểm network tab, RSC payload, JSON, REST/GraphQL, srcset/OG đều không lộ URL/key original.
- Không tăng tải engine trên request storefront: processing lúc upload/duyệt, không gọi segmentation/protection theo mỗi lượt xem. Existing backend imgproxy 2 worker, queue 50, giới hạn 512 MB, nginx 20 r/s burst 60 theo sơ đồ; tránh burst preload, thử tải đồng thời checkout. Khi pipeline lỗi, báo editor lỗi và giữ draft, không lưu/public clean để chữa tạm.

## 9. Media Protection Studio — bulk upload, review, collection QA (P0)

§8 remains normative. Do not implement a CSS watermark overlay as protection. All delivered assets must be burned-in protected derivatives; no URL to clean original or hotlinked prototype image. Protect every role: cover, model, editorial product override, product images used by Studio. Existing catalogue images may be reused only if safe protection eligibility can be verified; otherwise use approved replacement or suppress image (and reject launch of a campaign that requires it). No product imagery protection bypass via Medusa thumbnail.

### 9.1 Media selection and identity

Re-use Media collection and existing engine. Associate references with approved Media ID + immutable derivative/manifest revision, not arbitrary public URL. New upload need not be attached to a look before protection. Scope an upload batch to draft ID/actor and optional destination look; editor confirms mapping, no filename-based automatic association without confirmation. Reusing an asset requires checking current role/profile/quality/policy and entitlement. Store clean originals private, keep cutout master private, publish only derivative. Full manifests/private storage keys admin-only. For cutouts, watermark must be visible over subject pixels and not detach from silhouette; respect original alpha outside logo mask. If no safe visible area, block; reviewer can choose safe position via engine-supported configuration, reprocess from clean private master, never simply mark an unprotected image `protected`.

### 9.2 Operational states (derived or minimal persisted job metadata)

Use existing Media.protectionStatus as engine-authoritative state. UI processing and review states are distinct; do not overwrite protectionStatus with UI status.

| UI state                 | Meaning / next action                                                                                                              |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| queued / uploading       | Client progress, not protection success; canceled upload cleans orphan via approved cleanup                                        |
| processing               | Upload saved private; engine pending, not eligible for publish                                                                     |
| protected / visible_only | Engine result; still needs quality check and policy acceptance                                                                     |
| manual_review            | Engine could not place safe logo / provenance or other flagged result; replace or reprocess                                        |
| failed                   | Engine/storage/encode timeout etc.; report safe error, bounded retry                                                               |
| approved                 | Exact derivative revision passed protection policy, technical and visual QA; computed from evidence, not engine status replacement |
| stale                    | Asset/manifest/policy changed after approval; invalidate approval and re-evaluate                                                  |

Bulk upload must use existing authorized upload flow, no new public upload endpoint, verify actual S3 clientUploads+hooks order. If existing hook synchronous with up to 180s timeout, UI must show per-file pending/error and bounded parallelism; do not promise resumable jobs unless durable runner verified. P0 default concurrency 1–2 on backend shared droplet, propose max batch 24 files / file max according to existing pipeline and imgproxy 50MB/50MP caps; enforce limits server-side and total request budget, no single 24-file giant POST. Upload independently; return per-file results, retry failed only; idempotency per draft/asset operation, checksum for integrity not public cross-user lookup. Cancel stops undispatched work; in-flight completion must reconcile before repeat. If user reloads, recover saved media results via authorized list; browser-only unsent progress need not survive. Never claim atomic batch if partial success.

### 9.3 Review data contract

```ts
// Proposed admin-only view model; actual persistence mapped to Media fields.
type AssetReview = {
  mediaId: string;
  derivativeRevision: string;
  manifestId: string | null;
  profile: "editorial" | "ecommerce" | "social";
  protectionStatus: "protected" | "visible_only" | "manual_review" | "unknown";
  policyVersion: string;
  checks: {
    code: string;
    result: "pass" | "fail" | "needs_review";
    detail: string;
  }[];
  visualReview: {
    decision: "pending" | "approved" | "rejected";
    reviewerId?: string;
    reviewedAt?: string;
  };
  readiness: "ready" | "blocked";
};
```

Persist review against immutable `(mediaId, derivativeRevision, policyVersion)`; engine result and storage/release eligibility evidence read server-side. If existing Media versioning cannot guarantee immutable derivative, add additive review metadata with CAS/unique constraint; don't store per-look duplicate manifests. Reviewers cannot set engine fields from client. Technical checks: real alpha for model role, full body/crop, decode success, dimensions/DPR, color/texture, watermark visible, storage isolation, approved format and known protected URL. Automated pixel QA thresholds from §8.2 are proposed benchmark goals; visual review required for garments, don't use SSIM on transparent background as quality proof. Validate cover and editorial images by role (alpha not required for cover). Review UI can compare protected image on light/dark; clean comparison only via secured private authorized route if explicitly implemented, no public CDN or caching; default compare in offline studio tools.

### 9.4 Collection readiness report

```ts
type StudioIssue = {
  code: string;
  severity: "blocker" | "warning";
  path: string;
  lookKey?: string;
  mediaId?: string;
  messageKey: string;
};
type ReadinessReport = {
  lookbookId: string;
  revision: string;
  policyVersion: string;
  checkedAt: string;
  ready: boolean;
  issues: StudioIssue[];
};
```

Codes: `PROTECTION_DISABLED`, `ORIGINAL_NOT_PRIVATE`, `MISSING_MANIFEST`, `WATERMARK_NOT_VISIBLE`, `MEDIA_MANUAL_REVIEW`, `ALPHA_INVALID`, `ASSET_QA_STALE`, `PRODUCT_MAPPING_INVALID`, `COMMERCE_UNAVAILABLE`, `VARIANT_MISMATCH`, `LOCALE_REQUIRED`, `DUPLICATE_LOOK_KEY` = blockers; `PRODUCT_OUT_OF_STOCK`, `MOTION_BUDGET_NEAR_LIMIT` = warnings unless approved policy marks blocker. No publish based on client-provided report or unchecked bulk approvals. Server recalculates on publish, verifies exact content revision + asset review versions and policy in final commit boundary as feasible; external Medusa data can change afterward, render/mutation checks remain authoritative. Concurrent reprocess or policy change invalidates affected publication eligibility and public cache; do not show old unapproved URLs as fallback. Cache last report for admin convenience only. No remote engine per visitor.

### 9.5 Automatic cutout (P1, conditional on verified processing and data policy)

ImageSorcery detector is not proof of production-quality background removal. Discover existing tool/provider; evaluate licensed in-house garment fixtures (hair, lace, sheer fabric, dark clothes, shadows), preserve pixel color/detail and alpha, no generative garment reconstruction. Flow: private original → private cutout → technical/visual acceptance → existing watermark pipeline → immutable approved derivative (private staging for embargo, public only when eligible). Never cutout after watermark, never send originals to external provider without approved data/IP agreement. Use existing backend/private processing mechanism only if safe capacity; a separate worker/service is a future ADR if evidence requires it, not P0. Manual prepared cutouts always supported. Fail closed if no approved processing route.

## 10. Read model và API contract

### 10.1 Route

- `/{locale}/{countryCode}/lookbooks/{slug}`: SSR, country/region lấy từ hệ thống hiện hữu (ví dụ `/vi/vn/lookbooks/atelier-01`). Không tạo subdomain mới.
- Không bắt buộc tạo `/api/lookbooks` custom. Payload đã cung cấp Local/REST API; browser nhận DTO serialize từ server component. Nếu cần refresh commerce, ưu tiên query/action sẵn có; endpoint mới chỉ khi có lý do, same-origin, validate locale/country/IDs, giới hạn batch, không expose secrets.
- Một request resolve CMS + region, dedupe product IDs, batched Medusa SDK fetch với fields tường minh (kiểm API thật hỗ trợ filter IDs/region và phân trang). Không N+1 theo look; cap 24×6 refs. Không đọc cả catalogue; nếu SDK giới hạn batch thì chia bounded batches (đề xuất tối đa 50 IDs/request, concurrency 2–3). Product relationship CMS có thể bị stale theo R-08; lấy ID thật từ mapping đã kiểm, không dùng CMS ID như Medusa ID.

### 10.2 DTO đề xuất (không phải kiểu Payload generated)

```ts
type PublicImage = {
  src: string;
  width: number;
  height: number;
  alt: string;
  sources?: { src: string; width: number }[];
};
type RunwayVariant = {
  id: string;
  title: string;
  options: { name: string; value: string }[];
  priceLabel: string | null;
  currencyCode: string | null;
  availability: "available" | "unavailable" | "unknown";
};
type RunwayProduct = {
  id: string;
  handle: string;
  title: string;
  href: string;
  image: PublicImage | null;
  availability: "available" | "unavailable" | "unknown";
  priceLabel: string | null;
  variants: RunwayVariant[];
  variantHint: string | null;
};
type RunwayLook = {
  key: string;
  title: string;
  caption: string | null;
  model: PublicImage;
  products: RunwayProduct[];
};
type RunwayDTO = {
  id: string;
  slug: string;
  locale: string;
  countryCode: string;
  title: string;
  description: string;
  cover: PublicImage;
  theme: "studio-light" | "studio-dark";
  loop: boolean;
  looks: RunwayLook[];
  commerceState: "ready" | "degraded";
};
```

Public DTO builder server-only; preview must use a separate authorized no-store projection for staged protected media; never return staged URLs through the public DTO. In P2 add allowlisted preset key/version to the public DTO and preserve published version compatibility. không serialize Payload full document, manifest, original storage keys, admin token, cart/customer JWT. Giá dùng formatter hiện có dựa trên calculated price Medusa, không tự nhân/chia 100 hoặc hardcode USD/VND. Sản phẩm không thuộc sales channel/region hoặc không còn public: không hiển thị card mua, giữ editorial. Medusa lỗi: giữ runway và link editorial, giá không hiện số giả, CTA disable với thông báo thử lại. Availability không suy từ FG DB; dùng logic storefront hiện hữu (bao gồm backorder/MTO). `unknown` không mặc định thành available.

### 10.3 Cart integration

Tái sử dụng product options, add-to-cart server action trong `lib/data/cart.ts` hoặc abstraction thực tế. Client gửi variant ID, quantity và context cần thiết; server xác thực, tự lấy region/cart/customer từ cookie hiện hữu. Không tin giá/tồn/region do client khai. Cart UI, mini-cart, cache revalidation, badge và checkout dùng chung state FECS. Nếu chưa chọn size/màu, mở panel chọn variant; không tự chọn size đầu tiên. Chỉ báo thành công sau khi cart API thành công. Pending disable double-click, xử lý lỗi hết hàng/region mismatch/timeout, giữ focus. Không retry tự động khi mutation outcome chưa biết; refresh cart trước khi thử lại. Guest cart phải hoạt động theo luồng hiện hữu. Không thêm wishlist giả: chỉ nối wishlist thật nếu repo có, nếu không ẩn nút.

P0 thêm từng món, không có 'Add all' giả atomic. P2 mua cả look khi contract được xác minh, dùng batch API đã xác minh hoặc trả kết quả từng item rõ ràng; không báo đã mua cả look khi chỉ một phần thành công. Giữ nguyên checkout COD/payOS và ERP workflow sau order. Không thêm event nghiệp vụ vào outbox cho hover/look view.

## 11. Motion design và UI engineering

Prototype có 6 model, 12 card, position float, depth stops, `requestAnimationFrame`, drag/wheel/keyboard và sprite crop. Dùng lại nguyên lý, không copy code thao tác DOM global, URL ảnh ngoài, mock cart, inline SVG placeholder hoặc giả định 2 card/look vào React production.

### 11.1 Layout

Desktop: editorial header, stage chiếm ~75–80% chiều ngang vùng nội dung, rail ~20–25%, số look / prev / next rõ ràng. Stage giữ aspect/height ổn định (dvh có fallback), không che navbar hoặc footer. Người mẫu active ở foreground bên phải, các model sau lùi về vanishing point bên trái. Hiệu ứng shadow nhẹ, nền trung tính, không làm biến màu vải. Mobile: stage phía trên, rail ngang bên dưới, điều khiển touch có vùng chạm >=44px, không overflow ngang ngoài rail; full-body ưu tiên nhìn rõ gấu và giày, sử dụng `object-fit: contain`. Breakpoint 820px từ demo là điểm bắt đầu, chỉnh theo design system thực tế.

### 11.2 Depth algorithm (reference values từ prototype)

`x` = tâm ngang / stage width, `foot` = đường chân / stage height, `height` = chiều cao mẫu / stage height; `blur` là px trên màn hình; `alpha` là opacity.

|      Depth |    x | foot | height | blur | alpha |
| ---------: | ---: | ---: | -----: | ---: | ----: |
|         -1 | 1.20 | 1.14 |   1.18 |    0 |     1 |
| 0 (active) | .744 |  .89 |   .832 |    0 |     1 |
|          1 | .496 | .777 |   .574 |  1.5 |     1 |
|          2 | .346 | .704 |   .436 |    4 |     1 |
|          3 | .235 | .651 |   .334 |    8 |   .86 |
|          4 |  .15 | .616 |   .258 |   12 |    .5 |
|          5 | .085 |  .59 |    .19 |   17 |     0 |

Dùng bảng làm preset visual, không phải hợp đồng pixel-perfect. Nội suy linear theo độ sâu. Foreground active không blur, không dim. Blur nền có thể giảm/tắt trên thiết bị yếu. Không bake blur vào asset. Thực hiện wrap seam khi opacity = 0; với 3–5 look phải thay đổi số slot/exit fade, không dùng công thức 6-look nguyên xi làm teleport model; 1 look static, 2 look prev/next finite. Khi `loop=false`, clamp position về [0,N-1].

```ts
const mod = (n: number, N: number) => ((n % N) + N) % N;
// N > 0, position float; active khi qua midpoint.
const activeIndex = loop
  ? mod(Math.round(position), N)
  : Math.max(0, Math.min(N - 1, Math.round(position)));
// exponential smoothing, dt tính theo ms
position += (target - position) * (1 - Math.exp(-Math.min(dt, 50) * 0.0072));
```

Snap khi |target-position| < .001; reset phase ở idle tránh số float tăng vô hạn. `activeKey` derive từ activeIndex, counter lấy số thứ tự 01..N; rail lấy `looks[activeIndex].products` chứ không dùng `position * 2`. Có thể crossfade rail cũ/mới nhưng CTA chỉ tác động card đang hiển thị; card rời viewport phải inert/không focus được. Đặt key theo lookKey/product ID, tránh dùng index sai khi reorder. Khi đổi lookbook/locale, reset motion đúng document hoặc giữ key hợp lệ nếu đang preview reorder.

### 11.3 Interaction state machine

`idle → dragging/wheeling → settling → idle`; reduced motion nhảy trực tiếp theo step. Pointer capture sau khi xác định horizontal gesture; bỏ qua button/link/input; `pointercancel`, lost capture, blur, route unmount đều cleanup. Drag khoảng 20% stage width (tối thiểu 150px) mỗi look như demo; tinh chỉnh theo UX. Wheel chỉ capture khi stage được kích hoạt/focus và user chủ động dùng; không trap page scroll, không bắt Ctrl+wheel zoom; embedded ưu tiên scroll trang và horizontal touch (`touch-action: pan-y`). Prev/next và arrow keys khi focus stage; Escape đóng drawer, trả focus về trigger. Không chặn Tab. Không animate liên tục khi idle, tab hidden hoặc offscreen. ResizeObserver, IntersectionObserver và media-query listener cleanup đầy đủ, không phụ thuộc global window ở SSR.

React: state semantic chỉ update khi active/settled/selection thay đổi; frame loop cập nhật style trên refs/CSS vars, không setState 60 lần/s. `translate3d/scale`, hạn chế layer/filter và `will-change` chỉ khi cần. Không tạo N×N DOM model; tối đa 6 lớp đang trình diễn trên desktop, 3–4 mobile, recycle keys có kiểm soát. Preload/decode active và next, mount/lazy load các look còn lại. Không tạo canvas/WebGL nếu CSS đủ. Tôn trọng `prefers-reduced-motion` khi thay đổi live; nút giảm motion nếu design system có. SR announcement chỉ khi settle, không đọc mỗi frame. Ảnh background decorative aria-hidden; nội dung look active có alt/caption và product list. Drawer/dialog focus trap theo component hiện hữu.

## 12. Cache, SEO và localization

- Cache editorial published theo document/slug + locale, không lưu preview. Hook invalidation cho publish/unpublish/delete, slug cũ/mới, referenced media/Pages. Đề xuất tags `runway:<id>` / `runway-slug:<slug>:<locale>` sau khi kiểm quy ước Next cacheComponents hiện tại. Hook phải chạy cả REST/Local API; không đưa cookies/headers vào shared cache scope.
- Commerce public price cache nếu tái dùng hiện hữu phải key theo region/country, currency và sales channel/publishable scope; không share dữ liệu customer/personalized. Nếu không chắc, dùng fetch không cache hoặc TTL ngắn cho commerce (đề xuất 30–60s khi phù hợp), cart authoritative tại mutation. Không dùng chung cache private cart theo lỗi R-04. Medusa product update không bắt buộc tạo event mới; TTL hoặc invalidation hiện hữu đảm bảo bounded staleness. Khi lỗi, không cache trạng thái giả ready. Đọc server-only; mutation action riêng, validate input (R-03).
- SSR title, description, look captions, links PDP, image alt; không để client animation là nguồn duy nhất của nội dung. Render server first look và static list, progressive enhancement cùng data, không duplicate accessible content khi hydrated. JS disabled/failed vẫn có ảnh protected và link PDP.
- `generateMetadata` theo helper hiện có; canonical đúng locale/country, hreflang chỉ locale thực có published content; draft 404 public, preview noindex. Sitemap thêm lookbook published theo cơ chế dựng request-time hiện hữu. OG cover public derivative; breadcrumb và `CollectionPage`/`ItemList` nếu helper phù hợp; không tự phát Product offers giả hay duplicate schema PDP. Không sửa Merchant feed chỉ vì editorial. llms.txt cập nhật nếu cần định hướng nội dung published. i18n UI vi/en; Payload hỗ trợ vi/en/fr/ar theo sơ đồ nhưng không tự thêm route storefront fr/ar; fallback theo policy hiện có.

## 13. Publishing Manager — commands, placements and scheduling

### 13.1 Server command contracts

Names below are logical operations; map to native Payload actions/hooks or authenticated same-origin custom endpoints only where needed. No new public REST surface by default. Use server-only services and validate input/output with existing validation style. Publish gate must be shared by all mutation paths (admin UI, REST, GraphQL, Local API, scheduled runner); UI alone is insufficient. Never allow arbitrary `context.skipValidation` from client.

| Command           | Input (proposed)                                                   | Output / guard                                              |
| ----------------- | ------------------------------------------------------------------ | ----------------------------------------------------------- |
| createDraft       | title, slug, season                                                | new draft ID, unique slug                                   |
| duplicate         | sourceId, sourceRevision, title, slug, operationKey                | new draft ID, warnings; §6.3                                |
| validate          | id, revision                                                       | ReadinessReport; read-only                                  |
| reviewAsset       | mediaId, derivativeRevision, decision, reason                      | updated review; exact revision CAS; engine status immutable |
| reprocessAsset    | mediaId, expectedRevision, supported profile/options, operationKey | per-asset job/result; private master only                   |
| publish           | id, expectedRevision                                               | published version or blocker/conflict                       |
| unpublish         | id, expectedRevision, reason                                       | confirmed state; invalidate                                 |
| archive / restore | id, expectedRevision                                               | P1; validated content update                                |
| schedule / cancel | id, revision, UTC instant / schedule ID, expected schedule version | P1; authorized, auditable                                   |

Errors: invalid input 400/422 per convention, unauthorized 401/403, not found 404, revision conflict 409, dependency unavailable 503/appropriate existing code; stable machine-readable issue codes, localized safe messages. No leakage of credentials, object storage paths or backend exception. Bounded input; no bulk publish in P0. Version conflict prompts reload/merge draft; no last-write-wins publish. Use existing hooks/cache invalidation; if post-commit invalidation fails, log and reconcile with bounded cache TTL/purge procedure; no false rollback of committed content.

### 13.2 Featured and placements (P1)

Use existing Pages/ReusableContent `runwayLookbook` relationship as canonical placement; no `isFeatured=true` on every Lookbook and no separate global if existing homepage page builder already owns placement. Admin Studio shortcut changes the existing placement only with page edit/publish permission and explicit preview. Allow one hero featured lookbook per configured placement slot (not global across locales/countries unless requested); multiple campaign blocks on pages allowed. Public renderer verifies published/unarchived/eligible target; invalid/archived target falls back to configured protected static hero or hides block, not a random draft or stale collection. Update/invalidate referring pages when target changes. Archive does not delete placements; report affected placements and require replacement/removal or approved hide. Route index P1 `/{locale}/{countryCode}/lookbooks` lists active campaigns; archive tab/list filters published archived, server pagination, localized UI, no draft metadata. No automatic homepage swap at publication unless schedule explicitly coordinates a separately authorized placement change; default schedule publishes content only.

### 13.3 Scheduled publishing (P1)

Check Payload native scheduled publish/jobs in actual installed version and current deployment before implementing. Prefer native durable scheduling with a verified runner using existing infrastructure. If no durable runner, retain manual publishing, document scheduling as blocked (not delivered); no setTimeout in Next server, no per-browser scheduler, no new Medusa business job/outbox just for CMS. If native scheduling cannot pin exact version/execute gate, require minimal persisted schedule and worker design ADR in CMS context, approved operational ownership. No new service by default.

Schedule records (native mapping or proposed): scheduleId, lookbookId, targetRevision, runAtUtc, timezone (display IANA, default Asia/Ho_Chi_Minh), state `pending|running|succeeded|blocked|canceled|retryable_failed|failed`, generation, attempts, lastSafeError, createdBy, timestamps. One pending effective publish schedule per lookbook (enforced), replacement/cancel CAS. Display local time and UTC confirmation. No schedule targeting mutable 'latest draft'; editing after scheduling must cancel/reschedule or leave pinned version unchanged with explicit UI. Recheck current policy, approved assets, actual target revision, product mapping, publication permissions/policy at execution. Claim durable with lease/atomic compare-and-set; execute idempotently keyed by scheduleId+generation; recover unknown commit by reading published version before retry; cancel wins only before commit/claim per documented rule, show if too late. Avoid double publish on duplicate worker delivery/restart. Do not run stale schedules after manual publish/unpublish supersedes them. Timeouts bounded, exponential backoff for transient errors only; validation failure blocked, notify operator through existing UI/log; define missed-schedule window (proposed 15 min grace; beyond requires review) and never quietly publish days later. Report job health/backlog; test clock/timezone, restart, two runners, concurrent edit/cancel, unavailable engine/Medusa, retries.

**Embargo warning:** current media pipeline can make protected derivatives public before CMS publication. A draft/noindex/unlisted URL does not guarantee confidentiality. Manual publish alone is not a secure embargo workflow. Implement the private staging boundary before accepting confidential media into Studio. Until then, disallow confidential uploads; disclose that non-confidential protected derivatives may be public before CMS publish. For confidential future collections, stage originals and derivatives privately, allow authenticated no-store preview, promote verified derivative with versioned public URL only at authorized release; audit storage permissions and test anonymous GET before/after. If native pipeline cannot stage/publish without leaks, do not promise embargo or enable scheduled launch for embargoed content. Publicly accessible derivative may remain in third-party caches after unpublish; use revocation runbook where necessary. Do not expose clean originals even in embargo preview.

### 13.4 Embargo release and recovery contract (P1)

- Confidential mode must be explicit before upload, default to private staging for new unreleased campaigns when this capability is enabled. Reuse existing private storage with an isolated derivative namespace and least-privilege access; do not put unpublished confidential assets in `cms/media` or a public R2 bucket. The clean original is never promoted. A reused previously public asset cannot be made confidential retroactively; warn/block according to policy.
- Store revision identity, checksum, approval and release intent in CMS, never browser secrets. Authenticated preview resolves only the protected staged derivative via authorized no-store server delivery. Do not emit URLs to private originals. No public imgproxy/SEO/GraphQL/REST/RSC exposure for staged assets.
- Release is a cross-storage/DB operation, not magically atomic: validate exact pinned content/media/policy revision, claim durable release operation, copy only approved immutable derivatives to authorized delivery, verify checksum/access, commit publication and invalidate caches. Document actual access boundary and acceptable promotion window; if strict simultaneous confidentiality is required, public delivery must enforce a release gate even after copy. Do not claim zero pre-publication exposure from an unguessable URL. If existing public bucket/CDN cannot enforce the requirement, keep strict embargo disabled until an approved gated delivery design is proven.
- Recovery: retry same operation/revision without duplicate publication; if copy succeeded but publication failed, revoke/purge newly promoted unreferenced objects or hold behind release gate; never delete assets shared by another published campaign. Reconcile after process crash, and record outcomes. Test before/after anonymous access, crash between copy and commit, invalidation failure, concurrent cancel, reused public asset, and restore. No production experimentation.

## 14. Commerce Analytics and Motion Preset Library (P2)

### 14.1 Event contract

Prefer reusing §15 `runway_*` event names to preserve continuity. Do not send analytics through fashion domain outbox or invent purchase truth from a browser event. Existing Medusa PostHog integration is documented; storefront adapter/consent availability is NOT verified. Foundation implement typed no-op adapter if missing; P2 must verify and connect a real approved adapter or report analytics blocked, no new tracking vendor or public ingestion endpoint. Enable only after consent and data review. Analytics failure never affects purchase or animation.

| Event                      | Trigger                                                       | Dedupe / interpretation                                                                  |
| -------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| runway_view                | published experience enters viewport                          | once per experience view instance                                                        |
| runway_look_view           | active look settled and sufficiently visible (proposed 500ms) | unique lookKey per view instance for reach; repeated interaction metric separate         |
| runway_product_click       | user intentionally opens PDP or product panel                 | user action ID                                                                           |
| runway_add_to_cart_success | existing cart mutation confirmed                              | one per successful mutation outcome, not button click                                    |
| runway_add_to_cart_failure | mutation confirmed failed                                     | safe error category, not backend raw text                                                |
| runway_order_attributed    | optional verified server order event with attribution         | P2 only if existing order integration can prove association, dedupe order ID server-side |

Allowed properties: event schema version, event ID, timestamp, lookbook ID, published revision, lookKey, product/variant ID where applicable, locale/country, placement, preset, random consent-scoped experience ID. No email, JWT, raw IP, original keys, full URL query, frame data, payment details, or customer identifier in client events. No fingerprinting. Use existing consent; no storage or network for non-consenting user where required. Do not send admin preview/internal QA as production engagement. Verify retention/access controls, event validation, sampling and cost. If attribution enabled, use existing first-party safe context and order confirmation; document model, lookback window (proposed 7 days only if approved), dedupe and uncertainty, no double counting with multiple lookbooks. Do not modify checkout/order schema for analytics without separate review.

### 14.2 Report definitions

| KPI               | Definition                                                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Lookbook views    | distinct valid runway view instances                                                                                      |
| Unique look reach | distinct view instances that settled on a particular look                                                                 |
| Engagement depth  | number of distinct look keys viewed / eligible look count per view; aggregate with published revision                     |
| Product CTR       | distinct view instances with product click / eligible measured view instances                                             |
| Cart conversion   | distinct view instances with confirmed cart success / eligible measured view instances                                    |
| Order conversion  | attributed distinct eligible purchasers/views per documented attribution model; N/A until verified                        |
| Revenue           | actual attributed Medusa order amounts with currency and refund policy; do not sum mixed currencies or count cart as sale |

UI filters by campaign, published revision, date range, locale/country, placement; show data freshness, denominators, missing consent and sample coverage. Zero is not missing data; when no provider or no denominator, show unavailable/N/A. Keep raw metrics in existing analytics system; no copied full customer/order DB. Do not claim full population conversion from consent-limited data. Provide aggregated report through authorized server adapter if supported; otherwise link to existing approved analytics dashboard or leave hidden. P2 dashboard acceptance includes deterministic event fixture with known expected counts and rejection of duplicate purchase events.

### 14.3 Motion preset library

P0 single `runway-v1` per §11. P2 introduce versioned, code-owned presets: `runway-v1`, `editorial-static-v1`, optional `gallery-v1` only after actual implementation and UX approval. Presets are presentation strategies, not remote JS/CSS. Contract: stable key/version, supported view types, layout geometry, input strategy, reduced-motion fallback, max layer count, asset role requirements, accessibility/performance budgets. Do not allow arbitrary shader/script/CSS/URL configuration from CMS. Keep `runway-v1` compatibility; changing default never changes old published revision. Missing/removed preset falls back to protected static content and editor warning. Preview must use exact preset version. No autoplay by default; any future auto motion requires explicit control, reduced motion and offscreen pause. Use unit tests, visual regression and mobile traces per §16 for every preset before release.

## 15. Security, failure modes và observability

| Tình huống                                   | Hành vi yêu cầu                                                                                                 |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| slug/locale không hợp lệ, unpublished        | 404 hoặc redirect chuẩn FECS, không lộ draft                                                                    |
| không có look hợp lệ                         | fallback editorial cover hợp lệ / không render block, không crash                                               |
| ảnh active lỗi mạng                          | fallback ảnh public khác đã duyệt hoặc placeholder trung tính, giữ điều khiển và alt; không dùng clean original |
| media manual_review hoặc protection disabled | block publish; public render không dùng asset không hợp lệ                                                      |
| Medusa unavailable                           | vẫn render editorial, thông báo commerce tạm gián đoạn, CTA disable                                             |
| product đã xóa/hidden                        | không tạo link mua sai, giữ look và log ID nội bộ cho editor                                                    |
| variant out of stock / MTO                   | dùng logic PDP; không tự can thiệp ERP                                                                          |
| cart mutation failure                        | thông báo thật, refresh state theo outcome, không fake success                                                  |
| preview không auth hoặc cache shared         | deny, noindex/no-store; security test bắt buộc                                                                  |
| reduced motion / JS disabled                 | static list hoặc step navigation không transition                                                               |

Các rủi ro baseline cần kiểm chứng: R-01/R-02 bản vá có code nhưng theo sơ đồ chưa deploy, R-21 bảo vệ ảnh chưa xác nhận production; R-13 thiếu backup MinIO, R-17 migration trong build, R-07 CI storefront thiếu, R-06 canary/latest/type ignore, R-04 cache private, R-14 storefront telemetry thiếu, R-20 CSP chưa có. Không mở feature public khi access/media gates thất bại. Không đưa security hardening toàn nền tảng vào cùng PR UI; tách các blocker thành PR có owner.

Log server structured tối thiểu: lookbook ID, locale/country, error category, correlation ID nếu helper có; không log manifest, JWT, email, original key. Tái sử dụng telemetry hiện có nếu được cấu hình. Sự kiện UX đề xuất `runway_view`, `runway_look_view` (settled, dedupe theo lần xem), `runway_product_click`, `runway_add_to_cart_success/failure` qua analytics interface đã có và consent; không tự cài PostHog client nếu repo chưa có. Không gửi frame telemetry, không đưa event UX vào business outbox. Nếu chưa có analytics adapter, dùng no-op interface và ghi gap. Theo dõi asset failure, commerce degradation, cart success, LCP/INP/CLS khi có telemetry.

## 16. Performance & QA acceptance

Mục tiêu đề xuất, đo trên build production ở local/staging, không phải benchmark đã chạy: mobile 4G và CPU slowdown 4× (ghi rõ profile), desktop và iOS thực nếu có. LCP <=2.5s, INP <=200ms, CLS <=0.1 là mục tiêu p75 thực địa sau rollout; lab dùng LCP/CLS và interaction trace/TBT, không gọi một lần Lighthouse là p75. JS feature delta <=40KB gzip (không gồm framework hiện có), không thêm dependency animation nặng. Initial image transfer mục tiêu <=1.2MB; active và next ưu tiên, cap concurrent fetch. Trên thiết bị test tầm trung mục tiêu >=50fps khi drag, frame p95 <=20ms desktop và <=33ms mobile; trace 20 lần chuyển, báo dropped frames và long tasks, không chỉ nhìn cảm giác. Idle không còn RAF, unmount không listener/timer leak. Không làm checkout/PDP/home baseline chậm rõ rệt; so trước/sau cùng cấu hình (đề xuất <=10% regression lab, report noise).

| ID    | Acceptance test (MUST PASS trước public)                                                                                                               |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| RW-01 | Admin tạo draft, thêm 3/6/12 looks, reorder, preview, publish; storefront đúng thứ tự, title và locale                                                 |
| RW-02 | Public REST/GraphQL/Local API không đọc draft/version/private media; user public không vào CMS admin                                                   |
| RW-03 | Drag/swipe, wheel trong vùng hợp lệ, keyboard/nút prev-next, snap và wrap 20 vòng hai chiều; counter/rail khớp key, không teleport visible             |
| RW-04 | 1/2/3/6/24 looks, 0/1/6 products/look, loop off, resize/orientation, unmount; không hardcode 2 products                                                |
| RW-05 | Mobile 390px, desktop 1440px, Pixel/iPhone profile hiện hữu, Safari thật nếu có; không trap scroll/tab, không horizontal overflow ngoài rail           |
| RW-06 | vi/en, VN và region khác nếu có; giá/currency/variant đúng Medusa; draft preview no-store                                                              |
| RW-07 | Guest + logged-in cart, chọn size/màu, thêm variant, badge/cart cập nhật, checkout hiện hữu; thử double-click, lỗi API, hết hàng, MTO/MTS theo fixture |
| RW-08 | Medusa timeout/deleted product, media 404, JS disabled: fallback rõ, không fake price/cart, không lỗi hydration                                        |
| RW-09 | Alpha PNG/WebP giữ trong toàn pipeline; watermark nhìn thấy, không che chi tiết; ảnh active blur=0, không upscale, pixel QA và ảnh crop so sánh        |
| RW-10 | Original inaccessible (anonymous 403/404), không xuất hiện trong client DTO, public API hoặc OG; R2 thiếu originals bucket phải fail-closed            |
| RW-11 | Publish/edit/unpublish/replace asset: cache invalidation, slug cũ, URL version mới, sitemap đúng, không leak preview/user cache                        |
| RW-12 | Reduced motion, keyboard, accessible labels, focus return, inactive cards không focus; axe nếu runner sẵn có                                           |
| RW-13 | Typecheck feature, unit tests depth/cache DTO/validation, Playwright smoke; không thêm type errors hoặc ignore mới                                     |
| RW-14 | Perf traces và ngân sách §16; kiểm nhiều phiên runway không khiến imgproxy/Medusa ảnh hưởng checkout; rollback thử staging                             |

Unit tests cho `mod`, interpolation, N=1/2/3/6/24, negative position, wrap invisible seam, dt cap, snap, dispose RAF, DTO allowlist, duplicate keys, draft/publish and media validation. Integration dùng local CMS DB/Medusa seeded/mocked tùy test; cart E2E thật trên local/staging. Bổ sung e2e/storefront spec theo config hiện có, không đổi workspace tùy tiện. CI job mới cho storefront build + test cần giải quyết môi trường test; báo baseline errors R-06, không dựa vào `NEXT_IGNORE_TYPE_ERRORS=true` như bằng chứng typecheck pass. Chạy access script `pnpm --filter store check:access` nếu còn tồn tại, bổ sung Lookbooks test; mọi command khác lấy từ package scripts thực tế. Không test mutation production.

## 17. Acceptance, release gates and operations

### 17.1 Studio acceptance matrix (combined with §16)

| ID     | Priority | Scenario and expected outcome                                                                                                                                                      |
| ------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LS-A01 | P0       | Create two collections with 3 and 12 looks, existing products, vi/en; no code or deploy for second campaign.                                                                       |
| LS-A02 | P0       | Duplicate published source and draft source; fresh slug/key, draft only, original untouched, duplicate request does not create duplicates.                                         |
| LS-A03 | P0       | Bulk upload mixed valid/invalid assets, cancel/reload/retry one failure; only approved immutable assets eligible; no backend saturation.                                           |
| LS-A04 | P0       | Alpha and watermark on dark/light backgrounds, delicate texture/crop QA, active image remains sharp; engine disabled/manual_review/legacy clean image blocks publish.              |
| LS-A05 | P0       | Media revision/policy changes invalidate review; shared media update cannot silently publish unapproved variant across campaigns; no clean URL in REST/GraphQL/RSC/preview/OG/CDN. |
| LS-A06 | P0       | Composer reorder, keyboard, variant mismatch, deleted/unavailable product, product images protected; real Medusa prices and cart flow preserved.                                   |
| LS-A07 | P0       | Direct API/native publish bypass attempt fails; no public/admin permission escalation; revision conflict and stale readiness blocked.                                              |
| LS-A08 | P0       | Editing published lookbook keeps previous version live; invalid publish or Medusa timeout preserves valid prior snapshot; authenticated preview no-store.                          |
| LS-A09 | P0       | Publish/unpublish/media replace invalidates referencing pages and sitemap; stale post-commit cache has documented recovery; original inaccessible.                                 |
| LS-A10 | P0       | R-01/02 access fixes, R-21 protection enabled/private credentials, storage backup/restore, migration additive outside production build side-effect, feature rollback evidence.     |
| LS-A11 | P0       | Desktop, Safari mobile, reduced motion, no JS, performance budgets §16; concurrent batch processing and runway browsing do not materially degrade PDP/checkout.                    |
| LS-A12 | P0       | Non-developer follows Vietnamese guide to launch second campaign; clear failed/review states and operator recovery, no manually editing source or SQL.                             |
| LS-A13 | P1       | Archive published collection leaves direct route, removes active placement/list, restore does not auto feature; unpublish removes all public references.                           |
| LS-A14 | P1       | Feature placement changes honor existing page permissions, exact locale/slot, fallback and cache invalidation.                                                                     |
| LS-A15 | P1       | Scheduled publish pinned revision, concurrent edit/cancel, restart, duplicate delivery, missed grace window, time zone, no silent stale launch.                                    |
| LS-A16 | P1       | Embargo private derivative anonymous GET denied before release; authenticated preview no cache; approved version public after release only; never public clean original.           |
| LS-A17 | P1       | Conditional automatic cutout preserves alpha, garment, quality, private originals; fails closed, manual route available.                                                           |
| LS-A18 | P2       | No analytics without consent/preview; event dedupe and accurate KPI fixture; unavailable provider UI N/A; no commerce dependency on analytics.                                     |
| LS-A19 | P2       | Versioned presets preserve existing published visual, fallback unknown key, perf/a11y pass per preset.                                                                             |

Acceptance evidence: test command, environment, commit SHA, feature flags, fixture source/permission, screenshot and trace, result, known gap. A missing provider or unavailable phase is not a passing test. P0 checkpoint gates core + Studio tests; P1/P2 features remain disabled until their own gates pass. ST-14 is the consolidated acceptance, not a claim that blocked functionality passed. Use disposable local DB/staging only. Source inspection is not proof of deployed status. No production upload/publish/migration without explicit operator approval.

### 17.2 Runbooks and production ownership

- Content admin: draft/create/duplicate/reorder, review visible watermark, retry failed asset, preview and publish, correct bad mapping by choosing existing product, unpublish, export allowed audit evidence. No SQL, storage credentials or deploy commands required.
- Media operator: check engine health and manifest, review rejected image, reprocess from private master, confirm derivative version and alpha, revoke compromised asset and purge CDN; avoid overwriting immutable URL; revalidate affected campaigns. Keep original private even during rollback. Backup private and public storage, restore test before migration. Do not bulk delete shared media.
- Platform/SRE: verify actual Image Protection deploy and credentials, imgproxy alpha and presets, backend resource headroom, CMS access fixes, migration release separation (R-17), storefront CI (R-07), existing backup gap R-13; resolve launch-critical risks or keep gate off. Use scripts/deploy.sh as actual code permits after approval. R-14 telemetry gap means propose structured logs and evidence first, do not claim dashboard exists. Track protection failure, manual review backlog, oldest pending media, publish errors by category, cache invalidation failure, asset error, commerce degraded, schedule lateness (P1). Thresholds/calibration based on staging; initial operational warning proposed >5 failed assets in 15min or a pending batch >10min, not existing alert rules. No PII or secrets in logs.
- Rollback: disable new presentation/phase flag, leave CMS draft/library intact, remove/replace affected placements, purge content cache. If application rollback, verify older image tolerates additive schema, preserve records and review metadata. No destructive migration rollback by default. If security exposure, revoke public access to affected derivative and purge caches, assess previously downloaded copies. If scheduling disabled, pause runner/cancel pending schedules explicitly, do not replay automatically on re-enable. Document operator, SHA, time, impact and verification.

### 17.3 Documentation deliverables

`docs/lookbook-studio/README.md`, `editor-guide.vi.md` with actual screenshots, `media-review-runbook.md`, `publish-and-rollback.md`, `repo-discovery.md`, `acceptance-results.md`, `scheduling-adr.md` (if needed), `analytics-contract.md`, `full-capability-completion.md`. Update as-built architecture diagram only after implementation evidence (differentiate as-built from planned views). Add capability ownership matrix to existing docs, not a parallel architecture truth. Track migration IDs, actual field/API mapping and config names in repo, not secret values.

### 17.4 Full lifecycle acceptance (ST-14)

| ID     | Scenario                                                                                                                                                                                                                                                                                                                                  |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ST-A01 | Create campaign A with real local/staging catalogue; upload 12 cutouts, one invalid alpha and one protection error; retry only failed files; approve exact revisions; preview both viewports; publish. Verify active sharpness, protected URLs, real cart and checkout.                                                                   |
| ST-A02 | Duplicate A to B with fresh keys, replace selected shared images without changing A; edit and preview without replacing live snapshot. Link new Medusa collection or mixed products; verify old prices are not copied.                                                                                                                    |
| ST-A03 | If scheduling/embargo gates pass: prepare B privately, verify anonymous denied, schedule pinned revision, restart runner, reject stale edit/cancel race, publish once at authorized time; verify no private original leak. If blocked, record evidence and prove manual non-confidential fallback instead, not a passing scheduling test. |
| ST-A04 | Feature B using existing page placement; archive A without deleting media/products; restore A without auto feature; unpublish B; verify all locale routes, block references, cache and sitemap.                                                                                                                                           |
| ST-A05 | Confirm preset version does not alter A; if analytics approved, exercise consent/no-consent, known view/cart metrics, order dedupe when attribution verified; N/A when not measured.                                                                                                                                                      |
| ST-A06 | Simulate protection failure, Medusa timeout, invalidation failure, restart, disabled flags and rollback. Verify existing PDP/checkout, no clean fallback, no unpublished leak, no destructive data loss.                                                                                                                                  |

## 18. Rollout, migration và rollback

AS-BUILT: `scripts/deploy.sh release store` build standalone image chung storefront/Payload, chuyển SSH sang droplet STORE; hiện `store.Dockerfile` stage migrate kết nối DB CMS thật trong lúc build (R-17). Image protection deploy riêng `scripts/deploy.sh image-protection`, imgproxy qua `imgproxy`, `NEXT_PUBLIC_IMGPROXY_URL` build-time. `deploy.sh backup` chỉ pg_dump hai DB thủ công; không backup originals/MinIO. Không xác nhận đã bật R2/protection hay bản vá access ngoài thực tế.

1. Feature gate đề xuất `RUNWAY_ENABLED=false` server env mặc định; route/block hidden hoặc fallback khi off, không đăng sitemap. Gate chỉ presentation/public access theo policy; collection admin có thể chuẩn bị draft. Nếu dùng env build-time cần ghi rõ release để toggle, ưu tiên runtime flag đọc server đúng cách. Không expose admin preview khi off ngoài auth.
2. Migration additive: unified Lookbooks + version tables + block relationship + implemented Studio review/schedule metadata; generate theo repo convention, review SQL không drop/rename dữ liệu hiện có, test up/down trên DB disposable và app cũ chạy với schema mở rộng. **Không chạy build/release production để thử migration**. Tách migration khỏi Docker build trước release feature hoặc có quy trình release riêng được chủ dự án duyệt để tránh side effect R-17. Không tự chạy `payload migrate` trên DB thật.
3. Backup trước thay đổi: CMS DB + object storage public derivatives và private originals, off-host, kiểm restore staging. Backup hiện có không đủ. Chỉ vận hành có quyền mới dùng deploy commands; không in secret. Kiểm access fixes R-01/R-02 và R-21 đã có hiệu lực, ảnh protected/alpha/permission; nếu không, stop public launch.
4. Staging/local: build với flag off, migrate riêng, test smoke storefront, bật flag, seed lookbook bằng fixture/ảnh được phép; chạy RW-01..14 và các LS/ST acceptance tương ứng. Thử cả core và các phase đủ điều kiện; tạo backup/rollback checklist, ghi release SHA/schema version, image config. Kiểm `/health` hoặc health check đúng repo, CMS admin, media URL, cart flow. Không dùng `ALLOW_LOCAL_URLS` hay `SKIP_IMG_CHECK` để bỏ qua lỗi thật.
5. Production sau phê duyệt: release store theo deploy script hiện hữu đã review. Không cần release backend nếu chỉ feature UI/schema; nếu alpha engine/imgproxy patch cần release backend riêng, health/benchmark trước. Publish một campaign thử với flag được duyệt, quan sát lỗi và tải, rồi mới đưa link vào homepage/navigation. Owner kiểm images, cache, pricing, checkout. Không giả định k8s là môi trường hiện tại; không thêm manifest nếu không cần.
6. Rollback: tắt flag/hide block, unpublish campaign, purge cache liên quan; nếu lỗi app thì rollback image store bằng flow hiện hữu (xác minh cú pháp `deploy.sh rollback`), không down migration phá dữ liệu khi image cũ vẫn tương thích. Chỉ restore DB/storage theo incident runbook và approval nếu thực sự cần. Giữ assets và draft. Rollback backend chỉ nếu PR backend liên quan. Báo thời điểm, SHA, nguyên nhân và kết quả smoke.

## 19. Repository integration and engineering plan (v2.0)

Additional proposed paths; actual source conventions prevail. Combine the Runway paths in §4.2 with Studio orchestration, no wholesale rename, avoid generic plugin framework until second reuse case exists.

```text
apps/store/src/
  collections/Lookbooks.ts                  # extend existing/proposed core schema
  modules/lookbook-studio/
    contracts.ts                            # admin DTOs, issue codes, operation input
    server/readiness.ts                     # common publish validator, server-only
    server/duplicate.ts                     # draft cloning
    server/media-review.ts                  # exact revision/policy review
    server/publication.ts                   # shared native publish integration
    server/cache-invalidation.ts            # dependency invalidation reuse
    admin/Library.tsx                       # only if native list insufficient
    admin/Composer.tsx                      # reuse Payload native fields where possible
    admin/MediaReview.tsx
    admin/PublishChecklist.tsx
    analytics/adapter.ts                    # typed interface + no-op
    scheduling/                             # P1, only after runner ADR
    __tests__/
  modules/runway/                           # unchanged presentation boundary
  blocks/RunwayLookbook/                    # reference only, no duplicate content
  migrations/                               # additive CMS migration
  ...existing Pages/Media/Products hooks    # integrate with actual access policy
 e2e/storefront/                            # extend existing tests
 docs/lookbook-studio/                      # editor/operator/runbook/ADR/QA
```

### 19.1 Unified PR sequencing — one backlog, no duplicated core/extension work

| PR    | Dependency | Scope                                                                                                                                                                        | Required evidence                                                                                                                                      |
| ----- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ST-00 | —          | One repository discovery: versions, existing work, baseline tests, media alpha/access/storage, CMS revisions, SDK/cart, native jobs, analytics/consent, deployment, capacity | `repo-discovery.md`, mapping, risk delta, full DAG and ADR list; no prod mutation                                                                      |
| ST-01 | ST-00      | Shared contracts, Lookbooks schema and versions, admin access, additive migrations, season/campaign metadata, library/duplicate                                              | local DB migration + native access/draft/duplicate tests; private by default                                                                           |
| ST-02 | ST-00,01   | Existing media pipeline, bulk upload, review, immutable derivative IDs, alpha/quality, private staging boundary design                                                       | watermark/alpha tests; negative original access; bounded upload, review revision and embargo storage decision; split engine/imgproxy patches if needed |
| ST-03 | ST-01,02   | Look Composer, common readiness validator, publish gate across all mutation paths, preview, cache invalidation                                                               | stale/conflict/access tests, published snapshot isolation, exact asset revision                                                                        |
| ST-04 | ST-01,02   | Server-only read model, region-aware Medusa, SSR/static route, block/SEO/i18n                                                                                                | DTO, public/preview/cache, locale, price/availability tests                                                                                            |
| ST-05 | ST-04      | Runway presentation engine, gestures, responsive UI, accessible fallback                                                                                                     | pure motion tests, screenshots desktop/mobile, reduced motion, no hardcoded demo assets                                                                |
| ST-06 | ST-04,05   | Real variant selection and existing cart integration, no fake wishlist                                                                                                       | guest/auth cart and checkout regression, failed/unknown mutation outcomes                                                                              |
| ST-07 | ST-03–06   | Core integrated CI, quality/perf/security, operator guide, staging core checkpoint                                                                                           | RW-01..14 + LS-A01..12; feature remains off if launch blockers                                                                                         |
| ST-08 | ST-03,04   | Active/archive index, featured placement reuse, references and locale cache                                                                                                  | LS-A13..14, no duplicate placement source                                                                                                              |
| ST-09 | ST-02,03   | Confidential staging/delivery and release/recovery integration, storage permission/backup                                                                                    | LS-A16 + crash/cancel/reuse tests; block strict embargo if access boundary unproven                                                                    |
| ST-10 | ST-03,09   | Durable scheduled publication, pinned revision, cancel/retry/runner health                                                                                                   | LS-A15; verified existing runner or blocked with ADR; no timer hack                                                                                    |
| ST-11 | ST-02,09   | Automatic cutout evaluation and integration if verified; private processing before watermark                                                                                 | LS-A17 garment fixtures + privacy/capacity; manual remains supported                                                                                   |
| ST-12 | ST-04,06   | Real consent-aware analytics adapter/reports; optional verified order attribution                                                                                            | LS-A18, deterministic metrics, no mock data; provider/consent gaps documented                                                                          |
| ST-13 | ST-05,06   | Versioned presentation presets; multi-item cart when contract verified                                                                                                       | LS-A19, old revision visual stability, explicit per-item outcomes, cart regression                                                                     |
| ST-14 | ST-07–13   | Full capability integration acceptance, end-to-end editor workflow, staging deploy and recovery, documentation/as-built update                                               | all applicable RW/LS tests + full lifecycle scenario; final completion matrix and unresolved gates                                                     |

Independent PRs may run in parallel after dependencies are satisfied; coordinate schema/contracts and avoid overlapping changes. A core checkpoint is not final delivery. Do not stop the program at ST-07; continue ST-08–14 without new generic phase approval. Only stop the affected feature when an actual technical/security/authorization dependency is missing. No production rollout until explicit operator approval. PR IDs are implementation steps; RW-01..14 and LS-A01..19 are retained **test IDs only** (not PRs).

Proposed runtime flags: preserve `RUNWAY_ENABLED`, optionally `LOOKBOOK_STUDIO_ENABLED` for coordinated capability rollout and `LOOKBOOK_SCHEDULING_ENABLED`, `LOOKBOOK_ANALYTICS_ENABLED`, `LOOKBOOK_CUTOUT_ENABLED`, `LOOKBOOK_PRESETS_ENABLED` for independent gates; avoid redundant conflicting flags. Define effective precedence in discovery: disabled public capability denies route/block regardless of optional flags, admin access always independently authorized. Preserve already released working features. New public capability default off; turn on only in controlled local/staging after relevant gate. Do not add unused flags. Scheduling disabled must pause/cancel safely; no automatic replay. No type suppression or production mutations.

### 19.2 Definition of Done and progress evidence

One report lists each ST PR, actual commit/file mapping, tests with exact command/output, screenshots/traces, migration and flag changes, quality/security results, failure recovery, owner and blocker. Status per capability: `verified-existing`, `implemented-tested`, `blocked`, `not-started`; no blanket completion when anything mandatory is blocked. Optional provider-dependent functions must have a real verified implementation or explicit gap and manual fallback. A non-developer must create, duplicate, review, compose, preview, publish, feature, archive and restore campaigns without code/deploy; demonstrate scheduled confidential release if its gate passes. Real products/variants/cart/checkout must work; no prototype image, fake KPI, clean original or unreviewed derivative. Run a second collection launch and preserve the first published snapshot, old orders and existing site behavior. Complete all deliverables and update architecture only from verified evidence.

## 20. Source traceability & decisions pending verification

| Nguồn                                    | Căn cứ                                                       |
| ---------------------------------------- | ------------------------------------------------------------ |
| `architecture-live.html` L138, L163      | commit/date; as-built scope                                  |
| L175–205, L222–255                       | access, cache, CI, sync, backup, build, protection risks     |
| L279–305, L326–345                       | store/CMS/Medusa versions, local API, SDK, media and network |
| L381                                     | Medusa commerce ownership (ADR-001)                          |
| L478–485, L499–512                       | checkout, MTS/MTO unchanged                                  |
| L550–567                                 | image protection and public derivative flow                  |
| L590–635, L701                           | production deploy, capacity, test coverage                   |
| `bibae-runway-lookbook.html` JS + README | reference depth stops, interaction and demo limitations      |

Chưa kiểm repository thật hoặc production: field Medusa ID trong Payload Products, existing block/preview and wishlist, exact SDK filters/price semantics, cart API, actual alpha behavior/quality presets, image protection deploy/status, current access patches, runtime flag behavior và migration process. Các mục này phải được xác minh ở ST-00, không phải claim đã hoàn thành. Giới hạn 24 looks/6 product refs, schema Lookbooks, URL path, motion preset, feature flag và performance budgets là đề xuất của tài liệu; có thể hiệu chỉnh theo repo, giữ invariant về bảo mật, dữ liệu commerce và chất lượng ảnh.

## 21. Coding agent handoff — single authoritative prompt

```text
Implement BiBae Lookbook Studio in the actual FECS monorepo using only
BiBae_Lookbook_Studio_Master_Spec_v2.0.md as the authoritative specification.
Use architecture-live.html (commit 362cf4c) as supplied as-built baseline,
not evidence of current deployment. Use the prototype HTML/ZIP only for
layout and motion. Do not implement v1.0 then implement v1.1 again.

Start ST-00: inspect AGENTS.md, current branch, actual source, lockfiles,
Payload drafts/versions/access/Media, immutable derivative and alpha pipeline,
Medusa product/collection/region/cart mapping, cache/placements, native jobs,
analytics/consent, tests and deployment. Write one repo-discovery.md and
full dependency plan. Reuse verified existing work; never invent repo APIs.

Implement ST-01 through ST-14 as one program, in dependency order. P0, P1,
and P2 are checkpoints, not separate future releases. Do not stop after the
Runway or Core Studio checkpoint; continue remaining independent tasks.
Implement Library, duplicate, bulk media upload, protected image review,
Composer, validated publish, SSR/Runway, real commerce, archive, featured
placements, confidential staging and scheduled publishing; implement verified
cutout, consent-aware analytics/reporting, versioned presets, and safe
multi-item shopping where actual contracts and approved providers permit.
If a prerequisite is absent, report exact blocker and keep affected feature
off; deliver safe manual fallback and continue other work. No fake integrations.

Keep Payload editorial ownership, Medusa commerce ownership, one Media and
Image Protection pipeline, private originals, actual burned-in watermark,
alpha and foreground detail, immutable approved derivative revisions. Do not
expose embargoed derivatives before authorized release or claim confidentiality
without a tested storage/delivery gate. Shared publish guard across all entry
points; exact revisions; no stale approval or fake sale attribution.
No separate app, database, auth, commerce system, event bus or duplicated
watermark. Do not change ERP/MTO/MTS/payments or unrelated workflows. No
unapproved dependency/vendor, external original transfer or infrastructure
purchase. No TypeScript error suppression. Preserve working features.

Local/staging only: never mutate production, publish live content or run
production migration without explicit operator approval. Verify access,
protection, backups, restore, CI, migration isolation and rollback. Every PR
must report actual paths/commits, exact test results, visual/asset QA evidence,
flags/migrations, security, known gaps, recovery. Execute RW-01..14,
LS-A01..19 and ST-A01..06 where applicable; report blocked cases separately.
Finish with full capability completion matrix, editor guide in Vietnamese,
operator runbooks, staging release checklist and verified as-built updates.
Never claim a feature or test passed without evidence.
```

### 21.1 Decisions, source provenance and outstanding verification

| Decision                                                                 | Status                                                                                  |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Studio capability with Runway Engine inside `apps/store`                 | direction agreed; implementation not verified                                           |
| Single full-scope delivery program ST-00..14                             | consolidation decision for v2.0; incremental PRs, no duplicated migration or collection |
| Retain native CMS and commerce boundaries                                | grounded in supplied architecture; actual mappings require discovery                    |
| Image protection and private original, immutable approval                | mandatory; actual alpha/protection deployment not verified                              |
| Private staging and exact scheduled revision                             | proposed safe contract; strict embargo requires real delivery enforcement               |
| Background removal, analytics, order attribution and multi-item shopping | conditional on verified providers/contracts and authorization; never fake results       |
| Proposed new fields/limits/thresholds/permissions                        | not measured or verified repo contracts                                                 |

Sources consolidated: `BiBae_Runway_Lookbook_Integration_Spec_v1.0.md` and `BiBae_Lookbook_Studio_Integration_Spec_v1.1.md` (both inspected), supplied architecture-live.html and prototype reference. Earlier specs are superseded; only this document is normative for new work. The actual repository, deployed configuration and runtime tests were not accessed/run in this revision. This document is a technical implementation specification, not proof of implementation.
