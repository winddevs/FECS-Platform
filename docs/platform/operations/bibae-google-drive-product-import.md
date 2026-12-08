# Import sản phẩm BIBAE từ Google Sheets / Google Drive

Script `apps/medusa/src/scripts/import-google-drive-products.ts` đọc workbook
Google Sheets làm nguồn dữ liệu sản phẩm:

- giá trị sản phẩm lấy từ sheet `Sản phẩm Kinh Doanh`;
- ảnh lấy từ ảnh nhúng trong chính workbook;
- không cần file seed local và không cần Google service account khi workbook
  được chia sẻ công khai;
- ảnh được upload vào Payload trước, sau đó mới tạo/cập nhật sản phẩm để
  tránh Medusa/Payload phải tải URL ngoài;
- trên production, Payload ghi media vào Cloudflare R2: derivative public ở
  `S3_BUCKET`, còn original private ở `S3_ORIGINALS_BUCKET` riêng tư.

## 1. Cấu trúc sheet hiện tại

Script đọc sheet dọc theo từng cột sản phẩm, với các dòng:

| Dòng                         | Ý nghĩa                                              |
| ---------------------------- | ---------------------------------------------------- |
| `Mã SP`                      | Mã sản phẩm, ví dụ `BB_01`                           |
| `Tên sản phẩm`               | Tên đầy đủ; phần trong ngoặc cuối là tên style       |
| `Tên BST`                    | Bộ sưu tập, ví dụ `IN BETWEEN`                       |
| `Hình ảnh sản phẩm`          | Ảnh nhúng trong ô tương ứng                          |
| `Màu sắc`                    | Màu                                                  |
| `Chất liệu`                  | Chất liệu; phần trong ngoặc được tách thành chi tiết |
| `Mô tả sản phẩm`             | Mô tả                                                |
| `Size`                       | Danh sách size, ví dụ `S/M/L`                        |
| `Giá bán`                    | Giá VND, ví dụ `750.000 đ`                           |
| `Số lượng tồn`               | Tổng tồn, dùng khi không có dòng size                |
| `Size S`, `Size M`, `Size L` | Tồn kho từng size                                    |

Handle được tạo từ tên style trong ngoặc cuối: `THE SLIP DRESS` thành
`the-slip-dress`. Mã SKU mặc định là `<mã>-<size>`, ví dụ `BB_01-S`.

Nếu SKU cũ vẫn còn inventory reservation sau khi xoá sản phẩm, script tự đổi
sang `BB_01-S-v2`, `BB_01-S-v3`, ... để không phá dữ liệu đơn hàng cũ.

## 2. Chạy local

```bash
cd apps/medusa

# Dry-run: chỉ kiểm tra, không ghi dữ liệu
pnpm exec medusa exec ./src/scripts/import-google-drive-products.ts

# Chỉ thử một sản phẩm khi cần kiểm tra nhanh
IMPORT_APPLY=true IMPORT_LIMIT=1 \
  pnpm exec medusa exec ./src/scripts/import-google-drive-products.ts

# Upsert các handle trong sheet, giữ sản phẩm khác
IMPORT_APPLY=true \
  pnpm exec medusa exec ./src/scripts/import-google-drive-products.ts

# Xoá toàn bộ sản phẩm cũ rồi import lại
IMPORT_APPLY=true \
IMPORT_REPLACE_ALL=true \
IMPORT_CONFIRM_DELETE_ALL=DELETE_ALL_PRODUCTS \
  pnpm exec medusa exec ./src/scripts/import-google-drive-products.ts
```

Biến tuỳ chọn:

| Biến                           | Mặc định                   |
| ------------------------------ | -------------------------- |
| `GOOGLE_SHEETS_SPREADSHEET_ID` | ID workbook BIBAE hiện tại |
| `GOOGLE_SHEETS_PRODUCT_GID`    | `1713021997`               |
| `GOOGLE_SHEETS_PRODUCT_SHEET`  | `Sản phẩm Kinh Doanh`      |
| `IMPORT_LIMIT`                 | Không giới hạn             |

## 3. Chạy trên production

Sau khi deploy backend có chứa script:

```bash
# Chỉ kiểm tra, không ghi
scripts/deploy.sh import-products

# Xem trước số sản phẩm sẽ bị xoá khi replace all
scripts/deploy.sh import-products --plan-replace

# Upsert các handle trong sheet
scripts/deploy.sh import-products --apply

# Xoá toàn bộ sản phẩm cũ và import lại
scripts/deploy.sh import-products --replace --confirm-delete-all
```

Lệnh cuối là thao tác phá huỷ dữ liệu production. Chạy `--plan-replace`
trước, kiểm tra số lượng và chỉ thực hiện khi đã xác nhận.

Script không chạy seed BIBAE cũ và không backfill ảnh cũ. Ảnh mới được upload
trong lúc import; các media cũ không được tự động xoá để tránh phá nội dung
khác đang dùng chung media.

## 4. Thứ tự xử lý

```mermaid
flowchart TD
  A["Download workbook XLSX + table JSON"] --> B["Validate 12 products, sizes, prices, images"]
  B --> C{"IMPORT_APPLY?"}
  C -->|"No"| Z["Print plan and stop"]
  C -->|"Yes"| D["Upload embedded images to Payload"]
  D --> E{"Replace all?"}
  E -->|"Yes"| F["Delete all existing products"]
  E -->|"No"| G["Delete only handles present in sheet"]
  F --> H["Create collections, products and variants"]
  G --> H
  H --> I["Create/update inventory levels"]
  I --> J["Wait for Payload and search subscribers"]
```

Nếu inventory cũ có reservation, xoá sản phẩm sẽ fail. Script chuyển các
variant cũ sang `manage_inventory=false`, xoá sản phẩm, rồi tạo SKU mới có
hậu tố `-v2` nếu cần. Không xoá reservation hoặc đơn hàng cũ.

## 5. Lưu ý vận hành

- Workbook phải truy cập công khai bằng link hoặc triển khai thêm auth.
- Ảnh nhúng phải nằm đúng dòng `Hình ảnh sản phẩm`, cùng cột với sản phẩm.
- Script fail trước khi xoá nếu thiếu ảnh, sai giá, trùng mã/handle hoặc thiếu
  cột bắt buộc.
- Chạy lại ở chế độ upsert sẽ thay thế các handle có trong sheet; sản phẩm
  ngoài sheet không bị đụng.
- `IMPORT_REPLACE_ALL=true` xoá toàn bộ sản phẩm, kể cả sản phẩm ngoài sheet.
- Sau import cần kiểm tra storefront, Payload product sync và search index.
