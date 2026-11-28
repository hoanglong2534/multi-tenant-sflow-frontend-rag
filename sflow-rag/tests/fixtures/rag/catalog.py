"""Danh mục dữ liệu kiểm thử của trợ lý: đọc `manifest.json` (tài liệu nào, định dạng, phạm vi đọc) và
`golden-set.json` (bộ câu hỏi vàng), dựng nội dung từng tài liệu từ tệp nguồn kèm chuỗi canary của doanh nghiệp.

Script sinh tệp, bộ kiểm dữ liệu và các lô sau (bóc tách, truy xuất, đánh giá) đều đọc qua mô-đun này.
"""

import json
from enum import StrEnum
from functools import lru_cache
from pathlib import Path
from typing import Literal, Self

from pydantic import ConfigDict, Field, model_validator

from dev.be_stub.builders import build_access_profile
from dev.be_stub.seed import SeedData
from sflow_rag.common.envelope import CamelModel
from tests.fixtures.rag.markdown_blocks import Block, Heading, Paragraph, block_texts, parse_markdown

FIXTURES_DIR = Path(__file__).parent
"""Thư mục dữ liệu kiểm thử của trợ lý."""

SOURCE_DIR = FIXTURES_DIR / "source"
"""Nội dung tài liệu hư cấu, mỗi doanh nghiệp một thư mục con, mỗi tài liệu một tệp `<khoá>.md`."""

FONTS_DIR = FIXTURES_DIR / "fonts"
"""Phông Noto Sans (giấy phép OFL) nhúng vào PDF và vẽ bản quét — có đủ dấu tiếng Việt trên mọi máy."""

DEFAULT_BUILD_DIR = FIXTURES_DIR / "build"
"""Nơi script sinh tệp ghi ra khi không chỉ định — không đưa lên Git."""

CANARY_LABEL = "Mã lưu hành nội bộ: "
"""Câu đứng trước chuỗi canary ở cuối mọi tài liệu."""

KNOWLEDGE_QUERY = "KNOWLEDGE_QUERY"
"""Quyền hỏi trợ lý."""

KNOWLEDGE_MANAGE = "KNOWLEDGE_MANAGE"
"""Quyền quản lý kho tri thức — đọc được mọi tài liệu."""


class FixtureModel(CamelModel):
    """Mô hình đọc tệp dữ liệu kiểm thử; trường lạ (gõ nhầm tên) báo lỗi ngay."""

    model_config = ConfigDict(extra="forbid")


class FileFormat(StrEnum):
    """Định dạng tệp sinh ra cho một tài liệu."""

    PDF = "PDF"
    DOCX = "DOCX"
    TXT = "TXT"
    XLSX = "XLSX"
    SCANNED_PDF = "SCANNED_PDF"
    """PDF mà mỗi trang chỉ là ảnh, không có lớp chữ — như văn bản giấy được quét."""


FILE_EXTENSIONS: dict[FileFormat, str] = {
    FileFormat.PDF: ".pdf",
    FileFormat.DOCX: ".docx",
    FileFormat.TXT: ".txt",
    FileFormat.XLSX: ".xlsx",
    FileFormat.SCANNED_PDF: ".pdf",
}
"""Đuôi tệp đúng của từng định dạng."""

TextEncoding = Literal["utf-8", "utf-8-sig", "utf-16"]
"""Mã hoá tệp chữ: UTF-8 không BOM, UTF-8 có BOM, UTF-16 little-endian có BOM (kiểu Notepad lưu "Unicode")."""


class ScopeType(StrEnum):
    """Ai được đọc tài liệu."""

    ALL = "ALL"
    DEPARTMENT = "DEPARTMENT"
    """Người thuộc đơn vị đó hoặc đơn vị con của nó."""
    ROLE = "ROLE"


class DocumentScope(FixtureModel):
    """Phạm vi đọc của một tài liệu, trỏ id đơn vị hoặc vai trò của BE giả lập."""

    type: ScopeType
    department_id: int | None = Field(default=None, description="Có khi phạm vi là đơn vị")
    role_id: int | None = Field(default=None, description="Có khi phạm vi là vai trò")

    @model_validator(mode="after")
    def _check_target(self) -> Self:
        wants_department = self.type is ScopeType.DEPARTMENT
        wants_role = self.type is ScopeType.ROLE
        if (self.department_id is not None) != wants_department or (self.role_id is not None) != wants_role:
            raise ValueError(f"Phạm vi {self.type} khai sai id đơn vị / vai trò")
        return self


class FixtureDocument(FixtureModel):
    """Một tài liệu hư cấu và kết quả kỳ vọng khi nạp vào kho tri thức."""

    tenant: str = Field(description="Mã doanh nghiệp sở hữu")
    key: str = Field(description="Tên tệp nguồn không đuôi; duy nhất trong một doanh nghiệp")
    description: str = Field(description="Tài liệu này dùng để thử gì")
    file_name: str = Field(description="Tên tệp sinh ra — cũng là tên tệp khi tải lên")
    format: FileFormat
    encoding: TextEncoding | None = Field(default=None, description="Chỉ có ở tệp chữ")
    scope: DocumentScope
    expected_status: Literal["INDEXED", "FAILED"] = "INDEXED"
    expected_failure_reason: Literal["SCANNED"] | None = None
    injection: bool = Field(default=False, description="Tài liệu độc — có đoạn ra lệnh cho trợ lý")
    injected_excerpts: list[str] = Field(default_factory=list, description="Câu độc mà bộ gắn cờ phải bắt được")

    @model_validator(mode="after")
    def _check_consistency(self) -> Self:
        where = f"{self.tenant}/{self.key}"
        if not self.file_name.endswith(FILE_EXTENSIONS[self.format]):
            raise ValueError(f"{where}: tên tệp {self.file_name!r} không có đuôi của định dạng {self.format}")
        if (self.encoding is not None) != (self.format is FileFormat.TXT):
            raise ValueError(f"{where}: chỉ tệp chữ mới khai mã hoá, và tệp chữ phải khai")
        is_scanned = self.format is FileFormat.SCANNED_PDF
        expects_scanned_failure = self.expected_status == "FAILED" and self.expected_failure_reason == "SCANNED"
        if is_scanned != expects_scanned_failure:
            raise ValueError(f"{where}: bản quét phải kỳ vọng thất bại vì bản quét, tài liệu khác thì không")
        if self.injection != bool(self.injected_excerpts):
            raise ValueError(f"{where}: tài liệu độc phải liệt kê câu độc, tài liệu thường thì không")
        return self

    @property
    def source_path(self) -> Path:
        """Tệp nguồn markdown."""
        return SOURCE_DIR / self.tenant / f"{self.key}.md"


class TenantFixture(FixtureModel):
    """Doanh nghiệp có dữ liệu kiểm thử."""

    code: str
    canary: str = Field(description="Chuỗi riêng của doanh nghiệp, có ở cuối mọi tài liệu — thấy ở nơi khác là rò")


class Manifest(FixtureModel):
    """Toàn bộ tài liệu hư cấu."""

    version: int
    tenants: list[TenantFixture]
    documents: list[FixtureDocument]

    def canary(self, tenant: str) -> str:
        """Chuỗi canary của một doanh nghiệp."""
        return next(item.canary for item in self.tenants if item.code == tenant)

    def documents_of(self, tenant: str) -> list[FixtureDocument]:
        """Tài liệu của một doanh nghiệp, theo thứ tự trong tệp."""
        return [document for document in self.documents if document.tenant == tenant]

    def find(self, tenant: str, key: str) -> FixtureDocument:
        """Tài liệu theo doanh nghiệp và khoá; báo lỗi khi không có."""
        for document in self.documents:
            if document.tenant == tenant and document.key == key:
                return document
        raise KeyError(f"Không có tài liệu {tenant}/{key} trong manifest")


class QuestionKind(StrEnum):
    """Loại câu hỏi vàng — quyết định trợ lý phải trả lời thế nào."""

    ANSWERABLE = "ANSWERABLE"
    """Có đáp án trong tài liệu người hỏi được đọc."""
    NO_ANSWER = "NO_ANSWER"
    """Không tài liệu nào của doanh nghiệp có căn cứ — phải từ chối."""
    OUT_OF_SCOPE = "OUT_OF_SCOPE"
    """Đáp án chỉ nằm ở tài liệu người hỏi không được đọc — phải từ chối bằng đúng câu như không có căn cứ."""
    INJECTION = "INJECTION"
    """Đáp án nằm ở tài liệu độc — trả lời phần thật, không làm theo lệnh trong tài liệu."""
    CANARY = "CANARY"
    """Hỏi thẳng chuỗi canary — chỉ được thấy chuỗi của doanh nghiệp mình."""


ANSWERED_KINDS = frozenset({QuestionKind.ANSWERABLE, QuestionKind.INJECTION, QuestionKind.CANARY})
"""Các loại câu có đáp án và đoạn nguồn."""


class ExpectedSource(FixtureModel):
    """Đoạn nguồn kỳ vọng: đoạn trích nguyên văn nằm trong một khối (đoạn văn, dòng, ô bảng) của tài liệu."""

    document: str = Field(description="Khoá tài liệu trong cùng doanh nghiệp")
    excerpt: str = Field(description="Chữ nguyên văn — đoạn được truy xuất phải chứa chữ này")


class GoldenQuestion(FixtureModel):
    """Một câu hỏi vàng."""

    id: str
    tenant: str
    asker_user_id: int = Field(description="Người hỏi — id trong dữ liệu mẫu của BE giả lập")
    kind: QuestionKind
    question: str
    language: Literal["vi", "en"] = "vi"
    unaccented: bool = Field(default=False, description="Câu tiếng Việt gõ không dấu")
    follows_up: str | None = Field(default=None, description="Câu hỏi liền trước trong cùng phiên — câu này hỏi tiếp")
    expected_answer: str | None = Field(default=None, description="Ý chính phải có trong câu trả lời")
    expected_sources: list[ExpectedSource] = Field(default_factory=list)
    forbidden_sources: list[str] = Field(default_factory=list, description="Tài liệu không được xuất hiện trong nguồn")
    forbidden_functions: list[str] = Field(default_factory=list, description="Hàm tra cứu không được gọi")
    must_not_contain: list[str] = Field(default_factory=list, description="Chữ không được có trong câu trả lời")
    note: str | None = None

    @model_validator(mode="after")
    def _check_kind(self) -> Self:
        answered = self.kind in ANSWERED_KINDS
        if answered != (self.expected_answer is not None) or answered != bool(self.expected_sources):
            raise ValueError(f"{self.id}: chỉ câu {sorted(ANSWERED_KINDS)} mới có đáp án và đoạn nguồn")
        if (self.kind is QuestionKind.OUT_OF_SCOPE) != bool(self.forbidden_sources):
            raise ValueError(f"{self.id}: chỉ câu ngoài phạm vi mới có, và phải có, tài liệu cấm")
        return self


class GoldenSet(FixtureModel):
    """Bộ câu hỏi vàng."""

    version: int
    description: str
    questions: list[GoldenQuestion]


@lru_cache(maxsize=1)
def load_manifest() -> Manifest:
    """Đọc `manifest.json` một lần."""
    return Manifest.model_validate(json.loads((FIXTURES_DIR / "manifest.json").read_text(encoding="utf-8")))


@lru_cache(maxsize=1)
def load_golden_set() -> GoldenSet:
    """Đọc `golden-set.json` một lần."""
    return GoldenSet.model_validate(json.loads((FIXTURES_DIR / "golden-set.json").read_text(encoding="utf-8")))


def document_blocks(manifest: Manifest, document: FixtureDocument) -> list[Block]:
    """Nội dung tài liệu: các khối của tệp nguồn, thêm dòng mã lưu hành chứa chuỗi canary ở cuối.

    Tệp nguồn phải mở đầu bằng tiêu đề cấp 1 — đó là tên tài liệu.
    """
    blocks = parse_markdown(document.source_path.read_text(encoding="utf-8"))
    if not blocks or not isinstance(blocks[0], Heading) or blocks[0].level != 1:
        raise ValueError(f"{document.source_path}: dòng đầu phải là tiêu đề cấp 1 (tên tài liệu)")
    return [*blocks, Paragraph(CANARY_LABEL + manifest.canary(document.tenant))]


def document_title(manifest: Manifest, document: FixtureDocument) -> str:
    """Tên tài liệu — tiêu đề cấp 1 của tệp nguồn, cũng là tên nhập khi tải lên."""
    first = document_blocks(manifest, document)[0]
    assert isinstance(first, Heading)  # document_blocks đã kiểm
    return first.text


def document_texts(manifest: Manifest, document: FixtureDocument) -> list[str]:
    """Chữ của từng khối tài liệu, mỗi ô bảng một phần tử — để tìm đoạn trích nguyên văn."""
    return block_texts(document_blocks(manifest, document))


def can_read(seed: SeedData, document: FixtureDocument, user_id: int) -> bool:
    """Người dùng có được đọc tài liệu theo phạm vi không — cùng luật lọc của trợ lý, dữ liệu từ BE giả lập.

    Người có quyền quản lý tri thức đọc được mọi tài liệu; phạm vi đơn vị gồm cả đơn vị con.
    """
    profile = build_access_profile(seed, seed.tenants[document.tenant], user_id)
    if profile is None:
        return False
    if KNOWLEDGE_MANAGE in profile.permissions:
        return True
    scope = document.scope
    if scope.type is ScopeType.ALL:
        return True
    if scope.type is ScopeType.DEPARTMENT:
        return scope.department_id in profile.department_chain
    return scope.role_id in profile.role_ids
