"""Lưu, đọc, xoá tệp gốc của tài liệu tri thức trên đĩa.

Mỗi doanh nghiệp một thư mục `tenant_<mã>/knowledge/`; tên tệp do máy chủ sinh ngẫu nhiên, không dùng tên người dùng
đặt — nên tên tệp tải lên không thể trỏ ra ngoài thư mục. Cột đường dẫn trong CSDL chỉ lưu phần tương đối.
"""

import logging
import os
import uuid
from pathlib import Path, PurePosixPath

logger = logging.getLogger(__name__)

TENANT_CODE_CHARACTERS = frozenset("abcdefghijklmnopqrstuvwxyz0123456789-")
"""Ký tự hợp lệ của mã doanh nghiệp — kiểm lại trước khi ghép vào đường dẫn."""


class FileStore:
    """Kho tệp đặt ở một thư mục gốc (biến môi trường `UPLOAD_DIR`). An toàn đa luồng: mỗi lần ghi một tệp mới."""

    def __init__(self, root: Path) -> None:
        self.root = root.resolve()

    def save(self, tenant_code: str, content: bytes, extension: str) -> str:
        """Ghi tệp vào thư mục của doanh nghiệp, trả đường dẫn tương đối để lưu vào CSDL.

        Ghi ra tệp tạm rồi đổi tên — tiến trình dừng giữa chừng không để lại tệp ghi dở mang tên thật. Ghi lỗi (đĩa
        đầy…) thì xoá tệp tạm rồi báo lỗi — tệp ghi dở không nằm lại chiếm đĩa.
        """
        relative = PurePosixPath(_tenant_folder(tenant_code), "knowledge", uuid.uuid4().hex + extension.lower())
        target = self.path_of(str(relative))
        target.parent.mkdir(parents=True, exist_ok=True)
        temporary = target.with_name(target.name + ".tmp")
        try:
            temporary.write_bytes(content)
            os.replace(temporary, target)
        except BaseException:
            temporary.unlink(missing_ok=True)
            raise
        return str(relative)

    def read(self, relative_path: str) -> bytes:
        """Nội dung một tệp đã lưu."""
        return self.path_of(relative_path).read_bytes()

    def delete(self, relative_path: str) -> None:
        """Xoá một tệp; tệp đã không còn thì thôi. Lỗi xoá chỉ ghi nhật ký — tệp thừa không làm sai dữ liệu."""
        try:
            self.path_of(relative_path).unlink(missing_ok=True)
        except OSError as error:
            logger.warning("Không xoá được tệp tri thức %s: %s", relative_path, error)

    def path_of(self, relative_path: str) -> Path:
        """Đường dẫn tuyệt đối của một tệp; đường dẫn trỏ ra ngoài thư mục gốc bị từ chối."""
        path = (self.root / relative_path).resolve()
        if not path.is_relative_to(self.root):
            raise ValueError(f"Đường dẫn tệp tri thức nằm ngoài thư mục gốc: {relative_path!r}")
        return path


def _tenant_folder(tenant_code: str) -> str:
    if not tenant_code or not set(tenant_code) <= TENANT_CODE_CHARACTERS:
        raise ValueError(f"Mã doanh nghiệp không hợp lệ để làm thư mục: {tenant_code!r}")
    return f"tenant_{tenant_code}"
