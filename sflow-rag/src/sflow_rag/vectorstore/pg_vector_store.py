"""Tìm đoạn tri thức gần câu hỏi trong CSDL của một doanh nghiệp bằng pgvector — một hàm, một câu SQL, lọc rồi mới xếp
hạng.

Câu SQL làm bốn việc cùng lúc: chỉ lấy đoạn của tệp đang phục vụ, đúng phiên bản chỉ mục của câu hỏi, không bị gắn cờ
nghi vấn, nằm trong phạm vi người hỏi được đọc — rồi mới xếp theo khoảng cách cô-sin. Đoạn ngoài phạm vi không bao giờ
vào tập xếp hạng nên không chiếm chỗ của đoạn được phép. Câu SQL không có điều kiện doanh nghiệp nào: kết nối đã trỏ
vào CSDL riêng của doanh nghiệp người hỏi.
"""

import re
from dataclasses import dataclass

from pgvector import Vector
from psycopg import sql

from sflow_rag.security.reader_scope import ReaderScope
from sflow_rag.tenancy.pools import TenantConnection
from sflow_rag.vectorstore.authorized import AuthorizedChunk
from sflow_rag.vectorstore.seal import SEAL

EF_SEARCH = 100
"""Số ứng viên chỉ mục HNSW xét mỗi lượt quét — lớn hơn mặc định 40 để bộ lọc phạm vi không làm hụt kết quả."""

RRF_K = 60
"""Hằng số của cách hợp nhất thứ hạng: điểm của một đoạn là tổng `1 / (RRF_K + thứ hạng)` ở từng danh sách."""

MAX_KEYWORDS = 32
"""Số từ khoá tối đa lấy từ câu hỏi cho phần tìm theo từ khoá."""

KEYWORD = re.compile(r"[^\W_]+")
"""Một từ khoá: chuỗi chữ cái, chữ số — bỏ dấu gạch dưới và mọi ký tự đặc biệt của cú pháp tìm toàn văn."""

ALLOWED_CHUNKS = sql.SQL(
    """
    FROM knowledge_chunks c
    JOIN knowledge_documents d ON d.active_file_id = c.file_id
    WHERE c.embedding_model = %(version)s
      AND NOT c.flagged
      AND (%(sees_all)s
           OR d.scope_type = 'ALL'
           OR d.scope_dept_id = ANY(%(departments)s::bigint[])
           OR d.scope_role_id = ANY(%(roles)s::bigint[]))
    """
)
"""Tập đoạn được phép: của tệp đang phục vụ, đúng phiên bản chỉ mục, không gắn cờ, trong phạm vi đọc. Phạm vi đơn
vị so với chuỗi đơn vị của người hỏi lên tới gốc, nên tài liệu gắn một đơn vị đọc được ở mọi đơn vị con."""

CHUNK_COLUMNS = sql.SQL(
    """
    c.id, d.id, d.doc_name, f.id, f.generation, f.file_type, c.seq, c.section_path, c.page_from, c.page_to, c.content
    """
)
"""Cột của một đoạn trả về — cùng thứ tự với `_to_chunk`."""

DENSE_SQL = sql.SQL(
    """
    WITH nearest AS MATERIALIZED (
      SELECT c.id, c.embedding <=> %(vector)s AS distance
      {allowed}
      ORDER BY distance
      LIMIT %(candidates)s
    )
    SELECT {columns}, 1 - n.distance AS similarity, 1 - n.distance AS score
    FROM nearest n
    JOIN knowledge_chunks c ON c.id = n.id
    JOIN knowledge_files f ON f.id = c.file_id
    JOIN knowledge_documents d ON d.id = f.document_id
    ORDER BY n.distance, c.id
    LIMIT %(limit)s
    """
).format(allowed=ALLOWED_CHUNKS, columns=CHUNK_COLUMNS)
"""Tìm theo nghĩa. Quét lặp của HNSW có thể trả hơi lệch thứ tự nên phần ngoài xếp lại theo khoảng cách."""

HYBRID_SQL = sql.SQL(
    """
    WITH nearest AS MATERIALIZED (
      SELECT c.id, c.embedding <=> %(vector)s AS distance
      {allowed}
      ORDER BY distance
      LIMIT %(candidates)s
    ),
    dense_ranks AS (
      SELECT id, row_number() OVER (ORDER BY distance, id) AS rank FROM nearest
    ),
    matches AS MATERIALIZED (
      SELECT c.id, ts_rank_cd(c.search_text, to_tsquery('sflow_vi', %(keywords)s)) AS relevance
      {allowed}
        AND c.search_text @@ to_tsquery('sflow_vi', %(keywords)s)
      ORDER BY relevance DESC, c.id
      LIMIT %(candidates)s
    ),
    keyword_ranks AS (
      SELECT id, row_number() OVER (ORDER BY relevance DESC, id) AS rank FROM matches
    ),
    fused AS (
      SELECT id, SUM(1.0 / (%(rrf_k)s + rank))::float8 AS score
      FROM (SELECT id, rank FROM dense_ranks UNION ALL SELECT id, rank FROM keyword_ranks) ranked
      GROUP BY id
    )
    SELECT {columns}, 1 - (c.embedding <=> %(vector)s) AS similarity, fu.score
    FROM fused fu
    JOIN knowledge_chunks c ON c.id = fu.id
    JOIN knowledge_files f ON f.id = c.file_id
    JOIN knowledge_documents d ON d.id = f.document_id
    ORDER BY fu.score DESC, c.id
    LIMIT %(limit)s
    """
).format(allowed=ALLOWED_CHUNKS, columns=CHUNK_COLUMNS)
"""Tìm kết hợp: danh sách theo nghĩa và danh sách theo từ khoá (cùng bộ lọc) hợp nhất bằng thứ hạng."""


@dataclass(frozen=True)
class VectorQuery:
    """Một lượt tìm đoạn."""

    vector: list[float]
    """Véc-tơ của câu hỏi, cùng mô hình với đoạn."""
    index_version: str
    """Phiên bản chỉ mục của véc-tơ câu hỏi — chỉ so với đoạn cùng phiên bản."""
    text: str
    """Câu hỏi dạng chữ, để rút từ khoá khi tìm kết hợp."""
    limit: int
    """Số đoạn trả về."""
    candidates: int
    """Số ứng viên mỗi danh sách trước khi cắt còn `limit`."""
    hybrid: bool = False
    """Kết hợp tìm theo từ khoá; câu hỏi không có từ khoá nào thì chỉ tìm theo nghĩa."""


def keyword_query(text: str) -> str:
    """Biểu thức tìm toàn văn khớp bất kỳ từ nào của câu hỏi, ví dụ `nghỉ | phép | năm`; rỗng khi không có từ."""
    words: list[str] = []
    for word in KEYWORD.findall(text.lower()):
        if word not in words:
            words.append(word)
    return " | ".join(words[:MAX_KEYWORDS])


def search(connection: TenantConnection, scope: ReaderScope, query: VectorQuery) -> list[AuthorizedChunk]:
    """Các đoạn người hỏi được đọc, gần câu hỏi nhất trước. Hàm duy nhất tạo ra `AuthorizedChunk`."""
    keywords = keyword_query(query.text) if query.hybrid else ""
    statement = HYBRID_SQL if keywords else DENSE_SQL
    params: dict[str, object] = {
        "vector": Vector(query.vector),
        "version": query.index_version,
        "sees_all": scope.sees_all,
        "departments": list(scope.department_chain),
        "roles": list(scope.role_ids),
        "candidates": query.candidates,
        "limit": query.limit,
        "keywords": keywords,
        "rrf_k": RRF_K,
    }
    with connection.transaction():
        # Bộ lọc áp sau khi quét chỉ mục HNSW; quét lặp cho chỉ mục quét tiếp tới khi đủ đoạn khớp bộ lọc
        connection.execute("SET LOCAL hnsw.iterative_scan = relaxed_order")
        connection.execute(sql.SQL("SET LOCAL hnsw.ef_search = {}").format(sql.Literal(EF_SEARCH)))
        rows = connection.execute(statement, params).fetchall()
    return [_to_chunk(row) for row in rows]


def _to_chunk(row: tuple[object, ...]) -> AuthorizedChunk:
    (chunk_id, document_id, doc_name, file_id, generation, file_type, seq, section_path, page_from, page_to, content,
     similarity, score) = row  # fmt: skip
    return AuthorizedChunk(
        chunk_id=_as_int(chunk_id),
        document_id=_as_int(document_id),
        document_name=str(doc_name),
        file_id=_as_int(file_id),
        file_generation=_as_int(generation),
        file_type=str(file_type),
        seq=_as_int(seq),
        section_path=None if section_path is None else str(section_path),
        page_from=None if page_from is None else _as_int(page_from),
        page_to=None if page_to is None else _as_int(page_to),
        content=str(content),
        similarity=_as_float(similarity),
        score=_as_float(score),
        seal=SEAL,
    )


def _as_int(value: object) -> int:
    if not isinstance(value, int):
        raise TypeError(f"Cột số nguyên trả về {value!r}")
    return value


def _as_float(value: object) -> float:
    if not isinstance(value, float):
        raise TypeError(f"Cột số thực trả về {value!r}")
    return value
