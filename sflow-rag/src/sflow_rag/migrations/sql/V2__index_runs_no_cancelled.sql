-- V2__index_runs_no_cancelled.sql — bỏ kết quả "huỷ" khỏi lịch sử lần thử đánh chỉ mục.
-- Xử lý lại và xoá tài liệu bị chặn khi tệp đang chờ hoặc đang xử lý, nên không lần thử nào bị huỷ giữa chừng; giao
-- diện cũng không có nhãn cho kết quả này. Dòng cũ (nếu có) đổi thành "lỗi hẳn" trước khi siết ràng buộc.
UPDATE knowledge_index_runs SET result = 'FAILED' WHERE result = 'CANCELLED';
ALTER TABLE knowledge_index_runs DROP CONSTRAINT ck_knowledge_index_runs_result;
ALTER TABLE knowledge_index_runs ADD CONSTRAINT ck_knowledge_index_runs_result
  CHECK (result IN ('RUNNING', 'SUCCESS', 'RETRY', 'FAILED'));
