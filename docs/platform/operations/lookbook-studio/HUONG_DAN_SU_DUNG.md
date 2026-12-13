# Hướng dẫn sử dụng Lookbook Studio

Tài liệu dành cho biên tập viên tạo và xuất bản lookbook trên production.

- CMS: https://bibaestudios.com/admin
- Medusa Admin: https://ecom.bibaestudios.com/app
- Trang lookbook: `https://bibaestudios.com/{locale}/{country}/lookbooks/{slug}`

Ví dụ: `/vi/vn/lookbooks/in-between`, `/en/vn/lookbooks/in-between`.

## 1. Trước khi bắt đầu

Cần có sẵn:

1. **Collection trong Medusa** nếu muốn landing page hiển thị tên collection và search theo collection.
   - Vào Medusa Admin → Products → Collections.
   - Tạo hoặc chọn collection, thêm sản phẩm cần bán.
   - Sao chép Collection ID dạng `pcol_...`.
2. **Sản phẩm trong Payload** đã đồng bộ với Medusa. Lookbook chỉ lưu tham chiếu sản phẩm, không sao chép giá hoặc tồn kho.
3. **Ảnh đã chuẩn bị**:
   - Ảnh model: cutout full-body, nền trong suốt, định dạng PNG hoặc WebP.
   - Ảnh bìa: ảnh đại diện lookbook.
   - Ảnh sản phẩm (nếu có): nên là ảnh editorial đã tách nền, không dùng ảnh catalogue còn phông.
   - Không dùng ảnh JPEG cho model vì không có kênh alpha.
4. **Quyền CMS**. Người dùng đã đăng nhập CMS mới tạo và sửa lookbook.

Auto cutout hiện **chưa bật trên production**. Không chờ hệ thống tự tách nền; phải chuẩn bị cutout trước khi upload.

## 2. Tạo và kiểm tra Media

1. Vào **Collections → Media → Create New**.
2. Upload ảnh và nhập **Alt Text**.
3. Chọn **Purpose** (cột bên phải). Các ô chọn ảnh của lookbook chỉ liệt kê đúng loại:
   - `Lookbook model cutout`: ảnh model PNG/WebP nền trong suốt. Chỉ loại này hiện ở ô **Full-body transparent model image**.
   - `Lookbook cover`: ảnh bìa. Chỉ loại này hiện ở ô **Cover image**.
   - `Lookbook product cutout`: ảnh sản phẩm đã tách nền cho rail sản phẩm. Chỉ loại này hiện ở ô **Editorial image**.
   - `Product photo`: ảnh sản phẩm bán hàng. Ảnh upload từ Medusa Admin tự nhận loại này.
   - `Website content`: mặc định cho ảnh trang, bài viết, logo.
   - `Archived`: ảnh đã được thay, giữ lại để không làm hỏng link cũ (giỏ hàng, bài viết).
4. Chọn **Watermark profile**:
   - `Editorial / Luxury` cho ảnh model và ảnh editorial.
   - `E-commerce` cho ảnh sản phẩm thông thường.
5. Lưu và chờ xử lý bảo vệ ảnh.
6. Kiểm tra **Protection status**:
   - `protected` hoặc `visible_only`: có thể đưa vào lookbook.
   - `manual_review`: cần xử lý thủ công.
   - `pending`, `failed`, `unprotected`: chưa thể publish.

Nếu thay ảnh hoặc đổi profile, phải upload/lưu lại và kiểm tra lại trạng thái. Approval trong lookbook gắn với đúng revision của media.

**Đổi Purpose của ảnh đã được lookbook dùng sẽ lưu lại media, nên approval của ảnh đó thành `ASSET_QA_STALE`.** Đặt Purpose đúng ngay lúc upload. Nếu ảnh đã nằm trong lookbook với Purpose không khớp, ô chọn sẽ báo lựa chọn không hợp lệ khi publish; chọn lại đúng ảnh thay vì đổi Purpose của ảnh sản phẩm.

## 3. Tạo lookbook

Vào **BiBae Lookbook Studio → Lookbooks → Create New**.

### Tab General

- **Title**: tên lookbook, có bản dịch theo locale.
- **Description**: mô tả ngắn, có bản dịch theo locale. Landing page dùng nội dung này.
- **Cover image**: ảnh bìa bắt buộc.
- **Season**: ví dụ `SS27`, chỉ để hiển thị.
- **Campaign label**: nhãn chiến dịch, có bản dịch.
- **Medusa Collection ID**: dán `pcol_...`. Trường này không bắt buộc để publish, nhưng cần để:
  - Landing page lấy tên collection từ Medusa.
  - Search lookbook theo tên collection.
- **Content kind**: chọn `Runway` cho trải nghiệm hiện tại.
- **Theme**: `Studio light` hoặc `Studio dark`.
- **Presentation**:
  - `Infinite loop`: bật khi có từ 3 look trở lên.
  - `Motion preset`: `Runway v1`.

### Tab Looks

Mỗi look cần:

- **Title** và **Model image alt text**: bắt buộc, có bản dịch.
- **Full-body transparent model image**: ảnh model PNG/WebP trong suốt.
- **Caption**: mô tả ngắn, có bản dịch.
- **Products**: chọn sản phẩm trong Payload, tối đa 6 sản phẩm/look.
  - Có thể thêm `Medusa Variant ID hint` nếu muốn gợi ý một variant cụ thể.
  - `Editorial image`: ảnh editorial đã bảo vệ, dùng trong rail sản phẩm.
- **Editorial only**: bật nếu look không bán hàng. Khi bật, look không cần sản phẩm và không hiện CTA mua.

Giới hạn: tối đa 24 look/lookbook. `lookKey` tự sinh và giữ ổn định khi đổi thứ tự.

### Tab SEO

Điền meta title và meta description cho từng locale. Nếu để trống, hệ thống dùng title/description của lookbook.

### Lưu bản nháp

Lưu trước khi dùng các nút review trong sidebar. Chưa cần hoàn thiện mọi locale ngay, nhưng locale nào thiếu title, alt hoặc look title có thể bị chặn publish.

## 4. Kiểm tra và duyệt ảnh

Trong sidebar **Lookbook Studio**:

1. Bấm **Check readiness**.
2. Nếu báo blocker, sửa trường tương ứng rồi lưu và kiểm tra lại.
3. Với từng ảnh, kiểm tra:
   - Đúng vai trò: cover, model hoặc product editorial.
   - Trạng thái bảo vệ ảnh.
   - Cạnh cutout không còn phông, không mất phụ kiện, không có khung trắng.
4. Bấm **Approve revision** cho từng ảnh đạt yêu cầu. Bấm **Reject** nếu chưa đạt.
5. Sau khi thay ảnh, revision thay đổi và approval cũ hết hiệu lực; phải duyệt lại.

Nút **Duplicate draft** tạo bản nháp mới với slug và look key mới, đồng thời đặt lại toàn bộ duyệt ảnh. Dùng nút này để làm mùa mới mà không ảnh hưởng lookbook đang chạy.

## 5. Xem trước và publish

1. Dùng **Preview** của Payload để xem bản nháp. Preview có xác thực, `no-store` và `noindex`.
2. Khi readiness báo **Ready to publish**, dùng hành động **Publish** native của Payload.
3. Không sửa trực tiếp `releaseMedia` hoặc các trường kỹ thuật read-only.

Publish kiểm tra lại toàn bộ dữ liệu phía server. Nếu có lỗi, lookbook vẫn là draft và thông báo blocker xuất hiện.

### Các lỗi thường gặp

| Mã lỗi                                     | Cách xử lý                                                                      |
| ------------------------------------------ | ------------------------------------------------------------------------------- |
| `LOCALE_REQUIRED`                          | Điền title, slug, look title và alt cho locale đang publish.                    |
| `COVER_REQUIRED` / `MEDIA_REQUIRED`        | Chọn cover hoặc ảnh model còn thiếu.                                            |
| `LOOK_REQUIRED` / `LOOK_LIMIT`             | Thêm ít nhất 1 look; tối đa 24 look.                                            |
| `PRODUCTS_REQUIRED`                        | Thêm sản phẩm hoặc bật `Editorial only` cho look không bán hàng.                |
| `PRODUCT_MAPPING_INVALID`                  | Chọn lại sản phẩm còn tồn tại và đã liên kết Medusa.                            |
| `VARIANT_MISMATCH`                         | Variant hint không thuộc sản phẩm đã chọn.                                      |
| `PROTECTION_DISABLED` / `MISSING_MANIFEST` | Upload lại media để engine bảo vệ ảnh tạo manifest.                             |
| `MEDIA_MANUAL_REVIEW`                      | Xử lý media đang ở trạng thái manual review.                                    |
| `ORIGINAL_NOT_PRIVATE`                     | Không dùng URL private/original; dùng media derivative hợp lệ.                  |
| `ALPHA_INVALID`                            | Model image phải là PNG hoặc WebP.                                              |
| Ô chọn ảnh báo "lựa chọn không hợp lệ"     | Ảnh có Purpose không khớp ô (ví dụ ảnh sản phẩm làm model); chọn ảnh đúng loại. |
| `DIMENSIONS_INVALID`                       | Media thiếu kích thước hợp lệ; upload lại file.                                 |
| `ASSET_QA_STALE`                           | Media đã đổi sau khi duyệt; duyệt lại revision mới.                             |
| `COMMERCE_UNAVAILABLE`                     | Kiểm tra Medusa rồi thử lại; không publish khi không kiểm chứng được sản phẩm.  |
| `PRODUCT_OUT_OF_STOCK`                     | Cảnh báo, không chặn publish; kiểm tra tồn kho trước khi chạy chiến dịch.       |

## 6. Sau khi publish

- Trang chi tiết: `/{locale}/{country}/lookbooks/{slug}`.
- Trang index: `/{locale}/{country}/lookbooks`. Search hỗ trợ tiêu đề, slug và tên collection.
- Landing page tự lấy **lookbook published được cập nhật gần nhất** và nhúng runway thật. Không cần thêm block thủ công.
- Tên collection trên landing page lấy từ Medusa theo `Medusa Collection ID`; nếu không có collection, hệ thống dùng title của lookbook.
- Mô tả và nội dung localized lấy theo locale trên URL. Tên collection là dữ liệu Medusa, không có bản dịch riêng trong lookbook.
- Cache có thể phục vụ một bản cũ trong thời gian rất ngắn sau publish. Không cần restart container; tải lại sau vài giây nếu cần kiểm tra.

Slug nên dùng chữ thường, số và dấu gạch ngang, ví dụ `in-between`. Slug không tự đổi theo collection.

## 7. Chỉnh sửa, lưu trữ và nhân bản

- **Chỉnh sửa**: lưu draft, kiểm tra lại readiness, duyệt lại ảnh nếu revision đổi, rồi publish.
- **Nhân bản**: dùng **Duplicate draft**. Bản mới không kế thừa approval.
- **Lưu trữ**: điền `Archived at` ở sidebar. Lookbook rời khỏi index nhưng URL trực tiếp vẫn còn. Xoá ngày để đưa lại index.
- **Xoá**: chỉ xoá khi chắc chắn; thao tác này có thể ảnh hưởng URL và cache công khai.

## 8. Giới hạn hiện tại

- Auto cutout chưa bật trên production; phải chuẩn bị cutout thủ công.
- Chưa có bulk upload, scheduled publish, private staging hoặc Media Review UI riêng.
- Chưa kiểm tra pixel alpha tự động; MIME PNG/WebP chỉ là điều kiện kỹ thuật, biên tập viên vẫn phải QA bằng mắt.
- Chưa có multi-item cart. Mỗi look thêm từng sản phẩm/variant.
- Giá và tồn kho luôn lấy từ Medusa theo region. Khi Medusa lỗi, hệ thống không hiển thị giá giả và CTA mua có thể bị vô hiệu hoá.
- Không thêm wishlist giả hoặc dữ liệu minh hoạ vào production.

## 9. Checklist trước khi publish

- [ ] Collection ID đúng và sản phẩm đã có trong Medusa.
- [ ] Cover, model và editorial image đã upload với đúng **Purpose** (`Lookbook cover`, `Lookbook model cutout`, `Lookbook product cutout`).
- [ ] Model image là PNG/WebP trong suốt, full-body, không còn phông hoặc mất phụ kiện.
- [ ] Title, description, alt, look title và SEO đã có cho locale cần publish.
- [ ] Mỗi look bán hàng có sản phẩm; look không bán hàng đã bật `Editorial only`.
- [ ] Readiness không còn blocker và mọi ảnh đã được approve đúng revision.
- [ ] Preview đúng trên desktop và mobile.
- [ ] Sau publish, kiểm tra lại URL, landing page, search và giá/variant theo region.
