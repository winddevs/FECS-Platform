# BiBae Runway Lookbook — Integration & Implementation Specification

**Version:** 1.0 | **Ngày:** 06/12/2026 | **Trạng thái:** Proposed — sẵn sàng giao coding agent khảo sát và triển khai

**Baseline:** FECS as-built commit `362cf4c`, theo `architecture-live.html` do chủ dự án cung cấp. **Reference prototype:** `bibae-runway-lookbook.html` / `bibae-runway-lookbook.zip`; ý tưởng tương tác: https://motionsites.ai/?prompt=vell-lookbook.

Tài liệu phân biệt **AS-BUILT** (theo sơ đồ được cung cấp, không phải kiểm chứng production trực tiếp) và **PROPOSED** (hợp đồng tính năng mới). Tên file/field mới, giới hạn và ngân sách hiệu năng dưới đây là quyết định thiết kế đề xuất. Coding agent phải kiểm tra repository thực tế trước khi sửa. Không giả định có sẵn collection Lookbooks, wishlist API, API cắt nền hay cart batch atomic. Prototype chỉ là tham chiếu UI; không phải production code.

## 1. Mục tiêu và phạm vi

BiBae Runway là một loại nội dung thương mại tương tác (shoppable editorial experience): khách lướt qua các look theo chiều sâu, xem từng sản phẩm phối đồ, chọn biến thể và mua qua giỏ hàng FECS hiện hữu. Nhân viên CMS có thể tạo nhiều lookbook theo bộ sưu tập, chỉnh thứ tự, ảnh, nội dung, xuất bản và cập nhật mà không cần sửa code hoặc release storefront.

### 1.1 MVP bắt buộc

- Một collection Lookbooks quản lý editorial, bản nháp, phiên bản và xuất bản; mỗi look gồm ảnh full-body và 0–6 sản phẩm tham chiếu (0 chỉ dành cho look editorial có chủ ý).
- Trang lookbook độc lập theo locale/country; block dùng lại cho CMS Pages; UI fallback HTML tĩnh có nội dung và link sản phẩm.
- Runway depth motion, drag/swipe, wheel có kiểm soát, nút prev/next, keyboard, số look và product rail cùng một nguồn state. Infinite loop khi đủ look; không tự chạy khi mặc định.
- Shop the Look: xem sản phẩm, chọn size/màu, giá/tình trạng bán thật từ Medusa, thêm từng variant qua cart hiện hành. Mua cả look ở giai đoạn sau.
- Hỗ trợ vi/en storefront; nội dung CMS dùng localization sẵn có. Không hardcode USD, giá, handle, SKU, số look bắt đầu 15 hoặc số sản phẩm/look là 2 như prototype.
- Media được bảo vệ, chất lượng cao, tách nền thực sự, không làm lộ original; kiểm tra trên Safari iOS, Android và desktop.

### 1.2 Không thuộc MVP

Không thêm backend thương mại, service Runway, DB mới, Kafka, queue mới, Three.js/WebGL, iframe nhúng demo, hệ thống auth/cart/wishlist mới hoặc thay checkout. Không clone thương hiệu/ảnh Maison Vell vào production. Không thay đổi ERP, MTO/MTS, FG, payOS, J&T hay event catalogue. Không tự động tách nền nếu chưa có công cụ và hợp đồng kiểm chứng; editor upload cutout đã chuẩn bị. Không tự ý sửa toàn bộ nợ kỹ thuật hiện hữu.

## 2. Architecture decision — ADR-RWY-001

**AS-BUILT:** `apps/store` chứa Next.js 16.3.0-canary.95, React 19.2 và Payload CMS 3.86 nhúng trong cùng app. `apps/medusa` là Medusa 2.18, sở hữu catalogue, region, giá, inventory, cart/order. Hai DB PostgreSQL `cms` và `medusa` tách biệt. Storefront gọi Payload Local API và Medusa JS SDK phía server. Production được tài liệu hóa là hai DigitalOcean droplet, Cloudflare/nginx ở biên; ảnh đi qua imgproxy nếu cấu hình.

**PROPOSED:** Runway là feature module trong `apps/store`; animation engine là thư viện TS thuần bên trong feature, client component chỉ phụ trách trình diễn và input. Server component đọc CMS, hydrate commerce theo region và render SSR. Payload quản lý editorial, Medusa vẫn là commerce source of truth. Không phụ thuộc vào kết nối trực tiếp DB Medusa hoặc Payload REST từ client.

```mermaid
flowchart TD
  E[Editor - Payload Admin] --> L[Lookbooks collection / Pages block]
  E --> M[Media collection]
  M --> P[Image Protection Engine - private]
  P --> O[Original private]
  P --> D[Public protected derivative]
  L --> S[Next.js Server Component - apps/store]
  S --> L
  S -->|Existing SDK - region context| C[Medusa Store API]
  D --> I[imgproxy / Cloudflare]
  S --> R[Runway Client Island + SSR fallback]
  I --> R
  R -->|Existing validated cart action| S
  C --> K[Existing cart and checkout]
```

| Dữ liệu                                                                  | Chủ sở hữu                      | Quy tắc                                  |
| ------------------------------------------------------------------------ | ------------------------------- | ---------------------------------------- |
| Lookbook, thứ tự look, caption, campaign                                 | Payload CMS                     | Editorial only                           |
| Media, alt, derivative, protection manifest                              | Payload Media + existing engine | Public chỉ derivative đã duyệt           |
| Product/variant ID, price, currency, availability, sales channel, region | Medusa                          | Không sao chép làm nguồn sự thật vào CMS |
| Cart, auth, order, payment, MTO/MTS                                      | Medusa + storefront hiện hữu    | Không tạo state commerce thứ hai         |
| Position, active look, animation, selection                              | Client Runway                   | Ephemeral, không persist frame           |

## 3. Repository mapping và preflight

### 3.1 Điểm tích hợp được sơ đồ xác nhận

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
| `apps/medusa/src/links/product-payload.ts`                    | Liên kết product–Payload; chỉ khảo sát, không thay đổi MVP             |
| `e2e/storefront`, `.github/workflows/ci.yml`                  | Tests và CI                                                            |
| `infra/docker/store.Dockerfile`, `scripts/deploy.sh`          | Build/release                                                          |

### 3.2 Cấu trúc đề xuất (điều chỉnh theo convention repo)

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

## 4. CMS content model — Lookbooks

Collection slug đề xuất: `lookbooks`; draft/version dùng convention Payload đang có. `id` nội bộ của look dùng stable row id (hoặc field riêng nếu row id không phù hợp), không dùng index làm khóa. Chỉ một canonical route cho mỗi slug, slug không đổi theo locale trong MVP. Slug uniqueness kiểm bằng DB/config hiện hành; không đè CMS catch-all route.

| Field                     | Kiểu                         | Quy tắc                                                                         |
| ------------------------- | ---------------------------- | ------------------------------------------------------------------------------- |
| title                     | localized text               | required                                                                        |
| slug                      | text unique                  | required, lowercase URL-safe                                                    |
| description               | localized textarea/rich text | editorial, render qua renderer an toàn                                          |
| cover                     | upload → Media               | required, ảnh public đã duyệt                                                   |
| collectionRef             | optional relationship/ID     | chỉ thêm nếu mapping hiện hữu rõ; không bắt buộc                                |
| looks                     | array                        | 1–24, 3–12 khuyến nghị                                                          |
| looks[].lookKey           | stable ID                    | unique trong document; không đổi khi reorder                                    |
| looks[].title, caption    | localized text               | required title, caption optional                                                |
| looks[].modelImage        | upload → Media               | required, transparent full-body                                                 |
| looks[].alt               | localized text               | required, mô tả outfit                                                          |
| looks[].products          | array                        | 0–6, thứ tự biên tập                                                            |
| products[].product        | relationship → Products      | required, resolve Medusa ID server-side                                         |
| products[].variantHint    | optional text                | Medusa variant ID, chỉ là gợi ý, xác thực thuộc product                         |
| products[].editorialImage | optional upload → Media      | ảnh override đã bảo vệ; không override giá                                      |
| theme                     | select                       | `studio-light` / `studio-dark`; không cho arbitrary CSS/JS                      |
| presentation              | group                        | loop boolean default true; motion preset `runway-v1`; autoplay không hỗ trợ MVP |
| seo                       | group/plugin hiện hữu        | title/description/OG theo convention                                            |
| _status                   | Payload drafts               | draft / published                                                               |

Không thêm trạng thái published riêng cạnh `_status`. Draft có thể thiếu dữ liệu (theo khả năng validation drafts của repo); publish phải kiểm đủ title/slug/alt/asset, key không trùng, product ref hợp lệ, variant hint đúng product, giới hạn counts. Nếu Medusa timeout không được coi là product hợp lệ: giữ draft, báo editor thử lại. Một product tạm hết hàng vẫn được publish nhưng phải hiển thị đúng trạng thái commerce. Với look không bán hàng, editor phải đánh dấu editorial-only (field boolean đề xuất) và không có CTA mua.

### Access và phiên bản

- Dùng access helper/role đã có. Theo sơ đồ, role CMS admin/public là riêng với ERP RBAC; không tự thêm 15 ERP roles vào Payload. Admin được create/update/delete/publish. Public chỉ đọc published, không đọc phiên bản nháp, manifest nội bộ hoặc private object key.
- Payload Local API mặc định có thể bypass access; explicit `overrideAccess: false` với public read, filter `_status=published`, select allowlist và depth giới hạn. Preview riêng có auth CMS, `no-store`, `noindex`; không bật preview chỉ bằng query param.
- Public REST/GraphQL phải kiểm access giống Local API. Nếu raw collection relationship làm lộ field private, giới hạn field access/read hoặc chỉ cung cấp public DTO qua server; agent phải test toàn bộ bề mặt, không chỉ UI.
- Hook publish/unpublish/delete/change slug/media: invalidate cache tag/paths; giữ phiên bản theo policy CMS. Không hard-delete media đang được dùng. Unpublish không xóa product. Khi product/media bị xóa ngoài CMS, storefront degrade an toàn và báo editor, không crash.

### CMS Block và quy trình editor

Block `runwayLookbook` gồm relationship `lookbook`, presentation `full`/`embedded` và CTA xem toàn bộ (localized optional). Không duplicate looks vào Pages. Full page có header/footer storefront; embedded block scoped CSS, không scroll hijack. Editor vào `/admin`, menu “Lookbook trình diễn”, tạo draft, nhập title/slug, upload Media đã bảo vệ, thêm/reorder looks, chọn product từ catalogue mirror, preview desktop/mobile và publish. Preview cần thể hiện trạng thái ảnh và liên kết chưa hợp lệ. Dùng translation admin hiện có. Header/Footer hoặc page builder có thể đặt link đến lookbook; không sửa cấu trúc navigation toàn site bắt buộc.

## 5. Read model và API contract

### 5.1 Route

- `/{locale}/{countryCode}/lookbooks/{slug}`: SSR, country/region lấy từ hệ thống hiện hữu (ví dụ `/vi/vn/lookbooks/atelier-01`). Không tạo subdomain mới.
- Không bắt buộc tạo `/api/lookbooks` custom. Payload đã cung cấp Local/REST API; browser nhận DTO serialize từ server component. Nếu cần refresh commerce, ưu tiên query/action sẵn có; endpoint mới chỉ khi có lý do, same-origin, validate locale/country/IDs, giới hạn batch, không expose secrets.
- Một request resolve CMS + region, dedupe product IDs, batched Medusa SDK fetch với fields tường minh (kiểm API thật hỗ trợ filter IDs/region và phân trang). Không N+1 theo look; cap 24×6 refs. Không đọc cả catalogue; nếu SDK giới hạn batch thì chia bounded batches (đề xuất tối đa 50 IDs/request, concurrency 2–3). Product relationship CMS có thể bị stale theo R-08; lấy ID thật từ mapping đã kiểm, không dùng CMS ID như Medusa ID.

### 5.2 DTO đề xuất (không phải kiểu Payload generated)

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

DTO builder server-only; không serialize Payload full document, manifest, original storage keys, admin token, cart/customer JWT. Giá dùng formatter hiện có dựa trên calculated price Medusa, không tự nhân/chia 100 hoặc hardcode USD/VND. Sản phẩm không thuộc sales channel/region hoặc không còn public: không hiển thị card mua, giữ editorial. Medusa lỗi: giữ runway và link editorial, giá không hiện số giả, CTA disable với thông báo thử lại. Availability không suy từ FG DB; dùng logic storefront hiện hữu (bao gồm backorder/MTO). `unknown` không mặc định thành available.

### 5.3 Cart integration

Tái sử dụng product options, add-to-cart server action trong `lib/data/cart.ts` hoặc abstraction thực tế. Client gửi variant ID, quantity và context cần thiết; server xác thực, tự lấy region/cart/customer từ cookie hiện hữu. Không tin giá/tồn/region do client khai. Cart UI, mini-cart, cache revalidation, badge và checkout dùng chung state FECS. Nếu chưa chọn size/màu, mở panel chọn variant; không tự chọn size đầu tiên. Chỉ báo thành công sau khi cart API thành công. Pending disable double-click, xử lý lỗi hết hàng/region mismatch/timeout, giữ focus. Không retry tự động khi mutation outcome chưa biết; refresh cart trước khi thử lại. Guest cart phải hoạt động theo luồng hiện hữu. Không thêm wishlist giả: chỉ nối wishlist thật nếu repo có, nếu không ẩn nút.

MVP thêm từng món, không có 'Add all' giả atomic. Phase 2 nếu mua cả look, dùng batch API đã xác minh hoặc trả kết quả từng item rõ ràng; không báo đã mua cả look khi chỉ một phần thành công. Giữ nguyên checkout COD/payOS và ERP workflow sau order. Không thêm event nghiệp vụ vào outbox cho hover/look view.

## 6. Motion design và UI engineering

Prototype có 6 model, 12 card, position float, depth stops, `requestAnimationFrame`, drag/wheel/keyboard và sprite crop. Dùng lại nguyên lý, không copy code thao tác DOM global, URL ảnh ngoài, mock cart, inline SVG placeholder hoặc giả định 2 card/look vào React production.

### 6.1 Layout

Desktop: editorial header, stage chiếm ~75–80% chiều ngang vùng nội dung, rail ~20–25%, số look / prev / next rõ ràng. Stage giữ aspect/height ổn định (dvh có fallback), không che navbar hoặc footer. Người mẫu active ở foreground bên phải, các model sau lùi về vanishing point bên trái. Hiệu ứng shadow nhẹ, nền trung tính, không làm biến màu vải. Mobile: stage phía trên, rail ngang bên dưới, điều khiển touch có vùng chạm >=44px, không overflow ngang ngoài rail; full-body ưu tiên nhìn rõ gấu và giày, sử dụng `object-fit: contain`. Breakpoint 820px từ demo là điểm bắt đầu, chỉnh theo design system thực tế.

### 6.2 Depth algorithm (reference values từ prototype)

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

### 6.3 Interaction state machine

`idle → dragging/wheeling → settling → idle`; reduced motion nhảy trực tiếp theo step. Pointer capture sau khi xác định horizontal gesture; bỏ qua button/link/input; `pointercancel`, lost capture, blur, route unmount đều cleanup. Drag khoảng 20% stage width (tối thiểu 150px) mỗi look như demo; tinh chỉnh theo UX. Wheel chỉ capture khi stage được kích hoạt/focus và user chủ động dùng; không trap page scroll, không bắt Ctrl+wheel zoom; embedded ưu tiên scroll trang và horizontal touch (`touch-action: pan-y`). Prev/next và arrow keys khi focus stage; Escape đóng drawer, trả focus về trigger. Không chặn Tab. Không animate liên tục khi idle, tab hidden hoặc offscreen. ResizeObserver, IntersectionObserver và media-query listener cleanup đầy đủ, không phụ thuộc global window ở SSR.

React: state semantic chỉ update khi active/settled/selection thay đổi; frame loop cập nhật style trên refs/CSS vars, không setState 60 lần/s. `translate3d/scale`, hạn chế layer/filter và `will-change` chỉ khi cần. Không tạo N×N DOM model; tối đa 6 lớp đang trình diễn trên desktop, 3–4 mobile, recycle keys có kiểm soát. Preload/decode active và next, mount/lazy load các look còn lại. Không tạo canvas/WebGL nếu CSS đủ. Tôn trọng `prefers-reduced-motion` khi thay đổi live; nút giảm motion nếu design system có. SR announcement chỉ khi settle, không đọc mỗi frame. Ảnh background decorative aria-hidden; nội dung look active có alt/caption và product list. Drawer/dialog focus trap theo component hiện hữu.

## 7. Media pipeline — bảo toàn chất lượng ảnh thời trang

### 7.1 Tái sử dụng hạ tầng đang có

AS-BUILT: `protectMediaBeforeChange` gọi `POST /v1/protect` cho original và từng size, nhận PNG + `X-BIBAE-Manifest`, `X-BIBAE-Manifest-Id`, đọc full manifest và ghi `Media.protectionStatus`, `Media.protectionManifest`. Engine có `editorial|ecommerce|social`, dùng ImageSorcery detector chọn vùng tránh. Original private `cms/originals`, public derivative `cms/media` khi protection bật. R2 cần `S3_ORIGINALS_BUCKET` riêng không public. imgproxy v4.0.17 có 14 preset, max width 2048, chỉ đọc prefix public; master engine max 2048px theo sơ đồ deploy. Không mặc định engine đã deploy. ImageSorcery hiện dùng để detector vùng đặt logo; sơ đồ không xác nhận có endpoint tự cắt nền.

PROPOSED flow:

```text
Licensed original (private)
  -> approved full-body transparent cutout (private working master)
  -> existing media protection hook, profile editorial (nếu cấu hình phù hợp)
  -> protected transparent derivative + manifest (public approved only)
  -> imgproxy / Cloudflare / responsive srcset
  -> active model sharp; rear depth blur by CSS only
```

Không dùng sprite sheet 960px như prototype; mỗi model là asset riêng. Nếu cutout do editor chuẩn bị trước upload, file đó là original của Media record và lưu private; ảnh RAW/studio ban đầu vẫn được giữ theo quy trình studio, không upload trực tiếp vào public bucket. Không tách nền sau watermark: có thể xóa dấu, làm sai provenance. Không dùng CSS mask để giả transparency, không chuyển thành JPEG. Agent kiểm tra engine xử lý alpha ở decode/composite/encode, watermark blend premultiplied alpha, resize và imgproxy output WebP có giữ alpha thật hay không. Nếu chưa hỗ trợ, phải có patch nhỏ tách PR, unit test alpha + pixel diff, trước khi bật production. Không bypass engine bằng URL clean hoặc SVG nhúng base64.

### 7.2 Asset quality contract (mục tiêu đề xuất)

- Full body nguyên vẹn, không crop đầu/giày/gấu, biên tóc và vải mỏng sạch, không halo trắng/đen; canvas có margin an toàn, chân căn nhất quán. Chuẩn hóa aspect/canvas theo bộ ảnh; lưu width/height thực. Master đầu vào đề xuất 2048–3200px chiều dài lớn nhất, PNG RGBA 8-bit sRGB hoặc WebP lossless được engine hỗ trợ. Giữ nguyên file clean private; engine hiện giới hạn master 2048px, không hứa public 3200px. Chỉ nâng giới hạn sau benchmark riêng và phê duyệt hạ tầng.
- Derivative active có đủ pixel theo kích thước hiển thị × DPR, không upscale từ ảnh nhỏ; nếu bị giới hạn 2048 hoặc master thấp hơn thì giảm kích thước hiển thị/ghi nhận giới hạn, không giả độ nét. Các lớp xa chọn preset nhỏ hơn. Kiểm tra chiều rộng và chiều cao thực (ảnh dọc có thể bị giới hạn theo chiều dài lớn nhất). Không tự tạo width ngoài `IMGPROXY_WIDTHS`. Nếu build thiếu `NEXT_PUBLIC_IMGPROXY_URL`, chỉ dùng Next image optimization hoặc public derivative đã duyệt và đã kiểm alpha. Không fallback private original.
- Ưu tiên protected PNG master hoặc WebP lossless/near-lossless nếu pipeline cho phép. WebP delivery đề xuất quality 85–92 cho active; không giả định preset hiện tại dùng mức này, kiểm config và benchmark. Mục tiêu không nén lặp lossy, chỉ encode phân phối từ master đã bảo vệ; tránh sharpen quá mức, thay đổi hue, gamma, texture. Không tự thêm preset thứ 15 nếu chưa thống nhất nginx/helper/cache.
- Watermark editorial: dùng cấu hình logo của engine, chữ mảnh ~5–8% chiều ngang, opacity 25–35%, cách mép an toàn khoảng 3–5% là điểm khởi đầu; trên ảnh transparent phải đặt vào vùng pixel nhìn thấy và tránh chi tiết trang phục, mặt, tay, phụ kiện. Không đặt trên vùng alpha=0 rồi coi là đã bảo vệ; không để CSS crop che watermark. Nếu không có vùng an toàn, `manual_review`; editor thay asset/cấu hình trong quy trình có audit, không tự bỏ watermark.
- `protected` và `visible_only` chỉ được chấp nhận theo policy editorial đã duyệt; mặc định MVP chấp nhận cả hai khi có public derivative hợp lệ và watermark thật. `manual_review`, thiếu manifest/status, engine tắt, original/public key trùng hoặc chưa kiểm quyền → không publish runway mới. Nếu policy bắt buộc invisible provenance, chỉ `protected`. Không coi invisible watermark được giữ sau WebP/resize nếu chưa thử verifier thực tế. Không tự đặt status bằng client. Kiểm ngay khi render với media đang linked; nếu asset sau publish không còn đủ điều kiện thì không trả URL asset đó, degrade sang look hợp lệ hoặc fallback an toàn.
- Kiểm tra output PNG alpha nguyên vẹn ngoài vùng logo (pixel alpha diff hoặc ngưỡng đã thống nhất), composite trên trắng/đen/nền studio. Kiểm sharpness ở zoom 100%, chi tiết đường may, màu chất liệu; so protected master với cutout cùng kích thước/cùng color profile, ngoài mask watermark. Mục tiêu SSIM >=0.98 ngoài mask cho master sau watermark, >=0.96 cho WebP cùng resolution (đề xuất, không phải số đã đo); ghi kết quả và ảnh crop QA, kết hợp review trực quan; không che lỗi bằng metric toàn ảnh có nhiều transparent pixels. Kiểm provenance sau biến đổi nếu được yêu cầu.

### 7.3 Delivery và vận hành ảnh

- Không request tất cả 24 master một lúc. Active preload đúng 1 ảnh LCP khi route standalone, next prefetch khi idle; các model còn lại decode theo cửa sổ visible. Reserve geometry để tránh CLS. Card ảnh dùng rendition nhỏ, không dùng full-body master thay thumbnail. Ngân sách gợi ý active <=500 KB, next/background <=200 KB mỗi ảnh, thumbnail <=80 KB; nếu không đạt mà giảm chất lượng gây hại, report trade-off để duyệt thay vì nén phá texture.
- URL cache immutable một năm ở imgproxy; khi thay asset/version phải đổi URL theo version/key hiện hữu, không ghi đè nội dung dưới URL cũ. Kiểm Cloudflare/cache purge khi gỡ nhầm asset; unpublish CMS không đồng nghĩa thu hồi ảnh đã tải/cached. Có quy trình revoke/purge public derivative nếu cần, không xóa original private tùy tiện.
- Ngăn SSRF: build URL từ Media record và allowlisted host/prefix qua helper; không nhận arbitrary URL do browser/editor nhập; không cấp imgproxy quyền đọc originals. Cấp credential tối thiểu read-only public derivatives. Strip EXIF/PII theo pipeline đã có. Xác nhận anonymous GET tới original MinIO/R2 bị 403/404; kiểm network tab, RSC payload, JSON, REST/GraphQL, srcset/OG đều không lộ URL/key original.
- Không tăng tải engine trên request storefront: processing lúc upload/duyệt, không gọi segmentation/protection theo mỗi lượt xem. Existing backend imgproxy 2 worker, queue 50, giới hạn 512 MB, nginx 20 r/s burst 60 theo sơ đồ; tránh burst preload, thử tải đồng thời checkout. Khi pipeline lỗi, báo editor lỗi và giữ draft, không lưu/public clean để chữa tạm.

## 8. Cache, SEO và localization

- Cache editorial published theo document/slug + locale, không lưu preview. Hook invalidation cho publish/unpublish/delete, slug cũ/mới, referenced media/Pages. Đề xuất tags `runway:<id>` / `runway-slug:<slug>:<locale>` sau khi kiểm quy ước Next cacheComponents hiện tại. Hook phải chạy cả REST/Local API; không đưa cookies/headers vào shared cache scope.
- Commerce public price cache nếu tái dùng hiện hữu phải key theo region/country, currency và sales channel/publishable scope; không share dữ liệu customer/personalized. Nếu không chắc, dùng fetch không cache hoặc TTL ngắn cho commerce (đề xuất 30–60s khi phù hợp), cart authoritative tại mutation. Không dùng chung cache private cart theo lỗi R-04. Medusa product update không bắt buộc tạo event mới; TTL hoặc invalidation hiện hữu đảm bảo bounded staleness. Khi lỗi, không cache trạng thái giả ready. Đọc server-only; mutation action riêng, validate input (R-03).
- SSR title, description, look captions, links PDP, image alt; không để client animation là nguồn duy nhất của nội dung. Render server first look và static list, progressive enhancement cùng data, không duplicate accessible content khi hydrated. JS disabled/failed vẫn có ảnh protected và link PDP.
- `generateMetadata` theo helper hiện có; canonical đúng locale/country, hreflang chỉ locale thực có published content; draft 404 public, preview noindex. Sitemap thêm lookbook published theo cơ chế dựng request-time hiện hữu. OG cover public derivative; breadcrumb và `CollectionPage`/`ItemList` nếu helper phù hợp; không tự phát Product offers giả hay duplicate schema PDP. Không sửa Merchant feed chỉ vì editorial. llms.txt cập nhật nếu cần định hướng nội dung published. i18n UI vi/en; Payload hỗ trợ vi/en/fr/ar theo sơ đồ nhưng không tự thêm route storefront fr/ar; fallback theo policy hiện có.

## 9. Security, failure modes và observability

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

## 10. Performance & QA acceptance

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
| RW-14 | Perf traces và ngân sách §10; kiểm nhiều phiên runway không khiến imgproxy/Medusa ảnh hưởng checkout; rollback thử staging                             |

Unit tests cho `mod`, interpolation, N=1/2/3/6/24, negative position, wrap invisible seam, dt cap, snap, dispose RAF, DTO allowlist, duplicate keys, draft/publish and media validation. Integration dùng local CMS DB/Medusa seeded/mocked tùy test; cart E2E thật trên local/staging. Bổ sung e2e/storefront spec theo config hiện có, không đổi workspace tùy tiện. CI job mới cho storefront build + test cần giải quyết môi trường test; báo baseline errors R-06, không dựa vào `NEXT_IGNORE_TYPE_ERRORS=true` như bằng chứng typecheck pass. Chạy access script `pnpm --filter store check:access` nếu còn tồn tại, bổ sung Lookbooks test; mọi command khác lấy từ package scripts thực tế. Không test mutation production.

## 11. Rollout, migration và rollback

AS-BUILT: `scripts/deploy.sh release store` build standalone image chung storefront/Payload, chuyển SSH sang droplet STORE; hiện `store.Dockerfile` stage migrate kết nối DB CMS thật trong lúc build (R-17). Image protection deploy riêng `scripts/deploy.sh image-protection`, imgproxy qua `imgproxy`, `NEXT_PUBLIC_IMGPROXY_URL` build-time. `deploy.sh backup` chỉ pg_dump hai DB thủ công; không backup originals/MinIO. Không xác nhận đã bật R2/protection hay bản vá access ngoài thực tế.

1. Feature gate đề xuất `RUNWAY_ENABLED=false` server env mặc định; route/block hidden hoặc fallback khi off, không đăng sitemap. Gate chỉ presentation/public access theo policy; collection admin có thể chuẩn bị draft. Nếu dùng env build-time cần ghi rõ release để toggle, ưu tiên runtime flag đọc server đúng cách. Không expose admin preview khi off ngoài auth.
2. Migration additive: create Lookbooks + version tables + block relationship; generate theo repo convention, review SQL không drop/rename dữ liệu hiện có, test up/down trên DB disposable và app cũ chạy với schema mở rộng. **Không chạy build/release production để thử migration**. Tách migration khỏi Docker build trước release feature hoặc có quy trình release riêng được chủ dự án duyệt để tránh side effect R-17. Không tự chạy `payload migrate` trên DB thật.
3. Backup trước thay đổi: CMS DB + object storage public derivatives và private originals, off-host, kiểm restore staging. Backup hiện có không đủ. Chỉ vận hành có quyền mới dùng deploy commands; không in secret. Kiểm access fixes R-01/R-02 và R-21 đã có hiệu lực, ảnh protected/alpha/permission; nếu không, stop public launch.
4. Staging/local: build với flag off, migrate riêng, test smoke storefront, bật flag, seed lookbook bằng fixture/ảnh được phép; chạy RW-01..14. Tạo backup/rollback checklist, ghi release SHA/schema version, image config. Kiểm `/health` hoặc health check đúng repo, CMS admin, media URL, cart flow. Không dùng `ALLOW_LOCAL_URLS` hay `SKIP_IMG_CHECK` để bỏ qua lỗi thật.
5. Production sau phê duyệt: release store theo deploy script hiện hữu đã review. Không cần release backend nếu chỉ feature UI/schema; nếu alpha engine/imgproxy patch cần release backend riêng, health/benchmark trước. Publish một campaign thử với flag được duyệt, quan sát lỗi và tải, rồi mới đưa link vào homepage/navigation. Owner kiểm images, cache, pricing, checkout. Không giả định k8s là môi trường hiện tại; không thêm manifest nếu không cần.
6. Rollback: tắt flag/hide block, unpublish campaign, purge cache liên quan; nếu lỗi app thì rollback image store bằng flow hiện hữu (xác minh cú pháp `deploy.sh rollback`), không down migration phá dữ liệu khi image cũ vẫn tương thích. Chỉ restore DB/storage theo incident runbook và approval nếu thực sự cần. Giữ assets và draft. Rollback backend chỉ nếu PR backend liên quan. Báo thời điểm, SHA, nguyên nhân và kết quả smoke.

## 12. Implementation plan theo PR (agent execution)

| PR    | Nội dung                                                                        | Gate / Deliverable                                                                 |
| ----- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| RW-00 | Repo discovery, baseline tests, mapping product/media, kiểm deploy/config alpha | `repo-discovery.md`, risk list, paths và commands xác nhận; không ghi production   |
| RW-01 | CMS Lookbooks, access, localization, validation, migration additive             | local migration + access tests + CMS draft/publish; không public feature           |
| RW-02 | SSR route, DTO, Medusa batch read, SEO/cache, static fallback                   | local read model tests, price/region, 404/preview/cache, flag default off          |
| RW-03 | React motion engine, responsive stage/rail, keyboard/reduced motion             | visual snapshots, unit tests, no hardcoded sample data; compare reference          |
| RW-04 | Real variant selector/cart integration                                          | guest/auth cart E2E, error handling, no fake state                                 |
| RW-05 | Media gate/alpha QA; nếu engine/imgproxy cần sửa tách RW-05a                    | transparent protected asset fixtures, diff report, security access; blocker public |
| RW-06 | Pages block/admin preview, i18n, sitemap/navigation guidance                    | editor can create/update/reuse without code                                        |
| RW-07 | CI, performance, regression/security, deploy/rollback runbook                   | RW-01..14 pass hoặc documented blockers, sign-off staging                          |

RW-05 discovery phải thực hiện ngay RW-00; có thể chạy song song sau mapping nhưng không release public nếu chưa qua gate. Không gom refactor platform unrelated. Mỗi PR nêu file changes, tests run (kèm output), migration/feature flag impact, failure cases, rollback và known limitations. Không tuyên bố done chỉ vì prototype HTML chạy. Đính kèm screenshot desktop/mobile bằng ảnh BiBae được cấp phép và video interaction nếu test runner hỗ trợ.

### Definition of Done

Editor tạo ít nhất hai lookbook khác nhau không sửa code; một lookbook chứa số sản phẩm không đồng đều. Khách browse look đúng motion, chọn size/màu, thêm variant thật và đi checkout FECS; không có giá USD demo, mock wishlist/cart, URL ảnh Maison Vell hoặc clean original trong production bundle. Tất cả mandatory QA có evidence. Migration đã thử staging và không tác động production ngoài quy trình được duyệt. Feature gate và rollback được kiểm thử. Security/media blockers được xử lý hoặc feature vẫn off. Tài liệu operator, editor guide tiếng Việt và sơ đồ kiến trúc cập nhật, phân biệt implemented vs planned.

## 13. Prompt giao coding agent

```text
Implement BiBae Runway Lookbook in the FECS monorepo following
BiBae_Runway_Lookbook_Integration_Spec_v1.0.md.
Use architecture-live.html (as-built commit 362cf4c) as baseline and
bibae-runway-lookbook.html as motion/layout reference ONLY.

Start with RW-00. Read AGENTS.md, actual source and package scripts; verify
all mappings/versions/access/alpha/deploy assumptions. Write repo-discovery.md.
Implement incremental PRs RW-01 through RW-07; use real Payload and Medusa
contracts, existing region, product variant and cart flow. Keep commerce ownership
in Medusa, editorial ownership in Payload. No new backend, database, event bus,
mock commerce or production hotlinks. Use TS, React, CSS and RAF; retain SSR.
Protect original media, preserve alpha and foreground detail. Do not bypass
protection or weaken access to make the animation work. Keep feature disabled
until all release gates pass. Use local/staging only. Never run migration or
mutating deployment on production without explicit operator approval.
Do not invent field names of existing collections/APIs or silently add deps;
proposed new field names can be adapted with documented mapping. Do not silence
TypeScript errors. Do not modify unrelated ERP/MTO/payments/workflows.

For every PR: provide diff summary, test commands/results, screenshots where
relevant, known blockers and rollback. Finish with acceptance matrix RW-01..14,
performance/asset QA evidence, editor guide and staging release checklist.
If a prerequisite is missing, report it and implement safe independent work;
do not fake an integration or claim unverified tests passed.
```

## 14. Source traceability & decisions pending verification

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

Chưa kiểm repository thật hoặc production: field Medusa ID trong Payload Products, existing block/preview and wishlist, exact SDK filters/price semantics, cart API, actual alpha behavior/quality presets, image protection deploy/status, current access patches, runtime flag behavior và migration process. Các mục này phải được xác minh ở RW-00, không phải claim đã hoàn thành. Giới hạn 24 looks/6 product refs, schema Lookbooks, URL path, motion preset, feature flag và performance budgets là đề xuất của tài liệu; có thể hiệu chỉnh theo repo, giữ invariant về bảo mật, dữ liệu commerce và chất lượng ảnh.
