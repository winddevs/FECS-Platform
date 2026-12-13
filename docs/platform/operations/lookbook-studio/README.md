# BiBae Lookbook Studio

Triển khai theo [`docs/specs/lookbook-studio/BiBae_Lookbook_Studio_Master_Spec_v2.0.md`](../../../specs/lookbook-studio/BiBae_Lookbook_Studio_Master_Spec_v2.0.md).
Code đã deploy production. Mục "Truy cập để test" bên dưới là môi trường local; dữ liệu production do biên tập viên tạo, không dùng seed local.

Hướng dẫn biên tập và xuất bản: [Markdown](./HUONG_DAN_SU_DUNG.md) · [HTML](./HUONG_DAN_SU_DUNG.html).

## Truy cập để test

| Mục                            | Địa chỉ                                           |
| ------------------------------ | ------------------------------------------------- |
| Danh sách lookbook             | http://localhost:8000/vi/vn/lookbooks             |
| Lookbook mẫu                   | http://localhost:8000/vi/vn/lookbooks/in-between  |
| Admin                          | http://localhost:8000/admin/collections/lookbooks |
| Tài khoản admin QA (chỉ local) | `lookbook-qa@local.test` / `LookbookLocal!2026`   |

Khởi động lại stack Docker: `docker compose -f docker/docker-compose.lookbook.yml up --build -d`.
Stack này cần sẵn Medusa (:9100), Postgres (:5544), MinIO (:9000), imgproxy (:8081) và engine bảo vệ ảnh (:8090).

## Đã làm (P0, có test)

- Collection `lookbooks` (draft/version, localized vi/en, tối đa 24 look và 6 sản phẩm mỗi look), nhóm admin "BiBae Lookbook Studio".
- Khóa `lookKey` ổn định cho từng look, tự sinh khi lưu. Đổi thứ tự không đổi khóa.
- Cổng publish chạy phía server cho mọi đường ghi (admin, REST, Local API): kiểm tra cấu trúc, trạng thái bảo vệ ảnh, manifest, ảnh model phải là PNG/WebP, ảnh public không nằm trong `cms/originals`, duyệt đúng revision ảnh, sản phẩm và variant còn tồn tại trên Medusa. Medusa lỗi thì giữ draft.
- Panel "Lookbook Studio" trong admin: kiểm tra readiness, Approve/Reject từng ảnh theo revision, Duplicate draft. Đổi ảnh thì lần duyệt cũ mất hiệu lực.
- Duplicate: tạo draft mới, key mới, reset các lần duyệt ảnh, không copy giá hay trạng thái publish.
- Route SSR `/{locale}/{country}/lookbooks[/slug]`, SEO, breadcrumb, sitemap, preview có xác thực (no-store, noindex).
- Runway: kéo/vuốt, phím mũi tên, nút trước/sau, counter, rail sản phẩm, loop từ 3 look, reduced motion, fallback tĩnh khi chưa có JS.
- Giá, tồn kho, variant lấy từ Medusa theo region. Add-to-cart dùng lại `addToCart` hiện có, không chọn size mặc định.
- Block `runwayLookbook` cho Pages.
- Landing page: nhúng trực tiếp runway của lookbook đã publish thay cho “Gợi ý chọn lọc”, dùng chung `RunwayExperience`/`resolveRunwayDTO` với trang chi tiết. Bỏ component và query trending cũ.
- Cờ `RUNWAY_ENABLED` (mặc định `false` trong template, bật ở env local).

## Chưa làm / bị chặn

Theo spec, các mục này phải báo rõ thay vì giả lập:

- **Bulk upload, Media Review UI riêng, Library tùy biến**: dùng giao diện native của Payload.
- **Archive/restore, featured placement (P1)**: có field `archivedAt` và lọc ở trang index, chưa có lệnh archive/restore và chưa có UI chọn placement.
- **Scheduled publish, embargo/private staging (P1)**: chưa làm. Chưa có runner bền vững được xác minh nên giữ publish thủ công. Không tải ảnh bí mật lên Studio cho đến khi có private staging.
- **Auto cutout trong Studio (P1)**: engine đã có endpoint Rust tách nền nhưng mặc định tắt. Chưa nối flow Media upload original private → cutout private → duyệt → watermark. Studio vẫn dùng cutout chuẩn bị sẵn, upload thủ công.
- **Analytics, motion preset library, multi-item cart (P2)**: chưa làm.
- **Kiểm tra alpha thật của ảnh**: hiện chỉ kiểm MIME (PNG/WebP). Chưa kiểm pixel alpha và watermark trên pixel hiển thị. Cần benchmark trước khi mở public.
- **Perf budget, axe, ảnh chụp trace thiết bị thật, Safari thật**: chưa đo. Mới có Playwright (desktop, Pixel 7, iPhone 14).

## Lưu ý môi trường local

- Engine bảo vệ ảnh local được tạo lại với `BIBAE_INVISIBLE_WATERMARK=false` vì watermark ẩn lỗi trên ảnh cutout tổng hợp ("too many bit errors"). Ảnh mẫu ở trạng thái `visible_only`. Production cần kiểm lại với ảnh thật.
- Dữ liệu mẫu (media 59–64, lookbook `in-between`, `atelier-local-copy`) tạo bằng `apps/store/scripts/seed-lookbook-demo.ts`. Ảnh mẫu là cutout tổng hợp từ ảnh có sẵn, chỉ để QA.
- Lookbook mẫu gắn Medusa collection `IN BETWEEN` qua `collectionRef`. Landing page lấy tên collection theo ID và mô tả localized của lookbook: `Vẻ đẹp trong những điều vừa đủ` (vi), `Beauty in just enough` (en). Tìm kiếm ở trang index hỗ trợ tiêu đề, slug và tên collection ở cả hai locale.
- Migration `20261206_100412_lookbook_studio` chỉ thêm bảng/enum, không xóa dữ liệu. DB local từng được khởi tạo bằng dev push nên ba migration trước đó đã được đánh dấu "đã áp dụng" trong `payload_migrations` để tránh chạy lại.
- Docker local đặt `NEXT_IMAGE_UNOPTIMIZED=false`. `PayloadImage` dùng custom imgproxy loader nên browser tải ảnh qua `localhost:8081`; container không cần tự fetch ảnh `localhost:9000` cho Next optimizer. Ground anchor phía server dùng `S3_ENDPOINT` (`host.docker.internal:9000`) để đo alpha từ cùng object trong MinIO. Production giữ bảo vệ SSRF và chỉ cho phép nguồn media hợp lệ.
- `store.Dockerfile` có thêm `ARG SKIP_PAYLOAD_MIGRATE` (mặc định `false`, hành vi cũ không đổi). Chỉ file compose local đặt `true`.
- Production: không chạy `payload migrate` trong lúc build (rủi ro R-17). Backup CMS DB và storage trước. Chưa thử rollback trên staging.

## Bố cục theo prototype `vell-clone`

- Trang fill viewport dưới site header (`100svh` trừ offset header). Tiêu đề và mô tả nằm đè trong stage.
- Desktop: stage bên trái, rail sản phẩm bên phải. Mobile: stage trên, rail ngang bên dưới.
- Số look chạy dọc như prototype. Nút "Mua look này" mở drawer sản phẩm thật của look đang chọn, có focus trap và trả focus về nút mở.
- Wheel dùng native listener `{ passive: false }` giống prototype: `clamp(delta, ±120) / 420`, snap sau 150ms. Kéo/thả và click model cũng theo cơ chế của `vell-clone`.
- Rail là dải sản phẩm liên tục, vị trí được cập nhật trong cùng RAF với model. Với đúng 6 look, depth dùng công thức `wrap(i - position + 1, N) - 1` của prototype; 3–5 look giữ vùng đệm chống teleport.
- Con trỏ tròn trên desktop, ẩn trên mobile và khi reduced motion.
- Dữ liệu mẫu local: 6 look, 2 sản phẩm mỗi look, để đối chiếu trực tiếp với prototype.
- Chọn size bằng chip, mặc định chưa chọn. Size hết hàng bị khóa.
- Breakpoint offset header nay dùng trực tiếp `--sf-header-h` (76px desktop, 64px mobile) thay vì hằng số 96/102px; đây là điểm cần giữ đồng bộ khi header thay đổi. Test `lookbook-quality.spec.ts` và `lookbook-layout.spec.ts` chốt hành vi ở 390/820/1440px.
- Screen reader chỉ nghe thông báo look sau khi chuyển động dừng, không đọc từng index giữa frame.

## Ảnh model và ảnh sản phẩm: vì sao `index.html` không lỗi còn bản port thì có

`vell-clone/index.html` dùng **cutout trong suốt thật** (sprite model và sprite sản phẩm), nên không có nền nào để lòi ra. Bản port từng gặp ba lỗi dữ liệu và engine, đều đã sửa:

1. **Quầng gỗ quanh đầu, tay, chân model.** Dữ liệu mẫu cũ dùng mặt nạ hình người vẽ tay trên ảnh studio có phông gỗ nên còn sót phông. Dữ liệu mẫu mới dùng cutout tách nền bằng mô hình `u2net_human_seg` chạy cục bộ (ảnh không rời máy).
2. **Khung trắng sau một số model.** Khi engine không tìm được vùng đặt logo an toàn, nó mở rộng canvas và đổ nền trắng đặc, làm mất kênh alpha của cutout. `extend_canvas` nay giữ viền trong suốt nếu ảnh có alpha (ảnh chụp đặc vẫn dùng viền trắng). Test hồi quy: `test_extended_canvas_keeps_cutouts_transparent`.
3. **Ảnh sản phẩm trong rail là ảnh catalogue có phông gỗ**, nhỏ và nằm trơ trong thẻ. Look nay dùng `editorialImage` (cutout đã qua engine bảo vệ) cho từng sản phẩm; thẻ để ảnh lấp phần còn lại, tên và nút "+" nằm dưới.

Tạo cutout cho dữ liệu mẫu bằng chính engine Rust, không cần Python hay venv:

```bash
# Gọi cho từng ảnh nguồn đã được cấp phép; đổi tên output theo fixture cần tạo.
curl -H 'x-api-key: local-development-key' \
  -F 'file=@/path/to/licensed-source.jpg' \
  http://127.0.0.1:8090/v1/cutout -o model-1.png

# Đặt kết quả vào apps/store/.lookbook-fixtures/:
#   model-{1,2,3}.png, products/{7,8,10,11,12,13}.png và cover.jpg
#   (cover.jpg rộng từ 1536px trở lên, nếu không Media sẽ vào manual_review)
cd apps/store && npx tsx scripts/seed-lookbook-demo.ts
```

Endpoint local chỉ bật khi `BIBAE_CUTOUT_ENABLED=true` (đã đặt trong `services/image-protection/docker-compose.yml`).

Lưu ý:

- Hai ảnh sản phẩm cận cảnh (id 11, 12) chỉ được tách khỏi phông, không thể "tách trang phục". Human segmentation vẫn có thể làm mất phụ kiện nhỏ; riêng model 2, vùng túi cầm tay đã được bổ sung từ mask `isnet-general-use` và vẫn phải QA trực quan trước khi dùng dữ liệu khác.
- Seed xong không cần tạo lại container: hook tự gọi route revalidate (mục "Làm mới cache khi ghi từ ngoài server").
- Logo watermark của engine nằm ở vùng trống góc dưới phải ảnh cutout với độ mờ 0,22, gần như không thấy trên nền stage. Đây là hành vi theo profile `editorial`, không phải lỗi hiển thị.

## Auto cutout trong engine (P1, opt-in)

Engine dùng pipeline Rust tự quản với **`ort` + `image`** (`services/image-protection/cutout`), không nhúng `rembg` hay venv vào image production. Binary `biba-cutout` chạy cùng image `image-protection`; model nằm sẵn ở `/opt/biba/models/u2net_human_seg.onnx`, được tải khi build và kiểm tra SHA-256. Chi tiết model: `cutout/MODEL.md`.

- API nội bộ: `POST /v1/cutout`, multipart field `file`, cần `x-api-key`. Trả PNG RGBA, không lưu file và không làm ảnh public.
- Mặc định `BIBAE_CUTOUT_ENABLED=false` ở production, trả 503 khi tắt. Docker local bật `true` để test. Đổi cờ không cần build lại image.
- Giới hạn: 50 MB upload, 40 triệu pixel, một tiến trình cutout tại một thời điểm, timeout 120 giây. Input lỗi trả 422, timeout trả 504. Binary chạy bằng `create_subprocess_exec`, không qua shell.
- Luồng đúng là `private original → private cutout → duyệt kỹ thuật/thị giác → watermark`. Endpoint này chỉ thực hiện bước tạo cutout. **Chưa nối vào Media/Studio**, nên chưa có auto cutout cho biên tập viên.
- Không dùng model sinh ảnh và không tái tạo pixel trang phục. Chưa được coi là đạt gate chất lượng cho tóc, lace, vải sheer hoặc bóng đổ khi chưa có bộ fixture được cấp phép và duyệt trực quan.

```bash
curl -H 'x-api-key: local-development-key' \
  -F 'file=@/path/to/licensed-source.jpg' \
  http://127.0.0.1:8090/v1/cutout -o cutout.png
```

Đo trên Docker local ARM, một ảnh 1536x2048, process lạnh: 1,76 giây, RSS tối đa khoảng 517 MiB. So với matte `rembg` đang dùng cho cùng ảnh: IoU 0,9991 ở ngưỡng alpha 128, sai khác alpha trung bình 0,94/255. Đây là bằng chứng tương thích kỹ thuật trên một fixture, không phải bằng chứng chất lượng hay dung lượng trên droplet production.

## Làm mới cache khi ghi từ ngoài server

Next chỉ xóa được cache từ bên trong tiến trình server. Hook của Payload cũng chạy trong script (seed, backfill, migration), nơi `revalidateTag` ném lỗi. Khi đó hook gọi `POST /api/revalidate/lookbooks` trên server đang chạy.

- Route cần header `x-revalidate-secret` khớp `REVALIDATE_SECRET`. Thiếu secret hoặc sai secret trả 401, không đặt `REVALIDATE_SECRET` thì route từ chối mọi request. So sánh theo thời gian không đổi.
- Chỉ nhận POST. Người gọi không chọn được tag hay đường dẫn: tag cố định `lookbooks`, `lookbooks-sitemap`, cộng `lookbook:<slug>` nếu slug đúng định dạng.
- Tag hết hạn ngay (`{ expire: 0 }`). Dùng `"max"` là stale-while-revalidate: request đầu tiên sau khi publish vẫn nhận trang cũ.
- Script tìm server theo `REVALIDATE_URL`, rồi `PAYLOAD_SERVER_URL`, rồi `NEXT_PUBLIC_BASE_URL`. Không có secret hoặc URL thì bỏ qua và ghi log; nội dung vẫn được lưu, cache chỉ cập nhật khi hết hạn.
- Môi trường deploy: `scripts/deploy.sh` đã sinh `REVALIDATE_SECRET` cho store. Script chạy từ máy khác phải có cùng secret và `REVALIDATE_URL` trỏ tới store.
- Test hồi quy: `a published change is visible without recreating the server` (sửa qua REST rồi chờ cache hội tụ, không restart hay xóa cache thủ công). Đường ghi từ ngoài server đã được kiểm tra thủ công bằng script Local API: trang đổi ngay ở request kế tiếp, không tạo lại container.

## Chạy test

```bash
# unit (25 test cho motion + Studio + revalidation)
cd apps/store && ./node_modules/.bin/tsx --test src/modules/runway/__tests__/*.test.ts src/modules/lookbook-studio/__tests__/*.test.ts

# browser + viewport/LCP/CLS (desktop, Pixel 7, iPhone 14)
cd e2e/storefront && ./node_modules/.bin/playwright test tests/lookbook.spec.ts tests/lookbook-quality.spec.ts

# engine: Rust contract + Python suite (Rust chạy trong container, không cần cài host)
cd services/image-protection/cutout
docker run --rm -v "$PWD":/work -w /work -e CARGO_TARGET_DIR=/tmp/target rust:1.92-slim sh -c 'apt-get update -qq && apt-get install -y -qq g++ >/dev/null 2>&1; cargo test'
```

Engine: 41 test Python và 5 test contract Rust pass; test ONNX thật chạy riêng với `BIBAE_CUTOUT_MODEL` + `BIBAE_CUTOUT_INPUT` (`-- --ignored`), cũng pass.

Kết quả đo local (production image, không throttle, không phải p75 thật): LCP 252–428ms, CLS 0 ở 390/820/1024/1440px; viewport thấp 700px cũng khớp. 29 test Playwright pass, 4 skip (wheel/drag và test cache chỉ chạy desktop). Không có lỗi console `preventDefault`.
