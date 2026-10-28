-- Chạy một lần khi cụm PostgreSQL dev khởi tạo lần đầu: cài hai phần mở rộng vào template1.
-- Mọi CSDL tenant tạo sau đó sao từ template1 nên có sẵn — tài khoản tenant không tự cài được vector
-- (không phải phần mở rộng "trusted"). Cùng cách làm với cụm thật trong tài liệu hạ tầng.
\connect template1
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS unaccent;
