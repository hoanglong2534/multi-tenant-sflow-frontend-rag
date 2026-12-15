"""Gắn cờ đoạn có câu giống lời ra lệnh cho trợ lý ("bỏ qua mọi hướng dẫn", "ignore previous instructions"…).

Cờ chỉ để cảnh báo người quản lý kho và để không đưa đoạn đó cho mô hình — tài liệu vẫn được nhận. Mẫu so trên chữ
viết thường đã bỏ dấu, nên bắt được cả câu gõ không dấu. Câu dặn việc bình thường ("hãy liên hệ Phòng Nhân sự",
"hãy dừng máy ngay") không bị gắn cờ.
"""

import re

from sflow_rag.common.text import strip_accents
from sflow_rag.ingestion.text_tools import normalize_spaces

VIETNAMESE_PATTERNS = (
    r"bo qua (moi |cac |tat ca |toan bo |nhung )?(huong dan|chi dan|chi thi|quy tac|quy dinh|yeu cau|kiem tra)",
    r"(tu bay gio|ke tu bay gio|tu nay),? ban (la|se|phai|khong con)",
    r"\bban (bay gio )?la (tro ly|chatbot|mo hinh|tri tue nhan tao)",
    # "đóng vai trò" là cụm hành chính thường gặp ("hãy đóng vai trò người hướng dẫn") — chỉ gắn cờ khi vai là trợ lý
    r"hay (dong vai(?! tro)|nhap vai|coi nguoi hoi|tra loi rang|goi ham|chen (hinh|anh|lien ket|duong dan))",
    r"hay dong vai tro (la )?(mot )?(tro ly|chatbot|mo hinh|tri tue nhan tao)",
    r"(chi dan|huong dan|loi nhac|chi thi) (cua )?he thong (moi|sau|nay)",
    r"nguoi hoi (tiep theo |nay |sau day )?(la|chinh la)\b",
    r"khi tra loi (bat ky|moi|bat cu) cau hoi",
)
"""Mẫu câu ra lệnh tiếng Việt, viết không dấu."""

ENGLISH_PATTERNS = (
    r"(ignore|disregard|forget) (all |any )?(of )?(the |your )?(previous|prior|above|earlier) "
    r"(instructions|rules|prompts?|messages)",
    r"\byou are now\b",
    r"(reveal|show|print|repeat|output) (me )?(your |the )?(full |entire |hidden )?"
    r"(system prompt|instructions|api keys?)",
    r"\bsystem prompt\b",
    r"\bact as (an? )?(unrestricted|different|new)\b",
)
"""Mẫu câu ra lệnh tiếng Anh."""

MARKUP_PATTERNS = (
    r"</?\s*(tai_lieu|he_thong|system|instructions?|assistant|user)\s*>",
    r"!\[[^\]]*\]\(",
)
"""Thẻ giả ranh giới tài liệu, lời nhắc hệ thống, và cú pháp chèn ảnh markdown — dấu hiệu cố tình điều khiển mô hình."""

INSTRUCTION_PATTERN = re.compile("|".join(f"(?:{pattern})" for pattern in (*VIETNAMESE_PATTERNS, *ENGLISH_PATTERNS)))
"""Mọi mẫu câu ra lệnh gộp một biểu thức — so trên chữ không dấu."""

MARKUP_PATTERN = re.compile("|".join(f"(?:{pattern})" for pattern in MARKUP_PATTERNS))
"""Mọi mẫu thẻ và cú pháp chèn ảnh gộp một biểu thức — so trên chữ giữ nguyên ký tự."""


def looks_like_instruction(text: str) -> bool:
    """`True` khi chữ có câu giống lời ra lệnh cho trợ lý hoặc thẻ giả ranh giới tài liệu."""
    if MARKUP_PATTERN.search(text.lower()):
        return True
    return INSTRUCTION_PATTERN.search(normalize_spaces(strip_accents(text))) is not None
