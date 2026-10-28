"""Hàng đợi đánh chỉ mục tài liệu tri thức và bộ chạy nền nhận việc từ đó.

Hàng đợi không phải hệ thống riêng: mỗi dòng tệp ở trạng thái chờ xử lý trong CSDL của doanh nghiệp chính là một
việc. Nhiều luồng, nhiều bản sao cùng nhận việc an toàn nhờ khoá dòng bỏ qua dòng đang bị khoá.
"""
