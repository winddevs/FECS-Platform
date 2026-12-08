# BiBae Editorial Storefront V2

**Design feedback & implementation specification**  
Phiên bản 1.0 · 08/12/2026 · Đề xuất chờ phê duyệt

## 1. Mục tiêu và phạm vi

Chuyển landing page BiBae Studios từ bố cục thương mại điện tử thông thường sang trải nghiệm **image-first fashion editorial**, lấy cảm hứng từ COS nhưng giữ nhận diện và nội dung riêng của BiBae. Hình ảnh campaign phải lớn, sát mép, có nhịp điệu như tạp chí thời trang; khách vẫn dễ dàng đi từ khám phá đến mua sắm.

Tham chiếu: https://www.cos.com/en-ww/women và https://bibaestudios.com/vi/vn. Tài liệu tổng hợp feedback thiết kế đã trao đổi; các thông số là đề xuất mới, không phải CSS đo trực tiếp từ COS. Chưa audit repository, DOM, CMS schema hoặc hiệu năng thực tế. Agent cần xác minh trước khi sửa.

**Phạm vi ưu tiên:** landing page, các block editorial, responsive media, cấu hình Payload CMS và liên kết commerce hiện có. Không tự ý đổi checkout, catalog, giá, tồn kho, authentication, SEO URL hoặc các trang khác.

## 2. Feedback thiết kế và hành động

| Hạng mục             | Hướng xử lý                                                               | Ưu tiên |
| -------------------- | ------------------------------------------------------------------------- | ------- |
| Hero                 | Ảnh campaign lớn gần trọn viewport, full-bleed, CTA tối giản.             | P0      |
| Campaign IN BETWEEN  | Chuyển sang ảnh toàn chiều rộng hoặc hai ảnh editorial sát nhau.          | P0      |
| Marquee              | Bỏ khỏi landing page mới; không xoá dữ liệu hoặc block dùng ở trang khác. | P0      |
| Danh mục dạng tab    | Đề xuất thay bằng ảnh người mẫu khổ lớn, có link danh mục.                | P1      |
| Sản phẩm mới         | Giữ chức năng mua sắm, đưa xuống sau lookbook nếu nội dung phù hợp.       | P1      |
| Vì sao chọn BiBae    | Biên tập thành câu chuyện chất liệu, thiết kế và thương hiệu.             | P1      |
| Lookbook             | Tạo editorial có thể mua sắm; giữ nhận diện riêng của BiBae.              | P1      |
| Typography, hiệu ứng | Giảm chữ, viền, card bo góc và chuyển động trang trí.                     | P0      |

Nguyên tắc: ảnh là nội dung chính; chữ và CTA bổ trợ; không sao chép logo, ảnh, nội dung hay nhận diện của COS. Dùng ảnh chính thức của BiBae khi publish. Không dùng ảnh AI minh họa như ảnh sản phẩm thật.

## 3. Bố cục landing page đề xuất

| Thứ tự | Section                  | Hành vi mong muốn                                     |
| ------ | ------------------------ | ----------------------------------------------------- |
| 01     | Header + Immersive Hero  | Header hiện có, ảnh lớn, tên campaign, một CTA chính. |
| 02     | Collection Campaign      | Full-bleed hoặc split 50:50; caption gọn.             |
| 03     | Shop by Category         | 2–3 ảnh editorial lớn, liên kết danh mục thực.        |
| 04     | Shoppable Lookbook       | Ảnh outfit, dẫn đến lookbook hoặc sản phẩm tương ứng. |
| 05     | New Arrivals             | Grid/rail tối giản, giữ giá và dữ liệu sản phẩm thật. |
| 06     | Material & Brand Stories | Ảnh chi tiết chất liệu, nội dung ngắn, CTA tùy chọn.  |
| 07     | Footer                   | Giữ navigation, chính sách, liên hệ hiện có.          |

**Nhịp điệu hình ảnh:** full-bleed → split editorial → category grid → lookbook → product rail → brand story. Có thể đổi thứ tự trong CMS. Không bắt buộc sử dụng mọi block cho mỗi campaign. IN BETWEEN chỉ là ví dụ, không hardcode tên bộ sưu tập.

## 4. Responsive layout và visual tokens

| Thành phần               | Desktop                                    | Mobile                                     |
| ------------------------ | ------------------------------------------ | ------------------------------------------ |
| Hero                     | 100% chiều rộng, 90–100% viewport khả dụng | 100% chiều rộng, 80–90% viewport khả dụng  |
| Split editorial          | 50:50 hoặc 60:40                           | Một ảnh chủ đạo hoặc xếp dọc theo cấu hình |
| Full-bleed campaign      | 100% chiều rộng                            | 100% chiều rộng                            |
| Category grid            | 2–3 cột; tỷ lệ 2:3 hoặc 3:4                | 1–2 cột; tỷ lệ 3:4                         |
| Product grid             | 3–4 cột hoặc rail                          | 2 cột hoặc rail                            |
| Khoảng cách ảnh campaign | 0–4 px                                     | 0–4 px                                     |
| Bo góc ảnh editorial     | 0 px                                       | 0 px                                       |
| Padding ngang full-bleed | 0 px                                       | 0 px                                       |

Viewport khả dụng = chiều cao vùng nhìn trừ header/announcement nếu chúng chiếm chỗ trong flow. Ưu tiên `svh` có fallback thích hợp; không ép tỷ lệ khiến ảnh mất chi tiết. Ví dụ desktop 1440 px: split 50:50, gutter 0 → mỗi ảnh 720 px.

Đề xuất tokens: breakpoint desktop từ 1024 px, tablet 768–1023 px, mobile dưới 768 px (ưu tiên token dự án nếu đã có); nền trung tính, chữ đen/xám theo design system hiện tại; border radius editorial 0; khoảng cách section 48–96 px desktop và 24–48 px mobile, trừ các campaign liền nhau. CTA dạng text link hoặc nút viền đơn giản, có focus rõ và vùng chạm đủ lớn.

**Full-bleed:** triển khai ở page layout, ngoài container giới hạn chiều rộng nội dung; không dùng global `overflow-x: hidden` để che lỗi tràn. Giữ container riêng cho text, header và footer khi cần. Dùng CSS grid/flex, `min-width: 0`, không hardcode kích thước 1440 px. Chỉ dùng `object-fit: cover` khi crop đã được duyệt; hỗ trợ contain/auto khi cần giữ toàn bộ trang phục.

## 5. Chất lượng ảnh và media pipeline

| Loại media          | Kích thước nguồn khuyến nghị |
| ------------------- | ---------------------------: |
| Full-width hero     |               3840 × 2400 px |
| Split editorial     |               1800 × 2400 px |
| Mobile campaign     |               1440 × 1920 px |
| Category editorial  |               1600 × 2400 px |
| Product photography |               1800 × 2400 px |
| Lookbook            |               1800 × 2700 px |

Đây là kích thước nguồn mục tiêu, không phải kích thước file bắt buộc gửi đến browser. Không upscale ảnh thiếu độ phân giải để giả lập chất lượng. Cần kiểm tra crop tại các tỷ lệ hiển thị thực tế.

- Giữ master gốc chất lượng cao; tạo variants từ master, không encode nối tiếp từ ảnh đã nén.
- Dùng AVIF/WebP có fallback phù hợp; responsive `srcset` và `sizes`, ví dụ 480/768/1024/1440/1920/2560/3840 px tùy block và nguồn. Không tạo variant lớn hơn nguồn.
- Desktop/mobile art direction qua `picture` hoặc cơ chế tương đương; focal point theo trục x/y và riêng từng thiết bị nếu cần.
- Giữ màu sRGB nhất quán, chi tiết vải, đường may, phom và tông da; kiểm tra banding, ringing, blur, crop ở DPR 1×/2×.
- Hero LCP không lazy-load; ưu tiên tải đúng ảnh hero đang hiển thị, không preload tất cả ảnh. Lazy-load ảnh bên dưới; khai báo width/height hoặc aspect-ratio để tránh CLS.
- CDN/cache theo URL versioned; khi media hoặc watermark thay đổi phải có cơ chế invalidation/versioning.
- Watermark nếu đang áp dụng: giữ master riêng, overlay nhẹ theo quy chuẩn BiBae, encode một lần khi xuất derivative; không làm giảm độ nét. Đề xuất logo 5–8% chiều ngang, opacity 25–35%, cách mép 3–5%, điều chỉnh theo nền và crop. Không áp dụng mặc định nếu policy hiện tại không yêu cầu.

## 6. Editorial blocks trong Payload CMS

Tái sử dụng các block tương đương đang tồn tại trước khi tạo block mới. Tên dưới đây là tên logic đề xuất, agent phải map sang convention repository.

| Block                 | Trách nhiệm                               | Ưu tiên |
| --------------------- | ----------------------------------------- | ------- |
| ImmersiveHero         | Hero gần full viewport, ảnh/video và CTA. | P0      |
| SplitEditorial        | Hai ảnh lớn 50:50, caption/CTA.           | P0      |
| FullBleedCampaign     | Campaign sát mép, ảnh desktop/mobile.     | P0      |
| EditorialCategoryGrid | Danh mục theo ảnh editorial.              | P1      |
| AsymmetricEditorial   | Bố cục 60:40 hoặc đảo chiều.              | P1      |
| ShoppableLookbook     | Outfit, link lookbook/product.            | P1      |
| EditorialProductRail  | Danh sách sản phẩm lấy dữ liệu commerce.  | P1      |
| BrandStatement        | Thông điệp ngắn, hình tùy chọn.           | P1      |
| MaterialStory         | Câu chuyện chất liệu và thiết kế.         | P2      |
| CampaignFilm          | Video campaign, poster và controls.       | P2      |

### Hợp đồng cấu hình chung

| Field logic                     | Kiểu / yêu cầu                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------ |
| media.desktop / media.mobile    | Quan hệ media; desktop bắt buộc cho block ảnh, mobile tùy chọn với fallback.   |
| alt / focalPoint                | Alt text theo locale; focal point x/y 0–1, mặc định giữa.                      |
| layout / height / aspectRatio   | Enum có giới hạn; fullBleed, contained, split, asymmetric; preset responsive.  |
| fit / mobileLayout              | cover hoặc contain; single/stack theo block.                                   |
| eyebrow / heading / description | Nội dung localized, tùy chọn; heading có thứ bậc semantic.                     |
| textPlacement / textTheme       | Overlay hoặc below; left/center/right; sáng/tối có contrast.                   |
| cta                             | Nhãn localized, loại đích và tham chiếu hợp lệ; không hiển thị nếu thiếu đích. |
| enabled / blockId               | Bật/tắt, ID ổn định phục vụ tracking; thứ tự theo page builder.                |

CMS cần preview desktop/tablet/mobile trước publish, reordering, validation link/media, draft/publish theo quyền sẵn có. Với overlay chữ, editor phải kiểm tra contrast và vùng an toàn. Không tạo arbitrary CSS/HTML field làm phá layout hoặc gây XSS. Dùng migration tương thích ngược; giữ dữ liệu cũ để rollback.

## 7. Commerce, lookbook và tracking

Payload quản lý nội dung/editorial; Medusa tiếp tục là nguồn dữ liệu commerce nếu đúng kiến trúc hiện tại. Không nhân bản giá, tồn kho hoặc trạng thái bán vào CMS. Resolve product/collection ID bằng integration hiện có; dùng URL theo locale và market. CTA không được dẫn tới trang lỗi khi sản phẩm unavailable; sử dụng fallback đã định nghĩa.

Lookbook nên cho phép khám phá outfit và mua các sản phẩm BiBae. Phụ kiện thương hiệu bên ngoài, nếu được hỗ trợ và phê duyệt, phải phân biệt rõ, không hiển thị giá như sản phẩm BiBae, không đưa vào giỏ BiBae. Tracking click ngoài chỉ triển khai theo consent và chính sách analytics hiện có.

Đề xuất event: `editorial_impression`, `editorial_cta_click`, `category_click`, `lookbook_open`, `lookbook_product_click`, `external_accessory_click`. Thuộc tính tối thiểu: block_id, campaign_id, position, locale, device class, destination type. Không gửi dữ liệu cá nhân. Tận dụng event schema hiện có, tránh double-fire.

## 8. Kế hoạch giao Coding Agent

| Giai đoạn          | Deliverable                                                                                                             |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| PR-01 · Audit      | Inventory block, route, CSS container, media/CDN, CMS schema, commerce integration; baseline screenshot và performance. |
| PR-02 · Core       | Full-bleed layout, responsive media component, ImmersiveHero, SplitEditorial, FullBleedCampaign; test responsive.       |
| PR-03 · CMS        | Cấu hình block, preview, validation, migration không phá dữ liệu; campaign draft.                                       |
| PR-04 · Experience | Category, lookbook, product rail, brand story; tích hợp tracking và commerce hiện có.                                   |
| PR-05 · Release    | Visual QA, performance, accessibility, regression commerce, rollout có rollback.                                        |

Agent cần đọc repository và các convention trước; báo cáo file/module sẽ sửa, tái sử dụng component có sẵn, tránh refactor ngoài phạm vi. Tách PR nhỏ; không deploy production hoặc publish campaign nếu chưa được duyệt. Có feature flag hoặc phiên bản layout cũ để rollback.

## 9. Acceptance criteria / Definition of Done

| ID    | Tiêu chí nghiệm thu                                                                                                                                                                                 |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01 | Hero và campaign sát hai mép ở 360, 390, 768, 1024, 1440, 1920 px; không có horizontal scroll.                                                                                                      |
| AC-02 | Hero chiếm vùng nhìn theo preset đã thống nhất; CTA thấy được, không bị header che.                                                                                                                 |
| AC-03 | Ảnh mobile đúng art direction hoặc fallback; không crop mất chi tiết quan trọng khi duyệt.                                                                                                          |
| AC-04 | Hero tải đúng variant, không lazy-load; ảnh dưới fold lazy-load; không upscale master.                                                                                                              |
| AC-05 | Ảnh không mờ, không sai màu rõ rệt, watermark không làm mất chi tiết vải; duyệt bằng ảnh thật ở DPR 1×/2×.                                                                                          |
| AC-06 | CMS chỉnh media, focal point, text, CTA, layout, thứ tự; preview đúng và publish theo quyền.                                                                                                        |
| AC-07 | CTA và sản phẩm dẫn đúng route locale/market; cart, giá, tồn kho và navigation không regression.                                                                                                    |
| AC-08 | Keyboard/focus, alt text, heading hierarchy, contrast, reduced motion và controls video nếu có được kiểm tra.                                                                                       |
| AC-09 | Mục tiêu đề xuất tại p75 dữ liệu thực: LCP ≤ 2,5 s; CLS ≤ 0,1; INP ≤ 200 ms. Trước release dùng lab test có điều kiện cố định và so baseline; không tuyên bố đạt field metrics khi chưa có dữ liệu. |
| AC-10 | Screenshot baseline/after, test report, migration/rollback instructions và danh sách thay đổi đầy đủ.                                                                                               |

## 10. Quyết định cần xác nhận và giới hạn

- Phê duyệt thứ tự section, mức độ full-bleed, bỏ marquee và lựa chọn ảnh campaign thật.
- Xác nhận block/schema, image CDN, watermark policy, breakpoint và locale/market routing trong codebase.
- Xác nhận lookbook hiện có và phạm vi phụ kiện bên ngoài, analytics consent trước khi triển khai.
- Những giá trị kích thước, event name, schema, PR và ngưỡng hiệu năng là đề xuất để agent kiểm chứng; không phải kết quả audit kỹ thuật hay yêu cầu đã được chủ thương hiệu duyệt.

**Kết luận:** nâng cấp hệ thống editorial dùng lâu dài, không chỉ phóng to ảnh. Ưu tiên P0 để tạo khác biệt thị giác rõ rệt trước, sau đó mở rộng lookbook và nội dung quản trị động. Giữ BiBae là thương hiệu độc lập, COS chỉ là nguồn tham chiếu về ngôn ngữ hình ảnh.
