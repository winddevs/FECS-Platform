# BiBae Lookbook Studio: bàn giao bản local

Triển khai theo `docs/Lookbook_Studio_Implementation_Pack_v2.0/BiBae_Lookbook_Studio_Master_Spec_v2.0.md`.
Chỉ chạy local. Chưa deploy staging/production.

## Truy cập để test

| Mục                            | Địa chỉ                                                |
| ------------------------------ | ------------------------------------------------------ |
| Danh sách lookbook             | http://localhost:8000/vi/vn/lookbooks                  |
| Lookbook mẫu                   | http://localhost:8000/vi/vn/lookbooks/atelier-local-01 |
| Admin                          | http://localhost:8000/admin/collections/lookbooks      |
| Tài khoản admin QA (chỉ local) | `lookbook-qa@local.test` / `LookbookLocal!2026`        |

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
- Cờ `RUNWAY_ENABLED` (mặc định `false` trong template, bật ở env local).

## Chưa làm / bị chặn

Theo spec, các mục này phải báo rõ thay vì giả lập:

- **Bulk upload, Media Review UI riêng, Library tùy biến**: dùng giao diện native của Payload.
- **Archive/restore, featured placement (P1)**: có field `archivedAt` và lọc ở trang index, chưa có lệnh archive/restore và chưa có UI chọn placement.
- **Scheduled publish, embargo/private staging (P1)**: chưa làm. Chưa có runner bền vững được xác minh nên giữ publish thủ công. Không tải ảnh bí mật lên Studio cho đến khi có private staging.
- **Auto cutout (P1)**: chưa làm. Dùng cutout chuẩn bị sẵn, upload thủ công.
- **Analytics, motion preset library, multi-item cart (P2)**: chưa làm.
- **Kiểm tra alpha thật của ảnh**: hiện chỉ kiểm MIME (PNG/WebP). Chưa kiểm pixel alpha và watermark trên pixel hiển thị. Cần benchmark trước khi mở public.
- **Perf budget, axe, ảnh chụp trace thiết bị thật, Safari thật**: chưa đo. Mới có Playwright (desktop, Pixel 7, iPhone 14).

## Lưu ý môi trường local

- Engine bảo vệ ảnh local được tạo lại với `BIBAE_INVISIBLE_WATERMARK=false` vì watermark ẩn lỗi trên ảnh cutout tổng hợp ("too many bit errors"). Ảnh mẫu ở trạng thái `visible_only`. Production cần kiểm lại với ảnh thật.
- Dữ liệu mẫu (media 59–64, lookbook `atelier-local-01`, `atelier-local-copy`) tạo bằng `apps/store/scripts/seed-lookbook-demo.ts`. Ảnh mẫu là cutout tổng hợp từ ảnh có sẵn, chỉ để QA.
- Migration `20261206_100412_lookbook_studio` chỉ thêm bảng/enum, không xóa dữ liệu. DB local từng được khởi tạo bằng dev push nên ba migration trước đó đã được đánh dấu "đã áp dụng" trong `payload_migrations` để tránh chạy lại.
- `store.Dockerfile` có thêm `ARG SKIP_PAYLOAD_MIGRATE` (mặc định `false`, hành vi cũ không đổi). Chỉ file compose local đặt `true`.
- Production: không chạy `payload migrate` trong lúc build (rủi ro R-17). Backup CMS DB và storage trước. Chưa thử rollback trên staging.

## Chạy test

```bash
# unit (49 test, gồm test hiện có)
cd apps/store && ./node_modules/.bin/tsx --test src/modules/**/__tests__/*.test.ts

# browser (desktop, mobile Chrome, mobile Safari)
cd e2e/storefront && ./node_modules/.bin/playwright test tests/lookbook.spec.ts
```
