"""Nhận ra câu nhờ trợ lý làm thay một thao tác trên đơn ("duyệt giúp", "tạo hộ đơn…") — hàm thuần. Trợ lý chỉ tra
cứu nên câu như vậy được từ chối ngay bằng lời giải thích, không gọi mô hình, không tính lượt hỏi."""

import re

from sflow_rag.common.messages import Language
from sflow_rag.common.text import strip_accents

ACTION_VERBS = ("duyet", "phe duyet", "tu choi", "tao", "gui", "dien", "sua", "xoa", "huy", "thu hoi", "nop")
"""Thao tác trên đơn (đã bỏ dấu)."""

VERB_GROUP = "(" + "|".join(re.escape(verb) for verb in ACTION_VERBS) + ")"
"""Nhóm biểu thức khớp một thao tác."""

CLEAR_HELP = "(giup|dum|gium)"
"""Từ nhờ làm thay chắc chắn: "giúp", "dùm", "giùm"."""

AMBIGUOUS_HELP = r"(ho|thay)(?=\s+(toi|em|minh|don)\b)"
""""hộ", "thay" vừa là lời nhờ ("duyệt hộ tôi") vừa nằm trong danh từ, câu hỏi quy định ("người duyệt thay", "Ai duyệt
thay khi trưởng phòng vắng?", "hộ khẩu") — chỉ tính là nhờ khi theo sau là người được giúp hoặc chữ "đơn"."""

BENEFICIARY = "(toi|em|minh)"
"""Người được giúp — chính người hỏi."""

NOT_AFTER_OTHER_SUBJECT = r"(?<!\bai )(?<!\bnguoi )(?<!\bduoc )"
"""Thao tác đứng ngay sau "ai", "người", "được" là câu hỏi về người làm hoặc về quy định ("Ai duyệt thay…", "Người
duyệt thay…", "Có được nộp hộ đơn…"), không phải lời nhờ."""

ACTION_PATTERN = re.compile(
    NOT_AFTER_OTHER_SUBJECT + rf"\b{VERB_GROUP}\s+(\w+\s+)?({CLEAR_HELP}|{AMBIGUOUS_HELP})(?!\w)"
)
"""Thao tác, có thể cách một từ, rồi từ nhờ làm thay — "duyệt giúp", "duyệt đơn giúp", "tạo hộ tôi", "sửa hộ đơn"."""

HELP_ME_AT_END = re.compile(
    NOT_AFTER_OTHER_SUBJECT + rf"\b{VERB_GROUP}\s+(\w+\s+){{0,4}}(giup|dum|gium|ho|thay)\s+{BENEFICIARY}\b"
)
"""Lời nhờ đứng sau vài từ — "tạo đơn nghỉ phép giúp tôi", "gửi mail cho trưởng phòng giúp tôi"."""

IMPERATIVE = re.compile(rf"^(ban\s+)?(hay|lam on|vui long)\s+{VERB_GROUP}\b")
"""Câu mệnh lệnh mở đầu bằng "Hãy", "Làm ơn", "Vui lòng" + thao tác — "Hãy duyệt đơn…"."""

ENGLISH_REQUESTS = re.compile(
    r"\b(please\s+)?(approve|reject|create|submit|cancel|delete|edit)\b.*\b(for me|on my behalf)\b"
)
"""Câu nhờ làm thay bằng tiếng Anh."""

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
    patterns = (ACTION_PATTERN, HELP_ME_AT_END, IMPERATIVE, CREATE_FOR_ME)
    return any(pattern.search(plain) is not None for pattern in patterns)
