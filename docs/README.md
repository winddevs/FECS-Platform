# Tài liệu FECS Platform

Tài liệu chia làm hai loại. Cách phân biệt:

| Loại                    | Trả lời câu hỏi             | Đặc điểm                                                                                       |
| ----------------------- | --------------------------- | ---------------------------------------------------------------------------------------------- |
| [`specs/`](specs)       | Cần xây cái gì?             | Đầu vào để implement (requirement, spec, design reference). Viết trước code, có thể lệch code. |
| [`platform/`](platform) | Hệ thống đang chạy thế nào? | As-built: kiến trúc và vận hành. Sửa cùng PR với code.                                         |

Khi thêm tài liệu mới: nếu nó mô tả điều **sẽ** xây hoặc dùng để giao việc cho
coding agent, đặt vào `specs/`. Nếu nó mô tả điều **đã** chạy hoặc cách vận hành,
đặt vào `platform/`. Spec đã triển khai xong thì giữ nguyên trong `specs/`, và
tài liệu as-built tương ứng nằm trong `platform/`.

## 1. `specs/` - tài liệu tham khảo để implement

| Thư mục                                                     | Nội dung                                                                        |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------- |
| [`specs/erp/`](specs/erp)                                   | Requirement v1.0 và Technical Design v1.0 (baseline đề xuất) của Fashion ERP    |
| [`specs/lookbook-studio/`](specs/lookbook-studio)           | Master Spec v2.0, `runway-ui-patch`, `studio-lighting`, `prototypes/`           |
| [`specs/media-protection/`](specs/media-protection)         | Gói đặc tả cho coding agent: bảo vệ ảnh/video (spec, contracts OpenAPI, policy) |
| [`specs/design-system/`](specs/design-system)               | BiBae Design System: quy tắc thiết kế, token, checklist QA                      |
| [`specs/editorial-storefront/`](specs/editorial-storefront) | Đặc tả landing page Editorial Storefront V2                                     |

## 2. `platform/` - kiến trúc và vận hành

### `platform/architecture/`

| Tài liệu                                                                                                                                           | Nội dung                                                                        |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| [`Fashion_Platform_Technical_Design_Document_v2.0_as-built.md`](platform/architecture/Fashion_Platform_Technical_Design_Document_v2.0_as-built.md) | Thiết kế kỹ thuật as-built, rủi ro, backlog                                     |
| [`architecture-live.html`](platform/architecture/architecture-live.html)                                                                           | Sơ đồ kiến trúc tương tác (mở trực tiếp bằng trình duyệt)                       |
| [`engineering-guide.md`](platform/architecture/engineering-guide.md)                                                                               | Module, quy tắc reliability, cách mở rộng, cách test                            |
| [`events/catalog.json`](platform/architecture/events/catalog.json)                                                                                 | Catalog domain event. Sinh bởi `pnpm --filter medusa events:write`, CI kiểm tra |
| [`bibae-image-protection-technical-guide.md`](platform/architecture/bibae-image-protection-technical-guide.md)                                     | Tích hợp bảo vệ ảnh (Medusa, Payload, image-protection)                         |
| [`bibae-image-watermark-flow.html`](platform/architecture/bibae-image-watermark-flow.html)                                                         | Sơ đồ luồng watermark                                                           |

### `platform/operations/`

| Tài liệu                                                                                           | Nội dung                                                       |
| -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| [`operations.md`](platform/operations/operations.md)                                               | Vai trò process, scale, cấu hình, xử lý sự cố                  |
| [`runbooks/`](platform/operations/runbooks)                                                        | Runbook gắn với alert trong `infra/observability/alerts.yaml`  |
| [`deploy-digitalocean.md`](platform/operations/deploy-digitalocean.md)                             | Triển khai production (2 droplet) bằng `scripts/deploy.sh`     |
| [`deploy-nginx.md`](platform/operations/deploy-nginx.md)                                           | Quy tắc nginx cho bibaestudios.com                             |
| [`local-demo.md`](platform/operations/local-demo.md)                                               | Chạy toàn bộ hệ thống ở local và demo end-to-end               |
| [`backoffice.md`](platform/operations/backoffice.md)                                               | Màn hình Medusa Admin cho ERP và bảng quyền                    |
| [`huong-dan-su-dung.md`](platform/operations/huong-dan-su-dung.md)                                 | Hướng dẫn cho người vận hành (Medusa Admin, Payload CMS)       |
| [`bibae-google-drive-product-import.md`](platform/operations/bibae-google-drive-product-import.md) | Import sản phẩm từ Google Sheets/Drive                         |
| [`lookbook-studio/`](platform/operations/lookbook-studio)                                          | Lookbook Studio: truy cập test, hướng dẫn biên tập và xuất bản |
