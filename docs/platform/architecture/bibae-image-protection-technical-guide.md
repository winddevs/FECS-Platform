# BIBAE Image Protection — Tài liệu kỹ thuật và vận hành

Tài liệu này mô tả tích hợp giữa Medusa, Next.js/Payload và service
`services/image-protection/src/biba_image_protection`. Phạm vi gồm bảo vệ ảnh
sản phẩm, giữ ảnh gốc private, watermark hiển thị, provenance tuỳ chọn,
backfill, kiểm chứng và vận hành local.

## 1. Trạng thái hiện tại

- Local đã chạy: storefront, Medusa, Payload, MinIO, imgproxy và engine.
- 12/12 ảnh BIBAE đã được xử lý và không còn `watermarkId` giả khi chỉ có
  watermark hiển thị.
- Trạng thái media hiện tại là `visible_only`; ảnh gốc nằm ở
  `cms/originals`, bản public nằm ở `cms/media`.
- `BIBAE_INVISIBLE_WATERMARK=false` là mặc định ở production compose để ưu
  tiên chất lượng. Local đang bật hidden watermark với profile chất lượng cao
  (`BIBAE_WATERMARK_D1=35`) để thử nghiệm. Muốn bật provenance phải đổi cấu hình rồi backfill lại.
- Vòng lặp `product.updated` đã được chặn bằng update idempotent. Một lần
  update product chỉ tạo một lượt sync Payload.
- Chưa deploy production và chưa commit thay đổi.

### Kết quả kiểm chứng local

| Hạng mục                  | Kết quả                                                  |
| ------------------------- | -------------------------------------------------------- |
| Python engine tests       | 29 passed                                                |
| Medusa media/API tests    | 28 passed                                                |
| Store/Payload media tests | 14 passed                                                |
| Product pages             | 12/12 trả HTTP 200                                       |
| URL ảnh seed public cũ    | HTTP 404                                                 |
| Engine container          | Healthy, `custom_logo=true`, `invisible_watermark=false` |
| Mẫu `bb-02.jpg`           | 1536×2048, PSNR ~46,57 dB, ~0,1106% pixel thay đổi       |

PSNR trên là kết quả của một ảnh mẫu, không phải cam kết cho mọi ảnh. Chất
lượng thực tế vẫn cần kiểm tra trên fabric, da, ảnh tối và ảnh có nhiều chi
tiết.

### Hidden watermark chất lượng cao

Benchmark trên 12 ảnh sản phẩm, tắt logo để cô lập lớp hidden:

| `d1` | PSNR trung bình | SSIM trung bình | Verify sau WebP 1080/JPEG 1080 |
| ---- | --------------- | --------------- | ------------------------------ |
| 30   | ~40,6 dB        | ~0,991          | 11/12 JPEG pass                |
| 35   | ~38,8 dB        | ~0,989          | 12/12 pass                     |
| 40   | ~37,8 dB        | ~0,986          | 12/12 pass                     |
| 150  | ~26,9 dB        | ~0,87           | 12/12 pass                     |

Chọn `d1=35` làm điểm cân bằng hiện tại. Với logo hiển thị + hidden watermark
trên `bb-02.jpg`, PSNR đo được ~38,13 dB và verify `valid=true`.

Chạy benchmark:

```bash
cd services/image-protection
python3 scripts/benchmark_invisible.py --limit 12 \
  --strengths 30,35,40,50 --modes rgb,luminance
```

Chế độ `luminance` đã có để thử nghiệm, nhưng benchmark hiện cho PSNR thấp
hơn RGB nên mặc định dùng `rgb`. Manifest ghi `color_mode`; chế độ luminance
giữ lại chroma của ảnh, và engine tự chuyển sang RGB nếu vòng đổi Y→RGB
không vượt qua self-check. Manifest cũng chứa `dhash-64` để hỗ trợ tìm
ảnh gần trùng; đây là fingerprint hỗ trợ, không thay thế chữ ký/provenance.
C2PA chưa được triển khai.

## 2. Kiến trúc tổng thể

```mermaid
flowchart LR
  Admin["Medusa Admin / Payload Admin"]
  Browser["Storefront browser"]

  subgraph Apps["Application services"]
    Medusa["Medusa backend"]
    Store["Next.js + Payload CMS"]
  end

  subgraph Media["Media protection"]
    Engine["BIBAE Image Protection Engine"]
    Detector["ImageSorcery detector"]
    MinIO["S3 / R2 storage"]
    Imgproxy["imgproxy"]
  end

  Admin -->|"Upload original"| Medusa
  Medusa -->|"Original private"| MinIO
  Medusa -->|"Sync product + original"| Store
  Store -->|"POST /v1/protect"| Engine
  Engine -->|"Detect protected regions"| Detector
  Engine -->|"PNG + manifest id"| Store
  Store -->|"GET full manifest"| Engine
  Store -->|"cms/originals private"| MinIO
  Store -->|"cms/media derivative public"| MinIO
  Browser --> Store
  Store -->|"Protected image URL"| Imgproxy
  Imgproxy -->|"Read cms/media only"| MinIO
```

Nguyên tắc quan trọng:

1. Không public ảnh gốc.
2. Không dùng ảnh gốc làm URL storefront.
3. Không ghi đè private original bằng derivative đã watermark.
4. Không coi watermark hiển thị là bằng chứng provenance.
5. Mọi thay đổi product media phải idempotent để không tạo event loop.

## 3. Luồng upload và bảo vệ ảnh

### 3.1 Server-side upload

1. Admin upload file lên Medusa/Payload.
2. Original được lưu private.
3. Hook `protectMediaBeforeChange` đọc original và các size đã sinh.
4. Hook gọi engine cho original và từng size.
5. Engine trả PNG đã bảo vệ, compact manifest trong header và
   `manifest_id`.
6. Client tải full manifest từ `/v1/manifests/{manifest_id}` để lưu audit
   detection polygons vào Payload.
7. Hook ghi derivative vào `cms/media`, cập nhật trạng thái và manifest.
8. S3 plugin lưu original dưới `cms/originals` thông qua prefix của document.

### 3.2 Client upload từ Payload Admin

```mermaid
sequenceDiagram
  participant A as "Payload Admin"
  participant P as "Payload API"
  participant S as "MinIO"
  participant E as "Protection Engine"

  A->>P: "GET media (authenticated)"
  P-->>A: "prefix = cms/originals"
  A->>S: "PUT clean original via signed URL"
  Note over A,S: Prefix private được trả cho req.user;
  Note over A,S: không upload clean original vào cms/media
  A->>P: "Save media"
  P->>S: "HEAD/PUT original + size buffers if absent"
  P->>E: "POST /v1/protect"
  E-->>P: "Protected PNG + manifest id"
  P->>E: "GET /v1/manifests/{id}"
  E-->>P: "Full audit manifest"
  P->>S: "PUT protected derivatives to cms/media"
  P-->>A: "protectionStatus + protectionManifest"
```

Điểm sửa quan trọng cho media legacy: field `prefix` chỉ được đổi thành
`cms/originals` khi đọc có `req.user` phục vụ form admin. Khi backfill chạy
qua Payload local API không có user, prefix thô trong DB được giữ nguyên để
backfill đọc đúng nguồn cũ.

### 3.3 Prefix và object keys

| Thành phần             | Key                             |
| ---------------------- | ------------------------------- |
| Clean original         | `cms/originals/<filename>`      |
| Public derivative      | `cms/media/<filename>`          |
| Size original private  | `cms/originals/<size-filename>` |
| Size derivative public | `cms/media/<size-filename>`     |

`putOriginalObjectIfAbsent` được dùng để không ghi đè original đã tồn tại.
Với client upload, hook chủ động ghi original và size buffers private trước
khi ghi derivative, vì S3 plugin bỏ qua `clientUploadContext`.

### Cloudflare R2: tách bucket public và private

Production dùng Cloudflare R2 cho media Payload. R2 có điểm khác MinIO:

- Bucket gắn public custom domain sẽ expose **mọi key** trong bucket, không có
  bucket policy theo prefix như MinIO.
- Vì vậy `cms/media` nằm trong bucket public `S3_BUCKET`, còn
  `cms/originals` phải nằm trong bucket riêng tư `S3_ORIGINALS_BUCKET`.
- `apps/store/src/plugins/index.ts` dùng bucket private cho Payload upload.
  `storage.ts` ghi public derivative vào `S3_BUCKET` và original vào
  `S3_ORIGINALS_BUCKET`.
- Nếu dùng R2 mà thiếu `S3_ORIGINALS_BUCKET`, client upload bị tắt và
  server-side upload bị chặn. Đây là fail-closed để không lộ ảnh gốc.

Giá trị production hiện tại:

```text
S3_BUCKET=bibaestudios-media
S3_FILE_URL=https://cdn.bibaestudios.com
S3_ORIGINALS_BUCKET=bibaestudios-originals
S3_REGION=auto
```

Bucket `bibaestudios-originals` phải được tạo ở chế độ private, không gắn
public custom domain.

## 4. Hợp đồng trạng thái với engine

Engine là source of truth. Caller không được tự suy diễn trạng thái khác
manifest trả về.

| `status`        | Ý nghĩa                              | `watermark_id`                          | Verify              |
| --------------- | ------------------------------------ | --------------------------------------- | ------------------- |
| `protected`     | Có invisible provenance hợp lệ       | Có                                      | Có thể verify       |
| `visible_only`  | Chỉ có logo, không nhúng provenance  | `null`                                  | `status=disabled`   |
| `manual_review` | Không tìm được vùng đặt logo an toàn | Có nếu bật provenance, ngược lại `null` | Theo lớp provenance |

Quy tắc:

- Nếu `BIBAE_INVISIBLE_WATERMARK=false`, không phát `X-BIBAE-Watermark-Id`.
- `visible_mode=omit` kết hợp invisible disabled bị từ chối bằng HTTP 422,
  không tạo ảnh hoàn toàn không bảo vệ.
- `verify()` với `provenance.mode=disabled` trả:

```json
{
  "valid": false,
  "status": "disabled",
  "watermark_id": null,
  "error": "invisible provenance is disabled for this asset"
}
```

### HTTP API của engine

| Endpoint                 | Mục đích                                                     |
| ------------------------ | ------------------------------------------------------------ |
| `GET /healthz`           | Kiểm tra engine, logo đã load, detector mode, invisible mode |
| `GET /v1/profiles`       | Danh sách profile watermark                                  |
| `POST /v1/protect`       | Nhận multipart file, trả PNG protected                       |
| `GET /v1/manifests/{id}` | Lấy full audit manifest, gồm detection polygons              |
| `POST /v1/verify`        | Verify ảnh với manifest JSON                                 |

Header của `/v1/protect`:

| Header                      | Nội dung                                         |
| --------------------------- | ------------------------------------------------ |
| `X-BIBAE-Protection-Status` | `protected`, `visible_only` hoặc `manual_review` |
| `X-BIBAE-Watermark-Id`      | Chỉ có khi thực sự nhúng provenance              |
| `X-BIBAE-Manifest`          | Base64url compact manifest, giới hạn 15 KB       |
| `X-BIBAE-Manifest-Id`       | ID để tải full manifest                          |

`/v1/verify` nhận **raw JSON manifest**, không nhận lại chuỗi base64 trong
`X-BIBAE-Manifest`.

## 5. Backfill an toàn

Script: `apps/store/scripts/backfill-image-protection.ts`.

```mermaid
flowchart TD
  A["Read media with raw stored prefix"] --> B{"Private original exists?"}
  B -->|"Yes"| C["Read clean private original"]
  B -->|"No"| D["Read legacy/public original"]
  D --> E["Copy original + all size files to private if absent"]
  E --> F["Checkpoint prefix = cms/originals"]
  C --> G["Protect original + sizes"]
  F --> G
  G --> H["Write public derivatives"]
  H --> I["Persist status + full manifest"]
  I --> J{"Failure later?"}
  J -->|"Retry"| B
```

Thứ tự này bảo đảm nếu lỗi giữa chừng, lần chạy sau ưu tiên private original
sạch, không lấy derivative vừa ghi ở `cms/media` làm nguồn.

### Cách chạy

```bash
cd apps/store

# Chỉ xem, không ghi
DRY_RUN=1 BACKFILL_LIMIT=1 \
  pnpm exec payload run scripts/backfill-image-protection.ts

# Một media
BACKFILL_MEDIA_ID=8 \
  pnpm exec payload run scripts/backfill-image-protection.ts

# Xử lý lại ảnh đã bảo vệ sau khi đổi engine/cấu hình
BACKFILL_INCLUDE_PROTECTED=1 BACKFILL_MEDIA_ID=8 \
  pnpm exec payload run scripts/backfill-image-protection.ts

# Giới hạn số lượng
BACKFILL_LIMIT=25 \
  pnpm exec payload run scripts/backfill-image-protection.ts
```

Nếu private original đã bị phiên bản cũ ghi đè bằng ảnh watermark, cần khôi
phục từ nguồn sạch trước khi backfill. Chỉ chạy backfill không thể khôi phục
byte gốc đã mất.

## 6. Bảo mật và trust boundaries

- Seed chỉ đọc filename đã đăng ký trong `apps/medusa/seed-assets/in-between`.
  Không đọc đường dẫn tuyệt đối do metadata cung cấp.
- URL `/products/in-between/<file>` và
  `https://bibae-seed.local/in-between/<file>` được map về file seed local,
  không fetch URL.
- URL ngoài chỉ được tải khi nằm trong
  `MEDUSA_MEDIA_FETCH_ALLOWED_ORIGINS` hoặc media base đã cấu hình.
- Chặn protocol không phải HTTP/HTTPS, URL có credentials, private/metadata
  address, redirect, timeout và response quá lớn.
- SVG từ admin media route được trả dạng `attachment`,
  `application/octet-stream`, `nosniff`, CSP `sandbox`; raster an toàn vẫn
  inline cho admin.
- Xóa media luôn dọn public derivatives, kể cả khi
  `IMAGE_PROTECTION_URL` đã bị gỡ để rollback.

## 7. Cấu hình

### Engine

| Biến                             | Ý nghĩa                        | Mặc định trong compose                             |
| -------------------------------- | ------------------------------ | -------------------------------------------------- |
| `BIBAE_ENV`                      | Môi trường                     | `development` local, `production` deploy           |
| `BIBAE_API_KEY`                  | API key bảo vệ endpoint        | Bắt buộc ở production                              |
| `BIBAE_WATERMARK_SECRET`         | Secret ký provenance           | Bắt buộc ≥32 byte, không dùng default ở production |
| `BIBAE_WATERMARK_KEY_ID`         | Key ID                         | `local-v1` / `prod-v1`                             |
| `BIBAE_DETECTOR_MODE`            | `imagesorcery` hoặc `disabled` | `imagesorcery`                                     |
| `BIBAE_IMAGESORCERY_URL`         | Detector MCP URL               | `http://imagesorcery:8000/mcp`                     |
| `BIBAE_DETECTOR_TIMEOUT_SECONDS` | Timeout detector               | `60`                                               |
| `BIBAE_INVISIBLE_WATERMARK`      | Bật/tắt provenance             | `false` production, `true` local                   |
| `BIBAE_WATERMARK_D1`             | Cường độ watermark ẩn          | `35`                                               |
| `BIBAE_WATERMARK_D2`             | Tham số phụ của thuật toán     | `0`                                                |
| `BIBAE_WATERMARK_ECC_BYTES`      | Sửa lỗi Reed-Solomon           | `32`                                               |
| `BIBAE_WATERMARK_COLOR_MODE`     | `rgb` hoặc `luminance`         | `rgb`                                              |
| `BIBAE_LOGO_PATH`                | Logo custom                    | `/app/assets/logo.png`                             |
| `BIBAE_MAX_UPLOAD_BYTES`         | Giới hạn file                  | 50 MB                                              |
| `BIBAE_MAX_MASTER_SIDE`          | Cạnh dài tối đa                | 3840                                               |
| `BIBAE_MIN_VERIFIABLE_WIDTH`     | Ngưỡng verify                  | 640                                                |

Boolean parser chấp nhận `1/0`, `true/false`, `yes/no`, `on/off`.
Giá trị sai chính tả như `ture` làm service fail startup thay vì lặng lẽ tắt
bảo vệ.

### Store / Payload

| Biến                                       | Ý nghĩa                                                                 |
| ------------------------------------------ | ----------------------------------------------------------------------- |
| `IMAGE_PROTECTION_URL`                     | URL engine; bỏ trống để tắt hook                                        |
| `IMAGE_PROTECTION_API_KEY`                 | API key gửi engine                                                      |
| `IMAGE_PROTECTION_TIMEOUT_MS`              | Timeout client, hiện là `180000`                                        |
| `IMAGE_PROTECTION_ALLOW_UNPROTECTED`       | Chỉ bật cho pipeline ngoài có kiểm soát                                 |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`    | S3-compatible storage: local MinIO, production Cloudflare R2            |
| `S3_ORIGINALS_BUCKET`                      | Bucket private riêng cho original khi dùng R2; bắt buộc trên production |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Credentials                                                             |

Client timeout 180 giây lớn hơn detector timeout 60 giây để còn thời gian
render, embed/self-verify và truyền ảnh.

### Medusa media fetch

| Biến                                 | Ý nghĩa                                   |
| ------------------------------------ | ----------------------------------------- |
| `MEDUSA_MEDIA_FETCH_ALLOWED_ORIGINS` | Origin allowlist, phân tách bằng dấu phẩy |
| `MEDUSA_MEDIA_FETCH_ALLOW_PRIVATE`   | Chỉ bật cho môi trường nội bộ có chủ đích |
| `MEDUSA_MEDIA_FETCH_MAX_BYTES`       | Giới hạn response tải về                  |
| `MEDUSA_MEDIA_FETCH_TIMEOUT_MS`      | Timeout tải URL ngoài                     |
| `BIBAE_SEED_MEDIA_DIR`               | Override thư mục seed khi cần             |

## 8. Cách dùng local

### 8.1 Khởi động

```bash
# Engine + detector
cd services/image-protection
docker compose up -d --build

# Medusa
cd apps/medusa
pnpm dev

# Storefront + Payload
cd apps/store
pnpm dev
```

URL local:

| Service           | URL                     |
| ----------------- | ----------------------- |
| Storefront        | `http://localhost:8000` |
| Medusa            | `http://localhost:9100` |
| Protection engine | `http://127.0.0.1:8090` |
| imgproxy          | `http://localhost:8081` |
| MinIO S3          | `http://localhost:9000` |

Kiểm tra engine:

```bash
curl http://127.0.0.1:8090/healthz
```

Kết quả local mong đợi có `custom_logo: true` và
`invisible_watermark: false`.

### 8.2 Seed catalog BIBAE

```bash
cd apps/medusa
pnpm seed:bibae
```

Seed ảnh nằm trong `apps/medusa/seed-assets/in-between`, không nằm trong
`apps/store/public`.

### 8.3 Bật invisible provenance

Chỉ bật khi đã chấp nhận đánh đổi chất lượng và đã kiểm thử verify:

```bash
cd services/image-protection
BIBAE_INVISIBLE_WATERMARK=true docker compose up -d image-protection
```

Sau đó chạy lại backfill với `BACKFILL_INCLUDE_PROTECTED=1` để media mới có
`status=protected` và `watermarkId`.

### 8.4 Gọi thử protect API

```bash
curl -D /tmp/bibae-headers.txt \
  -o /tmp/bibae-protected.png \
  -H "x-api-key: local-development-key" \
  -F "file=@apps/medusa/seed-assets/in-between/bb-01.jpg" \
  -F "profile=ecommerce" \
  -F "visible_mode=auto" \
  http://127.0.0.1:8090/v1/protect
```

Đọc `X-BIBAE-Manifest-Id` trong `/tmp/bibae-headers.txt`, rồi tải full
manifest:

```bash
curl -H "x-api-key: local-development-key" \
  http://127.0.0.1:8090/v1/manifests/<manifest-id>
```

## 9. Kiểm thử

```bash
# Python engine
cd services/image-protection
python3 -m pip install -e '.[dev]'
python3 -m pytest -q

# Medusa media tests
cd apps/medusa
./node_modules/.bin/tsx --test \
  src/lib/media/product-media-updates.test.ts \
  src/lib/media/medusa-media.test.ts \
  src/lib/media/seed-media.test.ts \
  src/lib/media/remote-media.test.ts \
  src/api/admin/media/route.test.ts

# Store media tests
cd apps/store
../medusa/node_modules/.bin/tsx --test \
  src/collections/Media.test.ts \
  src/lib/image-protection/client.test.ts \
  src/lib/image-protection/policy.test.ts \
  src/lib/image-protection/protection-state.test.ts \
  src/lib/image-protection/protect-media.test.ts \
  src/lib/image-protection/protect-media.integration.test.ts \
  src/lib/image-protection/protect-media.client-upload.test.ts \
  src/lib/image-protection/protect-media.delete-disabled.test.ts
```

Các vùng đã có regression test:

- update product idempotent và không tạo event loop;
- private prefix cho server/client/legacy upload;
- original và size buffers được giữ private;
- backfill đọc raw prefix cho legacy;
- `visible_only` không có watermark ID;
- verify trả `status=disabled`;
- seed path traversal và URL fetch allowlist;
- manifest header ≤16 KB và full audit manifest;
- custom logo tint và asset load;
- SVG attachment, xóa derivative khi tắt feature flag.

## 10. Vận hành production

1. Build image có chứa `services/image-protection/assets/logo.png`.
2. Đặt `BIBAE_API_KEY`, `BIBAE_WATERMARK_SECRET` và
   `BIBAE_WATERMARK_KEY_ID` hợp lệ.
3. Giữ `BIBAE_DETECTOR_TIMEOUT_SECONDS=60` và
   `IMAGE_PROTECTION_TIMEOUT_MS=180000` để tránh timeout chồng nhau.
4. Quyết định rõ `IMAGE_PROTECTION_INVISIBLE_WATERMARK`:
   - `false`: trạng thái trung thực là `visible_only`;
   - `true`: phải kiểm tra chất lượng và verify trước khi bật.
5. Với R2, tạo bucket `S3_ORIGINALS_BUCKET` ở chế độ private và cấu hình CORS
   cho client upload; không gắn public custom domain cho bucket này.
6. Không publish bucket policy cho `cms/originals`; chỉ public `cms/media`
   trên bucket public/CDN.
7. Backup private originals trước khi migrate.
8. Nếu dữ liệu cũ bị lỗi "private original đã watermark", khôi phục từ nguồn
   sạch rồi mới backfill.
9. Theo dõi full manifest trên work volume; engine tự dọn manifest cũ hơn
   30 ngày, còn Payload giữ bản full manifest theo media record.

## 11. Troubleshooting

| Triệu chứng                                              | Nguyên nhân thường gặp                                   | Cách xử lý                                                                   |
| -------------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Media là `visible_only`                                  | Invisible watermark đang tắt                             | Đúng thiết kế; bật cấu hình và backfill nếu cần provenance                   |
| Verify trả `status=disabled`                             | Ảnh không có provenance                                  | Không coi là ảnh đã nhúng watermark ẩn                                       |
| `Private original is missing`                            | DB trỏ private nhưng object thiếu/hỏng                   | Khôi phục original sạch rồi backfill                                         |
| Log `Syncing updated product` lặp                        | Update không idempotent hoặc media metadata còn thay đổi | Kiểm tra `buildProductMediaUpdates`; chỉ update khi dữ liệu thực sự khác     |
| Ảnh mờ sau imgproxy                                      | Quality preset thấp                                      | Kiểm tra preset imgproxy; local đang dùng WebP 92/AVIF 80                    |
| `BIBAE_INVISIBLE_WATERMARK=ture` làm service không start | Strict boolean parser                                    | Sửa thành `true`/`false`                                                     |
| Client upload tạo public clean file                      | Prefix admin bị sai hoặc hook chưa chạy                  | Kiểm tra field `prefix` trả `cms/originals` cho admin và hook private writes |
| Header manifest quá lớn                                  | Filename/warnings/detection quá lớn                      | Engine compact detection, truncate text, giới hạn 15 KB                      |

## 12. Giới hạn và lưu ý

- Chưa deploy production. Các kiểm chứng trên là local.
- Chưa có failure-injection test tự động cho mọi điểm dừng của backfill; đã
  verify thủ công bằng backfill thật và dry-run legacy.
- Full repo vẫn có lỗi type/build có sẵn ngoài phạm vi media: Payos types,
  email templates và thiếu declaration của `qs`. Các file media thay đổi
  không có lỗi type mới trong các lần kiểm tra scoped.
- Các file untracked cần được đưa vào commit khi phát hành:
  `apps/medusa/seed-assets/`, `services/image-protection/assets/`, cùng
  source/test mới của image protection.

## 13. File chính

| Khu vực                | File                                                               |
| ---------------------- | ------------------------------------------------------------------ |
| Engine semantics       | `services/image-protection/src/biba_image_protection/engine.py`    |
| API/manifest transport | `services/image-protection/src/biba_image_protection/api.py`       |
| Logo rendering         | `services/image-protection/src/biba_image_protection/rendering.py` |
| Env parsing            | `services/image-protection/src/biba_image_protection/settings.py`  |
| Payload hook           | `apps/store/src/lib/image-protection/protect-media.ts`             |
| Prefix/admin upload    | `apps/store/src/collections/Media.ts`                              |
| Full manifest client   | `apps/store/src/lib/image-protection/client.ts`                    |
| Backfill               | `apps/store/scripts/backfill-image-protection.ts`                  |
| Medusa media sync      | `apps/medusa/src/workflows/steps/upload-product-media.ts`          |
| Idempotent updates     | `apps/medusa/src/lib/media/product-media-updates.ts`               |
| Seed trust boundary    | `apps/medusa/src/lib/media/seed-media.ts`                          |
| URL fetch guard        | `apps/medusa/src/lib/media/remote-media.ts`                        |
