"""Nạp toàn bộ tài liệu hư cấu của Minh Long và Đại Việt vào kho tri thức qua điểm cuối tải lên rồi đánh chỉ mục xong,
cho các kiểm thử truy xuất dùng chung. Phạm vi đọc của từng tài liệu lấy đúng như danh mục dữ liệu kiểm thử."""

import json
from dataclasses import dataclass

from fastapi.testclient import TestClient

from dev.be_stub.builders import build_access_profile
from dev.be_stub.seed import load_seed
from sflow_rag.clients.schemas import AccessProfile
from sflow_rag.context import AppContext
from tests.conftest import BuiltFiles
from tests.fixtures.rag.catalog import FixtureDocument, document_title, load_manifest
from tests.support import bearer

DOCUMENTS = "/api/t/knowledge/documents"
UPLOADER = 1
"""Quản trị doanh nghiệp — id 1 ở cả hai doanh nghiệp mẫu."""


@dataclass(frozen=True)
class Library:
    """Kho đã nạp: khoá tài liệu trong CSDL ↔ tài liệu hư cấu."""

    documents: dict[tuple[str, int], FixtureDocument]
    """Tài liệu hư cấu theo (mã doanh nghiệp, khoá tài liệu trong CSDL)."""

    def document_id(self, tenant: str, key: str) -> int:
        """Khoá trong CSDL của một tài liệu hư cấu."""
        for (code, document_id), document in self.documents.items():
            if code == tenant and document.key == key:
                return document_id
        raise KeyError(f"Chưa nạp tài liệu {tenant}/{key}")


def upload_meta(document: FixtureDocument) -> dict[str, object]:
    """Thông tin đi kèm khi tải lên: tên tài liệu và phạm vi đọc theo danh mục."""
    meta: dict[str, object] = {
        "docName": document_title(load_manifest(), document),
        "scopeType": document.scope.type.value,
    }
    if document.scope.department_id is not None:
        meta["scopeDeptId"] = document.scope.department_id
    if document.scope.role_id is not None:
        meta["scopeRoleId"] = document.scope.role_id
    return meta


def upload(client: TestClient, built_files: BuiltFiles, document: FixtureDocument) -> int:
    """Tải một tài liệu hư cấu lên kho của doanh nghiệp sở hữu; trả khoá tài liệu."""
    path = built_files[(document.tenant, document.key)]
    files = {"file": (path.name, path.read_bytes(), "application/octet-stream")}
    response = client.post(
        DOCUMENTS,
        headers=bearer(document.tenant, UPLOADER),
        files=files,
        data={"meta": json.dumps(upload_meta(document))},
    )
    assert response.status_code == 202, response.json()
    document_id: int = response.json()["data"]["id"]
    return document_id


def load_library(client: TestClient, context: AppContext, built_files: BuiltFiles, tenants: tuple[str, ...]) -> Library:
    """Tải mọi tài liệu hư cấu của các doanh nghiệp rồi đánh chỉ mục hết ngay trong tiến trình."""
    documents: dict[tuple[str, int], FixtureDocument] = {}
    for tenant in tenants:
        for document in load_manifest().documents_of(tenant):
            documents[(tenant, upload(client, built_files, document))] = document
        context.indexing.drain(tenant)
    return Library(documents)


def profile_of(tenant: str, user_id: int) -> AccessProfile:
    """Hồ sơ quyền của một người dùng mẫu, đúng như BE giả lập trả."""
    seed = load_seed()
    profile = build_access_profile(seed, seed.tenants[tenant], user_id)
    if profile is None:
        raise KeyError(f"Không có người dùng {user_id} ở {tenant}")
    return profile
