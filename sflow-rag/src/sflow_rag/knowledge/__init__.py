"""Kho tri thức của doanh nghiệp: tải tài liệu lên, xem, sửa, đổi phạm vi đọc, thay tệp, xử lý lại, xoá.

Luồng một chiều: `api` (điểm cuối) → `service` (nghiệp vụ, kiểm hạn mức) → `repository` (SQL bảng tri thức) và client
gọi service Java; `rows` dựng dòng tài liệu trả cho giao diện.
"""
