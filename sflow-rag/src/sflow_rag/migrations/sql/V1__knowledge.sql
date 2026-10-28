-- V1__knowledge.sql — 7 bảng tri thức của rag-service trong CSDL của một doanh nghiệp.
-- Cấu trúc theo tài liệu CSDL (mục bảng tri thức và DDL tenant), KHÁC ở hai chỗ có chủ đích:
--   1. Không khoá ngoại sang bảng của module khác (users, departments, roles) — rag-service chỉ lưu id và lấy tên
--      qua API. Đơn vị hay vai trò bị xoá thì không người hỏi nào còn khớp phạm vi, tài liệu tự đóng.
--   2. Hàm ghi updated_at đặt tên riêng rag_set_updated_at, để không đụng hàm của migration service Java.
-- Khoá ngoại giữa 7 bảng với nhau giữ nguyên. Chạy trong một giao dịch do bộ áp mở.

-- Cấu hình tìm kiếm toàn văn tiếng Việt: tách theo khoảng trắng rồi bỏ dấu. Tạo khi chưa có — nếu migration của
-- service Java đã tạo trước thì dùng lại.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_ts_config WHERE cfgname = 'sflow_vi') THEN
    CREATE TEXT SEARCH CONFIGURATION sflow_vi (COPY = simple);
    ALTER TEXT SEARCH CONFIGURATION sflow_vi
      ALTER MAPPING FOR word, hword, hword_part, asciiword, asciihword, hword_asciipart WITH unaccent, simple;
  END IF;
END
$$;

CREATE FUNCTION rag_set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

-- knowledge_documents — tài liệu tri thức: tên, phạm vi đọc, tệp đang phục vụ
CREATE TABLE knowledge_documents (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  doc_name VARCHAR(255) NOT NULL,
  description VARCHAR(1000) NULL,
  scope_type VARCHAR(20) NOT NULL DEFAULT 'ALL',
  scope_dept_id BIGINT NULL,
  scope_role_id BIGINT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'UPLOADED',
  active_file_id BIGINT NULL,
  chunk_count INTEGER NULL,
  indexed_at TIMESTAMPTZ NULL,
  uploaded_by BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_knowledge_documents PRIMARY KEY (id),
  CONSTRAINT ck_knowledge_documents_scope_type CHECK (scope_type IN ('ALL', 'DEPARTMENT', 'ROLE')),
  CONSTRAINT ck_knowledge_documents_status CHECK (status IN ('UPLOADED', 'PROCESSING', 'INDEXED', 'FAILED'))
);
CREATE INDEX ix_knowledge_documents_status_created ON knowledge_documents (status, created_at);
CREATE INDEX ix_knowledge_documents_scope_dept_id ON knowledge_documents (scope_dept_id);
CREATE INDEX ix_knowledge_documents_scope_role_id ON knowledge_documents (scope_role_id);
CREATE INDEX ix_knowledge_documents_active_file_id ON knowledge_documents (active_file_id);
CREATE INDEX ix_knowledge_documents_uploaded_by ON knowledge_documents (uploaded_by);
CREATE TRIGGER trg_knowledge_documents_updated_at BEFORE UPDATE ON knowledge_documents
  FOR EACH ROW EXECUTE FUNCTION rag_set_updated_at();

-- chat_sessions — phiên hỏi đáp của một người
CREATE TABLE chat_sessions (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  user_id BIGINT NOT NULL,
  title VARCHAR(255) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_chat_sessions PRIMARY KEY (id)
);
CREATE INDEX ix_chat_sessions_user_updated ON chat_sessions (user_id, updated_at);
CREATE TRIGGER trg_chat_sessions_updated_at BEFORE UPDATE ON chat_sessions
  FOR EACH ROW EXECUTE FUNCTION rag_set_updated_at();

-- chat_messages — tin nhắn trong phiên, kèm bản chụp nguồn trích dẫn
CREATE TABLE chat_messages (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  session_id BIGINT NOT NULL,
  sender_type VARCHAR(20) NOT NULL,
  content TEXT NOT NULL,
  sources JSONB NULL,
  answer_kind VARCHAR(20) NULL,
  message_code VARCHAR(10) NULL,
  reply_to_message_id BIGINT NULL,
  function_called VARCHAR(50) NULL,
  ticket_refs JSONB NULL,
  rating VARCHAR(20) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_chat_messages PRIMARY KEY (id),
  CONSTRAINT ck_chat_messages_sender_type CHECK (sender_type IN ('USER', 'ASSISTANT')),
  CONSTRAINT ck_chat_messages_answer_kind CHECK (answer_kind IS NULL OR answer_kind IN ('SOURCED', 'TICKET_LOOKUP', 'REFUSED', 'GREETING')),
  CONSTRAINT ck_chat_messages_message_code CHECK (message_code IS NULL OR message_code IN ('MSG-123', 'MSG-124')),
  CONSTRAINT ck_chat_messages_function_called CHECK (function_called IS NULL OR function_called IN ('MY_TICKETS', 'TICKET_DETAIL', 'MY_PENDING_STEPS', 'DEPARTMENT_TICKETS')),
  CONSTRAINT ck_chat_messages_rating CHECK (rating IS NULL OR rating IN ('HELPFUL', 'NOT_HELPFUL')),
  CONSTRAINT fk_chat_messages_session_id FOREIGN KEY (session_id) REFERENCES chat_sessions (id) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT fk_chat_messages_reply_to_message_id FOREIGN KEY (reply_to_message_id) REFERENCES chat_messages (id) ON DELETE SET NULL ON UPDATE RESTRICT
);
CREATE INDEX ix_chat_messages_session_created ON chat_messages (session_id, created_at);
CREATE INDEX ix_chat_messages_reply_to_message_id ON chat_messages (reply_to_message_id);
CREATE TRIGGER trg_chat_messages_updated_at BEFORE UPDATE ON chat_messages
  FOR EACH ROW EXECUTE FUNCTION rag_set_updated_at();

-- knowledge_files — một tệp của tài liệu, kiêm hàng đợi đánh chỉ mục; mỗi tài liệu tối đa một tệp đang chờ
CREATE TABLE knowledge_files (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  document_id BIGINT NOT NULL,
  generation INTEGER NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_url VARCHAR(500) NOT NULL,
  file_type VARCHAR(20) NOT NULL,
  file_size BIGINT NOT NULL,
  page_count INTEGER NULL,
  content_hash CHAR(64) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'UPLOADED',
  current_stage VARCHAR(20) NULL,
  attempt_count SMALLINT NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NULL,
  claimed_at TIMESTAMPTZ NULL,
  failure_reason VARCHAR(30) NULL,
  error_detail VARCHAR(1000) NULL,
  index_version VARCHAR(60) NULL,
  chunk_count INTEGER NULL,
  activated_at TIMESTAMPTZ NULL,
  pending_document_id BIGINT GENERATED ALWAYS AS (CASE WHEN status <> 'INDEXED' THEN document_id END) STORED,
  uploaded_by BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_knowledge_files PRIMARY KEY (id),
  CONSTRAINT uq_knowledge_files_doc_generation UNIQUE (document_id, generation),
  CONSTRAINT uq_knowledge_files_pending UNIQUE (pending_document_id),
  CONSTRAINT ck_knowledge_files_generation CHECK (generation >= 1),
  CONSTRAINT ck_knowledge_files_file_type CHECK (file_type IN ('PDF', 'DOCX', 'TXT', 'XLSX')),
  CONSTRAINT ck_knowledge_files_size CHECK (file_size >= 0),
  CONSTRAINT ck_knowledge_files_pages CHECK (page_count IS NULL OR page_count BETWEEN 1 AND 300),
  CONSTRAINT ck_knowledge_files_status CHECK (status IN ('UPLOADED', 'PROCESSING', 'INDEXED', 'FAILED')),
  CONSTRAINT ck_knowledge_files_current_stage CHECK (current_stage IS NULL OR current_stage IN ('EXTRACT', 'CHUNK', 'EMBED', 'INDEX', 'ACTIVATE')),
  CONSTRAINT ck_knowledge_files_attempts CHECK (attempt_count BETWEEN 0 AND 3),
  CONSTRAINT ck_knowledge_files_failure_reason CHECK (failure_reason IS NULL OR failure_reason IN ('SCANNED', 'CHUNK_LIMIT', 'RETRY_EXHAUSTED', 'TOO_LARGE', 'UNREADABLE')),
  CONSTRAINT ck_knowledge_files_chunks CHECK (chunk_count IS NULL OR chunk_count >= 0),
  CONSTRAINT fk_knowledge_files_document_id FOREIGN KEY (document_id) REFERENCES knowledge_documents (id) ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE INDEX ix_knowledge_files_status_next ON knowledge_files (status, next_attempt_at);
CREATE INDEX ix_knowledge_files_uploaded_by ON knowledge_files (uploaded_by);
CREATE TRIGGER trg_knowledge_files_updated_at BEFORE UPDATE ON knowledge_files
  FOR EACH ROW EXECUTE FUNCTION rag_set_updated_at();

-- knowledge_chunks — đoạn tri thức kèm véc-tơ nhúng 768 chiều; kho véc-tơ nằm ngay trong CSDL của doanh nghiệp
CREATE TABLE knowledge_chunks (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  file_id BIGINT NOT NULL,
  seq INTEGER NOT NULL,
  section_path VARCHAR(500) NULL,
  page_from INTEGER NULL,
  page_to INTEGER NULL,
  content TEXT NOT NULL,
  flagged BOOLEAN NOT NULL DEFAULT FALSE,
  embedding VECTOR(768) NOT NULL,
  embedding_model VARCHAR(60) NOT NULL,
  search_text TSVECTOR GENERATED ALWAYS AS (to_tsvector('sflow_vi', content)) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_knowledge_chunks PRIMARY KEY (id),
  CONSTRAINT uq_knowledge_chunks_file_seq UNIQUE (file_id, seq),
  CONSTRAINT ck_knowledge_chunks_seq CHECK (seq >= 1),
  CONSTRAINT fk_knowledge_chunks_file_id FOREIGN KEY (file_id) REFERENCES knowledge_files (id) ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE INDEX ix_knowledge_chunks_embedding ON knowledge_chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX ix_knowledge_chunks_search_text ON knowledge_chunks USING gin (search_text);

-- knowledge_index_runs — lịch sử từng lần thử đánh chỉ mục một tệp
CREATE TABLE knowledge_index_runs (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  file_id BIGINT NOT NULL,
  attempt_no SMALLINT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL,
  finished_at TIMESTAMPTZ NULL,
  stopped_stage VARCHAR(20) NULL,
  result VARCHAR(20) NOT NULL DEFAULT 'RUNNING',
  reason VARCHAR(30) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_knowledge_index_runs PRIMARY KEY (id),
  CONSTRAINT uq_knowledge_index_runs_file_started UNIQUE (file_id, started_at),
  CONSTRAINT ck_knowledge_index_runs_attempt CHECK (attempt_no BETWEEN 1 AND 3),
  CONSTRAINT ck_knowledge_index_runs_stopped_stage CHECK (stopped_stage IS NULL OR stopped_stage IN ('EXTRACT', 'CHUNK', 'EMBED', 'INDEX', 'ACTIVATE')),
  CONSTRAINT ck_knowledge_index_runs_result CHECK (result IN ('RUNNING', 'SUCCESS', 'RETRY', 'FAILED', 'CANCELLED')),
  CONSTRAINT ck_knowledge_index_runs_reason CHECK (reason IS NULL OR reason IN ('SERVICE_BUSY', 'SCANNED', 'CHUNK_LIMIT', 'RETRY_EXHAUSTED', 'TOO_LARGE', 'UNREADABLE')),
  CONSTRAINT fk_knowledge_index_runs_file_id FOREIGN KEY (file_id) REFERENCES knowledge_files (id) ON DELETE CASCADE ON UPDATE RESTRICT
);

-- llm_usage_logs — mỗi lượt gọi dịch vụ mô hình hay dịch vụ nhúng một dòng: token, độ trễ, kết quả
CREATE TABLE llm_usage_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  operation VARCHAR(30) NOT NULL,
  model VARCHAR(60) NOT NULL,
  key_source VARCHAR(20) NOT NULL,
  user_id BIGINT NULL,
  chat_message_id BIGINT NULL,
  file_id BIGINT NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER NULL,
  result VARCHAR(20) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_llm_usage_logs PRIMARY KEY (id),
  CONSTRAINT ck_llm_usage_logs_operation CHECK (operation IN ('CHAT_ANSWER', 'QUERY_EMBEDDING', 'DOCUMENT_EMBEDDING', 'KEY_TEST')),
  CONSTRAINT ck_llm_usage_logs_key_source CHECK (key_source IN ('PLATFORM_KEY', 'TENANT_KEY')),
  CONSTRAINT ck_llm_usage_logs_in CHECK (input_tokens >= 0),
  CONSTRAINT ck_llm_usage_logs_out CHECK (output_tokens >= 0),
  CONSTRAINT ck_llm_usage_logs_latency CHECK (latency_ms IS NULL OR latency_ms >= 0),
  CONSTRAINT ck_llm_usage_logs_result CHECK (result IN ('SUCCESS', 'FAILED', 'RATE_LIMITED', 'TIMEOUT')),
  CONSTRAINT fk_llm_usage_logs_chat_message_id FOREIGN KEY (chat_message_id) REFERENCES chat_messages (id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT fk_llm_usage_logs_file_id FOREIGN KEY (file_id) REFERENCES knowledge_files (id) ON DELETE SET NULL ON UPDATE RESTRICT
);
CREATE INDEX ix_llm_usage_logs_created ON llm_usage_logs (created_at);
CREATE INDEX ix_llm_usage_logs_operation_created ON llm_usage_logs (operation, created_at);
CREATE INDEX ix_llm_usage_logs_user_id ON llm_usage_logs (user_id);
CREATE INDEX ix_llm_usage_logs_chat_message_id ON llm_usage_logs (chat_message_id);
CREATE INDEX ix_llm_usage_logs_file_id ON llm_usage_logs (file_id);

-- Khoá ngoại vòng giữa tài liệu và tệp đang phục vụ: tạo sau khi đủ cả hai bảng
ALTER TABLE knowledge_documents ADD CONSTRAINT fk_knowledge_documents_active_file_id
  FOREIGN KEY (active_file_id) REFERENCES knowledge_files (id) ON DELETE SET NULL ON UPDATE RESTRICT;
