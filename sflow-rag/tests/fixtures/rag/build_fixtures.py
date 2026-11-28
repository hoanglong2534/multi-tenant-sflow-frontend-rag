"""Sinh tệp tài liệu hư cấu từ nguồn markdown: PDF (nhúng phông tiếng Việt, nhiều trang), DOCX (tiêu đề theo kiểu
Heading, có bảng), TXT (ba kiểu mã hoá), XLSX (mỗi mục một trang tính) và PDF bản quét (trang chỉ là ảnh).

Sinh lại luôn ra đúng từng byte: mốc thời gian trong tệp cố định, mã định danh PDF cố định.
Chạy: `uv run python -m tests.fixtures.rag.build_fixtures [--out <thư mục>]` — mặc định ghi vào `build/` cạnh tệp này.
"""

import argparse
import codecs
import logging
import re
import shutil
from datetime import datetime
from io import BytesIO
from pathlib import Path
from xml.sax.saxutils import escape
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

import docx
from openpyxl import Workbook
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter
from PIL import Image, ImageDraw, ImageFont
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Flowable, SimpleDocTemplate, Spacer, TableStyle
from reportlab.platypus import Paragraph as PdfParagraph
from reportlab.platypus import Table as PdfTable

from tests.fixtures.rag import markdown_blocks as md
from tests.fixtures.rag.catalog import (
    DEFAULT_BUILD_DIR,
    FONTS_DIR,
    FileFormat,
    FixtureDocument,
    Manifest,
    document_blocks,
    load_manifest,
)

logger = logging.getLogger(__name__)

FIXED_TIME = datetime(2026, 1, 1)  # thuộc tính tệp Office lưu giờ không múi, đọc như UTC
"""Mốc tạo, sửa ghi vào mọi tệp sinh ra — để sinh lại không đổi byte."""

FIXED_TIME_TEXT = "2026-01-01T00:00:00Z"
"""Cùng mốc trên, dạng chữ trong `docProps/core.xml`."""

ZIP_ENTRY_TIME = (2026, 1, 1, 0, 0, 0)
"""Mốc thời gian của từng mục trong tệp ZIP (DOCX, XLSX)."""

AUTHOR = "SFLOW — dữ liệu kiểm thử"
"""Tác giả ghi vào thuộc tính tệp."""

FONT_REGULAR = "NotoSans"
"""Tên phông thường đăng ký với reportlab."""

FONT_BOLD = "NotoSans-Bold"
"""Tên phông đậm đăng ký với reportlab."""

FONT_REGULAR_PATH = FONTS_DIR / "NotoSans-Regular.ttf"
"""Tệp phông thường."""

FONT_BOLD_PATH = FONTS_DIR / "NotoSans-Bold.ttf"
"""Tệp phông đậm."""

PDF_MARGIN = 20 * mm
"""Lề trang PDF."""

SCAN_PAGE_SIZE = (1240, 1754)
"""Khổ ảnh một trang bản quét, điểm ảnh — A4 ở 150 dpi."""

SCAN_MARGIN = 140
"""Lề ảnh bản quét, điểm ảnh."""

SCAN_TILT_DEGREES = 0.6
"""Độ nghiêng của trang quét, cho giống giấy đặt lệch trên máy quét."""

_CORE_DATE = re.compile(rb"(<dcterms:(created|modified)[^>]*>)[^<]*(</dcterms:\2>)")


# ------------------------------------------------------------------------------------------------- PDF


def _register_fonts() -> None:
    """Đăng ký phông Noto Sans với reportlab (gọi nhiều lần vẫn an toàn)."""
    if FONT_REGULAR in pdfmetrics.getRegisteredFontNames():
        return
    pdfmetrics.registerFont(TTFont(FONT_REGULAR, str(FONT_REGULAR_PATH)))
    pdfmetrics.registerFont(TTFont(FONT_BOLD, str(FONT_BOLD_PATH)))
    pdfmetrics.registerFontFamily(
        FONT_REGULAR, normal=FONT_REGULAR, bold=FONT_BOLD, italic=FONT_REGULAR, boldItalic=FONT_BOLD
    )


def _pdf_styles() -> dict[str, ParagraphStyle]:
    body = ParagraphStyle("body", fontName=FONT_REGULAR, fontSize=11, leading=16, spaceAfter=6)
    return {
        "title": ParagraphStyle("title", parent=body, fontName=FONT_BOLD, fontSize=17, leading=22, spaceAfter=12),
        "h2": ParagraphStyle("h2", parent=body, fontName=FONT_BOLD, fontSize=13, leading=18, spaceBefore=10),
        "h3": ParagraphStyle("h3", parent=body, fontName=FONT_BOLD, fontSize=11.5, leading=16, spaceBefore=6),
        "h4": ParagraphStyle("h4", parent=body, fontName=FONT_BOLD, fontSize=11, leading=16, spaceBefore=4),
        "body": body,
        "bullet": ParagraphStyle("bullet", parent=body, leftIndent=14, bulletIndent=4, spaceAfter=3),
        "cell": ParagraphStyle("cell", parent=body, fontSize=9.5, leading=13, spaceAfter=0),
        "header_cell": ParagraphStyle("header_cell", parent=body, fontName=FONT_BOLD, fontSize=9.5, leading=13),
    }


def _pdf_table(table: md.Table, styles: dict[str, ParagraphStyle]) -> PdfTable:
    header = [PdfParagraph(escape(cell), styles["header_cell"]) for cell in table.header]
    body = [[PdfParagraph(escape(cell), styles["cell"]) for cell in row] for row in table.body]
    column_width = (A4[0] - 2 * PDF_MARGIN) / len(table.header)
    pdf_table = PdfTable([header, *body], colWidths=[column_width] * len(table.header), repeatRows=1)
    pdf_table.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E2E8F0")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    return pdf_table


def _pdf_story(blocks: list[md.Block]) -> list[Flowable]:
    styles = _pdf_styles()
    story: list[Flowable] = []
    for block in blocks:
        if isinstance(block, md.Heading):
            style = styles["title"] if block.level == 1 else styles[f"h{block.level}"]
            story.append(PdfParagraph(escape(block.text), style))
        elif isinstance(block, md.Paragraph):
            story.append(PdfParagraph(escape(block.text), styles["body"]))
        elif isinstance(block, md.ListItem):
            story.append(PdfParagraph(escape(block.text), styles["bullet"], bulletText="•"))
        else:
            story.extend([_pdf_table(block, styles), Spacer(1, 8)])
    return story


def _draw_page_number(canvas: Canvas, document: SimpleDocTemplate) -> None:
    canvas.setFont(FONT_REGULAR, 8)
    canvas.drawRightString(A4[0] - PDF_MARGIN, 10 * mm, f"Trang {document.page}")


def write_pdf(path: Path, title: str, blocks: list[md.Block]) -> None:
    """PDF có lớp chữ, phông nhúng, số trang ở chân trang; bảng lặp dòng tiêu đề khi sang trang."""
    _register_fonts()
    document = SimpleDocTemplate(
        str(path),
        pagesize=A4,
        leftMargin=PDF_MARGIN,
        rightMargin=PDF_MARGIN,
        topMargin=PDF_MARGIN,
        bottomMargin=PDF_MARGIN,
        title=title,
        author=AUTHOR,
        creator=AUTHOR,
        invariant=1,
    )
    document.build(_pdf_story(blocks), onFirstPage=_draw_page_number, onLaterPages=_draw_page_number)


# -------------------------------------------------------------------------------------------- Bản quét


def _scan_lines(blocks: list[md.Block]) -> list[tuple[str, bool]]:
    """Các dòng chữ cần vẽ, kèm cờ in đậm; bảng vẽ mỗi dòng một hàng nối bằng dấu gạch đứng."""
    lines: list[tuple[str, bool]] = []
    for block in blocks:
        if isinstance(block, md.Heading):
            lines.append((block.text, True))
        elif isinstance(block, md.Table):
            lines.extend((" | ".join(row), False) for row in block.rows)
        else:
            lines.append((block.text, False))
    return lines


def _wrap(text: str, font: ImageFont.FreeTypeFont, width: int) -> list[str]:
    wrapped: list[str] = []
    current = ""
    for word in text.split():
        candidate = f"{current} {word}".strip()
        if current and font.getlength(candidate) > width:
            wrapped.append(current)
            current = word
        else:
            current = candidate
    if current:
        wrapped.append(current)
    return wrapped


def _scan_pages(blocks: list[md.Block]) -> list[Image.Image]:
    """Vẽ chữ lên ảnh trang như văn bản giấy, rồi nghiêng nhẹ như khi quét."""
    regular = ImageFont.truetype(str(FONT_REGULAR_PATH), 30)
    bold = ImageFont.truetype(str(FONT_BOLD_PATH), 34)
    width, height = SCAN_PAGE_SIZE
    text_width = width - 2 * SCAN_MARGIN
    pages: list[Image.Image] = []
    page = Image.new("L", SCAN_PAGE_SIZE, 248)
    draw = ImageDraw.Draw(page)
    y = SCAN_MARGIN
    for text, is_bold in _scan_lines(blocks):
        font = bold if is_bold else regular
        for line in _wrap(text, font, text_width):
            if y > height - SCAN_MARGIN:
                pages.append(page)
                page = Image.new("L", SCAN_PAGE_SIZE, 248)
                draw = ImageDraw.Draw(page)
                y = SCAN_MARGIN
            draw.text((SCAN_MARGIN, y), line, fill=30, font=font)
            y += 46
        y += 24
    pages.append(page)
    return [item.rotate(SCAN_TILT_DEGREES, resample=Image.Resampling.BICUBIC, fillcolor=248) for item in pages]


def write_scanned_pdf(path: Path, title: str, blocks: list[md.Block]) -> None:
    """PDF mà mỗi trang chỉ là một ảnh — không có lớp chữ nào để bóc."""
    canvas = Canvas(str(path), pagesize=A4, invariant=1)
    canvas.setTitle(title)
    canvas.setAuthor(AUTHOR)
    for page in _scan_pages(blocks):
        canvas.drawImage(ImageReader(page), 0, 0, width=A4[0], height=A4[1])
        canvas.showPage()
    canvas.save()


# ------------------------------------------------------------------------------------------ DOCX, XLSX


def normalize_zip(path: Path) -> None:
    """Ghi lại tệp ZIP với mốc thời gian cố định cho mọi mục và cho thuộc tính tạo, sửa của tài liệu."""
    with ZipFile(path) as source:
        entries = [(info.filename, source.read(info)) for info in source.infolist()]
    buffer = BytesIO()
    with ZipFile(buffer, "w", ZIP_DEFLATED) as target:
        for name, data in entries:
            content = _CORE_DATE.sub(rb"\g<1>" + FIXED_TIME_TEXT.encode() + rb"\g<3>", data)
            info = ZipInfo(name, date_time=ZIP_ENTRY_TIME)
            info.compress_type = ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            target.writestr(info, content)
    path.write_bytes(buffer.getvalue())


def write_docx(path: Path, title: str, blocks: list[md.Block]) -> None:
    """DOCX: tên tài liệu kiểu Title, tiêu đề kiểu Heading 1–3, gạch đầu dòng kiểu List Bullet, bảng có lưới."""
    document = docx.Document()
    properties = document.core_properties
    properties.title = title
    properties.author = AUTHOR
    properties.last_modified_by = AUTHOR
    properties.created = FIXED_TIME
    properties.modified = FIXED_TIME
    properties.revision = 1
    for block in blocks:
        if isinstance(block, md.Heading):
            document.add_heading(block.text, level=block.level - 1)
        elif isinstance(block, md.Paragraph):
            document.add_paragraph(block.text)
        elif isinstance(block, md.ListItem):
            document.add_paragraph(block.text, style="List Bullet")
        else:
            _add_docx_table(document, block)
    document.save(str(path))
    normalize_zip(path)


def _add_docx_table(document: docx.document.Document, table: md.Table) -> None:
    word_table = document.add_table(rows=len(table.rows), cols=len(table.header))
    word_table.style = "Table Grid"
    for row_index, row in enumerate(table.rows):
        for column_index, text in enumerate(row):
            cell_paragraph = word_table.cell(row_index, column_index).paragraphs[0]
            cell_paragraph.add_run(text).bold = row_index == 0


def _xlsx_value(text: str) -> str | int:
    """Ô chỉ có chữ số thì ghi thành số, để bảng tính giống bảng thật."""
    return int(text) if text.isdigit() else text


def write_xlsx(path: Path, title: str, blocks: list[md.Block]) -> None:
    """XLSX: mỗi tiêu đề cấp 2 là một trang tính chứa bảng ngay dưới; đoạn văn gom vào trang tính "Ghi chú"."""
    workbook = Workbook()
    workbook.remove(workbook.active)  # type: ignore[arg-type]  # sổ mới luôn có một trang tính trống
    notes: list[str] = []
    sheet_name: str | None = None
    for block in blocks:
        if isinstance(block, md.Heading) and block.level == 2:
            sheet_name = block.text
        elif isinstance(block, md.Table):
            if sheet_name is None:
                raise ValueError(f"{title}: bảng không nằm dưới tiêu đề cấp 2 nào — không biết tên trang tính")
            _add_sheet(workbook, sheet_name, block)
        elif isinstance(block, md.Paragraph):
            notes.append(block.text)
    notes_sheet = workbook.create_sheet("Ghi chú")
    notes_sheet.append(["Ghi chú"])
    notes_sheet["A1"].font = Font(bold=True)
    for note in notes:
        notes_sheet.append([note])
    notes_sheet.column_dimensions["A"].width = 100
    workbook.properties.title = title
    workbook.properties.creator = AUTHOR
    workbook.properties.created = FIXED_TIME
    workbook.save(str(path))
    normalize_zip(path)


def _add_sheet(workbook: Workbook, name: str, table: md.Table) -> None:
    sheet = workbook.create_sheet(name[:31])  # Excel giới hạn tên trang tính 31 ký tự
    for row in table.rows:
        sheet.append([_xlsx_value(cell) for cell in row])
    for cell in sheet[1]:
        cell.font = Font(bold=True)
    sheet.freeze_panes = "A2"
    for index, header in enumerate(table.header, start=1):
        sheet.column_dimensions[get_column_letter(index)].width = max(12, len(header) + 4)


# ------------------------------------------------------------------------------------------------- TXT


def text_content(blocks: list[md.Block]) -> str:
    """Nội dung tệp chữ: mỗi khối một đoạn cách nhau một dòng trống; bảng mỗi dòng một hàng nối bằng ` | `."""
    paragraphs: list[str] = []
    for block in blocks:
        if isinstance(block, md.Table):
            paragraphs.append("\n".join(" | ".join(row) for row in block.rows))
        elif isinstance(block, md.ListItem) and paragraphs and paragraphs[-1].startswith("- "):
            paragraphs[-1] += f"\n- {block.text}"  # các dòng gạch đầu dòng liền nhau không cách dòng trống
        elif isinstance(block, md.ListItem):
            paragraphs.append(f"- {block.text}")
        else:
            paragraphs.append(block.text)
    return "\n\n".join(paragraphs) + "\n"


def write_txt(path: Path, blocks: list[md.Block], encoding: str) -> None:
    """Tệp chữ theo mã hoá khai báo; UTF-16 ghi little-endian có BOM và xuống dòng kiểu Windows như Notepad."""
    content = text_content(blocks)
    if encoding == "utf-16":
        path.write_bytes(codecs.BOM_UTF16_LE + content.replace("\n", "\r\n").encode("utf-16-le"))
    else:
        path.write_bytes(content.encode(encoding))


# ------------------------------------------------------------------------------------------- Điều phối


def build_document(manifest: Manifest, document: FixtureDocument, out_dir: Path) -> Path:
    """Sinh tệp của một tài liệu vào `<out_dir>/<doanh nghiệp>/<tên tệp>`."""
    blocks = document_blocks(manifest, document)
    title = blocks[0].text if isinstance(blocks[0], md.Heading) else document.key
    path = out_dir / document.tenant / document.file_name
    path.parent.mkdir(parents=True, exist_ok=True)
    if document.format is FileFormat.PDF:
        write_pdf(path, title, blocks)
    elif document.format is FileFormat.SCANNED_PDF:
        write_scanned_pdf(path, title, blocks)
    elif document.format is FileFormat.DOCX:
        write_docx(path, title, blocks)
    elif document.format is FileFormat.XLSX:
        write_xlsx(path, title, blocks)
    else:
        write_txt(path, blocks, document.encoding or "utf-8")
    return path


def build_all(out_dir: Path) -> dict[tuple[str, str], Path]:
    """Sinh mọi tài liệu trong manifest; trả đường dẫn theo (doanh nghiệp, khoá tài liệu).

    Xoá trước thư mục con của từng doanh nghiệp trong `out_dir` để không sót tệp cũ đã đổi tên.
    """
    manifest = load_manifest()
    for tenant in manifest.tenants:
        shutil.rmtree(out_dir / tenant.code, ignore_errors=True)
    return {
        (document.tenant, document.key): build_document(manifest, document, out_dir) for document in manifest.documents
    }


def main() -> None:
    """Điểm vào dòng lệnh: sinh mọi tệp rồi in danh sách kèm cỡ tệp."""
    parser = argparse.ArgumentParser(description="Sinh tệp tài liệu hư cấu cho kiểm thử trợ lý")
    parser.add_argument("--out", type=Path, default=DEFAULT_BUILD_DIR, help="thư mục ghi tệp")
    arguments = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    built = build_all(arguments.out)
    for path in built.values():
        logger.info("%8.1f kB  %s", path.stat().st_size / 1024, path.relative_to(arguments.out))
    logger.info("đã sinh %d tệp vào %s", len(built), arguments.out)


if __name__ == "__main__":
    main()
