# Tài khoản đăng nhập local

Thông tin lấy từ cấu hình và script seed trong repository. Chỉ dùng cho môi trường local/demo.

## 1. Payload CMS

- URL: http://localhost:8000/admin
- Repo không seed sẵn tài khoản hoặc mật khẩu mặc định cho local dev.
- Nếu database chưa có user, mở `/admin` để thực hiện luồng tạo user đầu tiên của Payload.
- Nếu đã tạo user trước đó, đăng nhập bằng email và mật khẩu đã đặt.

| Role     | Quyền                                         |
| -------- | --------------------------------------------- |
| `admin`  | Truy cập CMS, quản trị nội dung và người dùng |
| `public` | Role mặc định; không được truy cập `/admin`   |

User đăng nhập CMS phải có role `admin`.

Script `apps/store/scripts/seed-cms-demo.ts` có thể tạo CMS admin khi được cung cấp `CMS_ADMIN_EMAIL`, `CMS_ADMIN_PASSWORD` và `CMS_API_KEY`; tài khoản/mật khẩu phụ thuộc các giá trị truyền vào lúc chạy script.

## 2. Medusa - local dev thông thường

Áp dụng sau khi chạy `node --run db:setup`.

- URL: http://localhost:9100/app
- Email: `admin@medusajs.com`
- Password: giá trị `MEDUSA_ADMIN_PASSWORD`
- Role: `ERP_ADMIN`

Tài khoản này được tạo hoặc cập nhật bởi `docker/db-setup.sh`.

## 3. Medusa - local Docker E2E

Áp dụng khi khởi động bằng:

```bash
bash docker/e2e/run.sh up
```

- URL: http://localhost:9100/app
- Mật khẩu chung cho các tài khoản demo: `Passw0rd!local`

| Email                       | Role                 | Phạm vi chính                                     |
| --------------------------- | -------------------- | ------------------------------------------------- |
| `admin@fashion.local`       | `ERP_ADMIN`          | Toàn quyền, gồm settings và phân role             |
| `procurement@fashion.local` | `PROCUREMENT`        | Nhà cung cấp, mua hàng, nhập hàng                 |
| `warehouse@fashion.local`   | `WAREHOUSE_MANAGER`  | Kho nguyên liệu, kiểm kê, điều chuyển, thành phẩm |
| `planner@fashion.local`     | `PRODUCTION_PLANNER` | BOM, routing, MRP, lệnh sản xuất                  |
| `cutter@fashion.local`      | `CUTTING_OPERATOR`   | Công đoạn cắt                                     |
| `sewer@fashion.local`       | `SEWING_OPERATOR`    | Công đoạn may                                     |
| `supervisor@fashion.local`  | `SEWING_SUPERVISOR`  | May và xử lý rework                               |
| `qc@fashion.local`          | `QC`                 | Kiểm tra chất lượng                               |
| `packer@fashion.local`      | `PACKING_OPERATOR`   | Đóng gói, nhận thành phẩm                         |
| `support@fashion.local`     | `CUSTOMER_SUPPORT`   | Đơn hàng, giao hàng, đổi trả, Messenger           |
| `finance@fashion.local`     | `FINANCE`            | Capture payment, hoàn tiền                        |
| `sre@fashion.local`         | `SRE`                | Operations, metrics, analytics                    |
| `norole@fashion.local`      | Không có role        | Tài khoản kiểm thử; bị từ chối ở các màn hình ERP |

Ngoài các role có tài khoản demo ở trên, hệ thống còn định nghĩa `WAREHOUSE_OPERATOR`, `COMMERCE_ADMIN` và `AUDITOR` nhưng không tạo sẵn tài khoản demo cho ba role này.

## Nguồn cấu hình

- `README.md`
- `docker/db-setup.sh`
- `docker/e2e/README.md`
- `docs/platform/operations/local-demo.md`
- `apps/medusa/src/scripts/seed-demo-users.ts`
- `apps/medusa/src/lib/authz/permissions.ts`
- `apps/store/src/collections/Users/index.ts`
- `apps/store/scripts/seed-cms-demo.ts`
