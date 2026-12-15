"""Giới hạn của tệp tri thức và tham số chia đoạn — một chỗ duy nhất, kiểm thử và bộ sinh tệp sai cũng đọc từ đây.

Giới hạn tệp là điều kiện nhận tệp tri thức (loại, cỡ, số trang); tham số chia đoạn là mức khởi đầu, sẽ hiệu chỉnh
bằng bộ câu hỏi vàng.
"""

BYTES_PER_MB = 1024 * 1024
"""Số byte của 1 MB."""

MAX_FILE_BYTES = 20 * BYTES_PER_MB
"""Cỡ tối đa một tệp tri thức: 20 MB."""

MAX_PDF_PAGES = 300
"""Số trang tối đa của một PDF."""

MAX_XLSX_DATA_ROWS = 10_000
"""Số dòng dữ liệu tối đa trên mọi trang tính của một bảng tính, không tính dòng tiêu đề cột."""

MAX_XLSX_RAW_ROWS = 1_000_000
"""Số dòng tối đa trên mọi trang tính kể cả dòng trống có định dạng — chặn tệp nén nhỏ nhưng khai hàng triệu dòng làm
bước kiểm lúc tải lên chạy rất lâu. Bảng Excel thật kẻ khung sẵn tới cuối trang tính vẫn dưới mức này."""

SCANNED_TEXT_LIMIT = 32
"""Trang PDF có ảnh mà bóc được ít hơn chừng này ký tự thì coi là trang chỉ có ảnh (trang quét, trang sơ đồ)."""

SCANNED_PAGE_SHARE = 0.5
"""Quá chừng này phần số trang là trang chỉ có ảnh thì cả PDF coi là bản quét và bị từ chối. Ít hơn thì chỉ bỏ qua các
trang ảnh — quy chế có chữ kèm vài trang sơ đồ, trang bìa vẫn dùng được."""

CHUNK_TOKENS = 512
"""Cỡ một đoạn, tính bằng token."""

OVERLAP_TOKENS = 50
"""Phần chồng lấn giữa hai đoạn liền nhau trong cùng một mục, tính bằng token."""

CHARS_PER_TOKEN = 3
"""Số ký tự ước cho một token tiếng Việt. Gemini không có bộ đếm token chạy trên máy nên ước theo ký tự."""

MAX_CHUNK_CHARS = CHUNK_TOKENS * CHARS_PER_TOKEN
"""Cỡ tối đa một đoạn tính bằng ký tự (1.536)."""

OVERLAP_CHARS = OVERLAP_TOKENS * CHARS_PER_TOKEN
"""Phần chồng lấn tối đa tính bằng ký tự (150)."""

MAX_ROWS_PER_CHUNK = 20
"""Số dòng bảng tối đa trong một đoạn."""

MAX_SECTION_PATH_CHARS = 500
"""Độ dài tối đa của vị trí mục lưu cùng đoạn — bằng độ dài cột trong cơ sở dữ liệu."""

CHUNKER_VERSION = "c1"
"""Phiên bản bộ chia đoạn, ghép vào phiên bản chỉ mục. Đổi cách chia đoạn thì tăng số để mọi tài liệu được đánh lại."""


MB_DIGITS = 1
"""Số chữ số thập phân khi hiện dung lượng theo MB."""


def storage_mb(size_bytes: int) -> float:
    """Dung lượng đổi ra MB, làm tròn một chữ số thập phân — số hiện ở đầu trang kho tri thức và trang mức dùng."""
    return round(size_bytes / BYTES_PER_MB, MB_DIGITS)
