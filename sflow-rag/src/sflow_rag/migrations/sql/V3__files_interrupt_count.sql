-- V3__files_interrupt_count.sql — đếm riêng số lần xử lý một tệp bị cắt ngang (tiến trình khởi động lại, treo quá hạn).
-- Lần bị cắt ngang không còn ăn vào 3 lần thử dành cho lỗi tạm thời của dịch vụ: khởi động lại vài lần đúng lúc đang
-- xử lý không làm tài liệu không lỗi thành "hết số lần thử". Tệp lần nào cũng làm sập tiến trình vẫn dừng sau 5 lần.
ALTER TABLE knowledge_files ADD COLUMN interrupt_count SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE knowledge_files ADD CONSTRAINT ck_knowledge_files_interrupts CHECK (interrupt_count BETWEEN 0 AND 5);
