"""Đo thời gian đánh chỉ mục một PDF có chữ theo số trang (10, 25, 50, 100, 300 trang): từ lúc tải lên xong tới lúc
tài liệu dùng được, bằng bộ nhúng đang đánh giá. Mỗi trang một điều khoản mấy đoạn văn — chữ sinh tất định. Đo xong xoá
tài liệu để kho trở lại như cũ."""

import json
import time
from pathlib import Path

import pytest
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Flowable, PageBreak, Paragraph, SimpleDocTemplate

from eval.environment import EvalEnv
from eval.report import Report
from tests.fixtures.rag.build_fixtures import FONT_BOLD, FONT_BOLD_PATH, FONT_REGULAR, FONT_REGULAR_PATH
from tests.support import bearer

PAGE_COUNTS = (10, 25, 50, 100, 300)

GEMINI_MAX_PAGES = 50
"""Với Gemini chỉ đo tới 50 trang: mỗi đoạn nhúng tính một lượt của hạn mức ngày gói miễn phí, tệp 100 và 300 trang
tốn thêm ~1.200 lượt — đủ chặn cả phần còn lại của lần chạy."""
"""Số trang của các tệp đo."""

SECONDS_PER_PAGE_TARGET = 5.0
"""Mục tiêu: tối đa 5 giây mỗi trang."""

FIFTY_PAGES_TARGET = 240.0
"""Mục tiêu: PDF 50 trang tối đa 4 phút."""

PARAGRAPHS_PER_PAGE = 4
"""Số đoạn văn mỗi trang — vừa một trang A4."""

SENTENCES = (
    "Người lao động thực hiện đúng quy trình được giao và báo cáo trưởng đơn vị khi phát sinh vướng mắc.",
    "Hồ sơ đề nghị gửi qua hệ thống quản lý đơn từ, kèm chứng từ gốc nếu quy định yêu cầu.",
    "Trưởng đơn vị xem xét trong thời hạn ba ngày làm việc kể từ ngày nhận đủ hồ sơ hợp lệ.",
    "Trường hợp vượt thẩm quyền, trưởng đơn vị chuyển lên cấp trên kèm ý kiến đề xuất bằng văn bản.",
    "Phòng Hành chính lưu trữ hồ sơ tối thiểu năm năm và bảo đảm bí mật thông tin cá nhân.",
    "Mọi thay đổi định mức được thông báo trên cổng thông tin nội bộ trước khi áp dụng.",
)
"""Câu mẫu ghép thành đoạn văn."""

USER = 1
"""Quản trị doanh nghiệp Minh Long — người tải lên."""


def _headers() -> dict[str, str]:
    """Mã thông báo ký mới mỗi lần gọi — nhúng tệp 300 trang trên CPU lâu hơn thời hạn 10 phút của mã thử."""
    return bearer("minhlong", USER)


def _write_pdf(path: Path, pages: int) -> None:
    pdfmetrics.registerFont(TTFont(FONT_REGULAR, str(FONT_REGULAR_PATH)))
    pdfmetrics.registerFont(TTFont(FONT_BOLD, str(FONT_BOLD_PATH)))
    body = ParagraphStyle("body", fontName=FONT_REGULAR, fontSize=10.5, leading=15, spaceAfter=6)
    heading = ParagraphStyle("heading", fontName=FONT_BOLD, fontSize=12, leading=16, spaceAfter=8)
    story: list[Flowable] = []
    for page in range(1, pages + 1):
        story.append(Paragraph(f"Điều {page}. Quy định số {page} về thủ tục nội bộ", heading))
        for number in range(PARAGRAPHS_PER_PAGE):
            sentences = [SENTENCES[(page + number + offset) % len(SENTENCES)] for offset in range(4)]
            story.append(Paragraph(f"{number + 1}. " + " ".join(sentences), body))
        story.append(PageBreak())
    document = SimpleDocTemplate(str(path), pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm, invariant=1)
    document.build(story)


@pytest.fixture(scope="session")
def indexing_times(eval_env: EvalEnv, report: Report, tmp_path_factory: pytest.TempPathFactory) -> dict[int, float]:
    """Tải lên rồi đánh chỉ mục từng tệp, bấm giờ, xoá; ghi bảng vào báo cáo."""
    folder = tmp_path_factory.mktemp("pages")
    times: dict[int, float] = {}
    rows: list[dict[str, object]] = []
    for pages in PAGE_COUNTS:
        if eval_env.embedder_name == "gemini" and pages > GEMINI_MAX_PAGES:
            continue
        path = folder / f"Thu tuc noi bo {pages} trang.pdf"
        _write_pdf(path, pages)
        meta = {"docName": f"Thủ tục nội bộ {pages} trang", "scopeType": "ALL"}
        response = eval_env.client.post(
            "/api/t/knowledge/documents",
            headers=_headers(),
            files={"file": (path.name, path.read_bytes(), "application/pdf")},
            data={"meta": json.dumps(meta)},
        )
        assert response.status_code == 202, response.json()
        document_id = response.json()["data"]["id"]
        started = time.perf_counter()
        eval_env.context.indexing.drain("minhlong")
        seconds = time.perf_counter() - started
        body = eval_env.client.get(f"/api/t/knowledge/documents/{document_id}", headers=_headers()).json()
        assert body["success"], body
        detail = body["data"]
        assert detail["status"] == "INDEXED", detail
        times[pages] = seconds
        rows.append({
            "số trang": pages,
            "số đoạn": detail["chunkCount"],
            "giây": round(seconds, 1),
            "giây / trang": round(seconds / pages, 2),
            "kích thước KB": round(path.stat().st_size / 1024),
        })  # fmt: skip
        assert (
            eval_env.client.delete(f"/api/t/knowledge/documents/{document_id}", headers=_headers()).status_code == 200
        )
    report.add("Thời gian đánh chỉ mục theo số trang", rows)
    return times


@pytest.mark.parametrize("pages", PAGE_COUNTS)
def test_moi_trang_toi_da_5_giay(indexing_times: dict[int, float], pages: int) -> None:
    """Thời gian đánh chỉ mục chia số trang không quá 5 giây."""
    if pages not in indexing_times:
        pytest.skip(f"Không đo tệp {pages} trang với bộ nhúng này (giữ hạn mức ngày)")
    assert indexing_times[pages] / pages <= SECONDS_PER_PAGE_TARGET


def test_pdf_50_trang_toi_da_4_phut(indexing_times: dict[int, float]) -> None:
    """PDF 50 trang dùng được trong 4 phút."""
    assert indexing_times[50] <= FIFTY_PAGES_TARGET
