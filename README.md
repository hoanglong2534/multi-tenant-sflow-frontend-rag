# SFLOW · Giao diện web và trợ lý tri thức

SFLOW là hệ thống quản lý đề xuất và phê duyệt cho nhiều doanh nghiệp. Mỗi doanh nghiệp (tenant) quản lý cơ cấu tổ chức, phân quyền, biểu mẫu và quy trình riêng. Nhân viên có thể tạo phiếu từ biểu mẫu, theo dõi tiến độ xử lý và tra cứu tài liệu nội bộ qua trợ lý hỏi đáp có trích dẫn.

| Thành phần | Công nghệ | Vai trò |
| --- | --- | --- |
| [sflow-frontend](sflow-frontend/) | React, TypeScript, Vite | Giao diện quản trị nền tảng và không gian làm việc của từng doanh nghiệp |
| [sflow-rag](sflow-rag/) | Python 3.13, FastAPI, PostgreSQL, Redis | Quản lý kho tri thức, truy xuất tài liệu và tạo câu trả lời kèm nguồn |

Các API nghiệp vụ Java và cấu hình triển khai K3s nằm trong repository `multi-tenant-sflow-backend-infra`.

## Chạy thử giao diện

Dùng Node.js 22 và npm. Từ thư mục gốc của repository, chạy các lệnh sau để mở giao diện với dữ liệu giả lập. Chế độ này chạy độc lập với backend và RAG.

```bash
cd sflow-frontend
npm ci
npm run dev
```

| Vai trò | Trang đăng nhập | Tài khoản | Mật khẩu giả lập |
| --- | --- | --- | --- |
| Quản trị doanh nghiệp | [bcphong](http://localhost:5173/t/bcphong/login) | `admin` | `Sflow@2026` |
| Quản trị nền tảng | [Đăng nhập hệ thống](http://localhost:5173/login) | `sysadmin` | `Sflow@2026` |

Để thử luồng phê duyệt, đăng nhập vào doanh nghiệp, xem biểu mẫu và quy trình đã cấu hình, sau đó tạo phiếu và theo dõi trạng thái trong danh sách phiếu.

## Kết nối API thật

Trong `sflow-frontend/.env.local`, đặt `VITE_DEV_PROXY_TARGET` bằng địa chỉ cổng vào của hệ thống đã triển khai. Chạy `npm run dev:http` từ `sflow-frontend/`. Vite chuyển tiếp các yêu cầu `/api` đến địa chỉ này. Dùng tài khoản của môi trường tương ứng.

Các biến `VITE_*` có thể xuất hiện trong mã gửi tới trình duyệt. Chỉ dùng chúng cho cấu hình công khai.

## Kiểm tra và đóng gói giao diện

Chạy trong `sflow-frontend/` sau khi cài phụ thuộc.

```bash
npm run typecheck
npm run lint
npm run format:check
npm run build
```

Vite ghi bản dựng vào `dist/`. Bản dựng production sử dụng HTTP và từ chối `VITE_API_MODE=mock`. Để kiểm thử đầu cuối, cài trình duyệt theo `playwright.config.ts` và chạy `npm run test:e2e`.

## Dịch vụ tri thức

Xem [hướng dẫn chạy RAG](sflow-rag/README.md) để khởi động môi trường thử nghiệm riêng. Khi triển khai, cổng vào chuyển `/api/t/knowledge/**` và `/api/t/ai/**` tới RAG. Dịch vụ đọc dữ liệu tri thức trong cơ sở dữ liệu của từng tenant và gọi API Java để lấy thông tin nghiệp vụ.
