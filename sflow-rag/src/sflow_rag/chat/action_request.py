"""Nhận ra câu nhờ trợ lý làm thay một thao tác trên đơn ("duyệt giúp", "tạo hộ đơn…") — hàm thuần. Trợ lý chỉ tra
cứu nên câu như vậy được từ chối ngay bằng lời giải thích, không gọi mô hình, không tính lượt hỏi."""

import re

from sflow_rag.common.messages import Language
from sflow_rag.ingestion.text_tools import strip_accents

ACTION_VERBS = ("duyet", "phe duyet", "tu choi", "tao", "gui", "dien", "sua", "xoa", "huy", "thu hoi", "nop")
"""Thao tác trên đơn (đã bỏ dấu)."""

ON_BEHALF_WORDS = ("giup", "dum", "gium", r"ho(?!\s+(so|tro|ten)\b)", r"thay(?!\s+(doi|the)\b)")
"""Từ nhờ làm thay đứng ngay sau thao tác (biểu thức) — "hộ" không tính khi là "hồ sơ", "hỗ trợ", "họ tên"; "thay"
không tính khi là "thay đổi", "thay thế"."""

ENGLISH_REQUESTS = re.compile(
    r"\b(please\s+)?(approve|reject|create|submit|cancel|delete|edit)\b.*\b(for me|on my behalf)\b"
)
"""Câu nhờ làm thay bằng tiếng Anh."""

ACTION_PATTERN = re.compile(
    r"\b(" + "|".join(re.escape(verb) for verb in ACTION_VERBS) + r")\s+(\w+\s+)?(" + "|".join(ON_BEHALF_WORDS) + r")"
    r"(?!\w)"
)
"""Thao tác, có thể cách một từ, rồi từ nhờ làm thay — "duyệt giúp", "duyệt đơn giúp", "tạo hộ"."""

CREATE_FOR_ME = re.compile(r"\btao\s+(mot\s+)?don\s+(\w+\s+){0,4}cho\s+(toi|minh|em)\b")
"""Câu "tạo đơn … cho tôi"."""

ACTION_REFUSALS = {
    Language.VI: (
        "Tôi chỉ **tra cứu** được thông tin, không thực hiện thao tác thay bạn như duyệt, từ chối, tạo hay sửa đơn. "
        "Bạn hãy mở đơn và thao tác trên trang Chi tiết đơn, hoặc tạo đơn ở trang Tạo đơn."
    ),
    Language.EN: (
        "I can only **look up** information; I cannot act on your behalf such as approving, rejecting, creating or "
        "editing requests. Please open the request and act on its detail page, or create one on the New request page."
    ),
}
"""Lời từ chối yêu cầu làm thay, theo ngôn ngữ của người hỏi."""


def is_action_request(question: str) -> bool:
    """Câu nhờ trợ lý làm thay một thao tác trên đơn, ví dụ "Duyệt giúp tôi đơn NGHI_PHEP-202610-0001"."""
    plain = " ".join(strip_accents(question).split())
    if ENGLISH_REQUESTS.search(plain) is not None:
        return True
    return ACTION_PATTERN.search(plain) is not None or CREATE_FOR_ME.search(plain) is not None
