"""Câu báo tiếng Việt và tiếng Anh của các mã `MSG-*` mà rag-service trả, chọn theo tiêu đề `Accept-Language`.

Giao diện tự hiện câu báo theo mã trong kho của nó; câu ở đây để phản hồi tự đủ nghĩa khi đọc thẳng (Swagger,
nhật ký, service khác). Câu viết bằng chữ thuần, không thẻ HTML; tham số điền sẵn ở máy chủ.
"""

import logging
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum

from sflow_rag.common.clock import VIETNAM_TIME

logger = logging.getLogger(__name__)


class Language(StrEnum):
    """Hai ngôn ngữ của giao diện và câu báo."""

    VI = "vi"
    EN = "en"


@dataclass(frozen=True)
class Message:
    """Một câu báo hai ngôn ngữ.

    `vi`, `en` có thể chứa chỗ điền `{ten}`; `vi_plain`, `en_plain` là câu ngắn hơn dùng khi máy chủ không có đủ
    tham số (ví dụ không biết tên chức năng đang bị chặn) — câu ngắn cũng có thể có chỗ điền của các tham số luôn có.
    """

    vi: str
    en: str
    vi_plain: str | None = None
    en_plain: str | None = None


MESSAGES: dict[str, Message] = {
    "MSG-12": Message(
        "Tài khoản của bạn đang bị khoá. Vui lòng liên hệ quản trị viên.",
        "Your account is locked. Please contact your administrator.",
    ),
    "MSG-13": Message(
        "Doanh nghiệp {ten} đang tạm khoá nên hiện không đăng nhập được. Vui lòng liên hệ bộ phận hỗ trợ.",
        "Company {ten} is suspended, so signing in is not possible right now. Please contact support.",
    ),
    "MSG-14": Message(
        "Dịch vụ của doanh nghiệp {ten} đã hết hạn ngày {ngay}. Vui lòng liên hệ bộ phận hỗ trợ để gia hạn.",
        "The service for company {ten} expired on {ngay}. Please contact support to renew.",
    ),
    "MSG-15": Message(
        "Doanh nghiệp {ten} đã chấm dứt sử dụng dịch vụ.",
        "Company {ten} has terminated the service.",
    ),
    "MSG-16": Message(
        "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.",
        "Your session has expired. Please sign in again.",
    ),
    "MSG-18": Message(
        "Dịch vụ của doanh nghiệp {ten} bắt đầu từ ngày {ngay}. Bạn đăng nhập được từ ngày đó.",
        "The service for company {ten} starts on {ngay}. You can sign in from that date.",
    ),
    "MSG-30": Message(
        "Bạn không có quyền truy cập chức năng này. Chức năng yêu cầu quyền {quyen}. "
        "Vui lòng liên hệ quản trị viên doanh nghiệp nếu bạn cần quyền này.",
        "You do not have access to this feature. It requires the permission {quyen}. "
        "Please contact your company administrator if you need it.",
        vi_plain="Bạn không có quyền truy cập chức năng này.",
        en_plain="You do not have access to this feature.",
    ),
    "MSG-31": Message(
        "Gói dịch vụ của doanh nghiệp không bao gồm mô-đun {mo_dun}. Vui lòng liên hệ bộ phận hỗ trợ để nâng gói.",
        "Your company's service package does not include the {mo_dun} module. Please contact support to upgrade.",
    ),
    "MSG-32": Message(
        "Không tìm thấy nội dung bạn yêu cầu. Nội dung có thể đã bị xoá hoặc bạn không có quyền xem.",
        "The content you requested was not found. It may have been deleted, or you may not have permission to view it.",
    ),
    "MSG-34": Message(
        "{doi_tuong} {ten} đang ở trạng thái {trang_thai} nên không thực hiện được thao tác này. "
        "Tải lại trang để xem trạng thái mới.",
        "{doi_tuong} {ten} is in status {trang_thai}, so this action cannot be performed. "
        "Reload the page to see the latest status.",
        vi_plain="Đối tượng đã đổi trạng thái nên không thực hiện được thao tác. Tải lại trang để xem trạng thái mới.",
        en_plain="This item has changed status, so the action cannot be performed. Reload the page to see it.",
    ),
    "MSG-41": Message(
        "Không tải tệp lên được. Gói {ten_goi} cho phép {han_muc} GB dung lượng, doanh nghiệp đã dùng {hien_tai} GB.",
        "Cannot upload the file. The {ten_goi} package allows {han_muc} GB of storage and your company has used "
        "{hien_tai} GB.",
    ),
    "MSG-44": Message(
        "Đã dùng hết lượt hỏi trợ lý ảo trong tháng. Gói {ten_goi} cho phép {han_muc} lượt mỗi tháng.",
        "The assistant question allowance for this month is used up. The {ten_goi} package allows {han_muc} "
        "questions per month.",
        vi_plain="Đã dùng hết lượt hỏi trợ lý ảo trong tháng.",
        en_plain="The assistant question allowance for this month is used up.",
    ),
    "MSG-50": Message(
        "Không tải được dữ liệu. Vui lòng thử lại.",
        "Could not load data. Please try again.",
    ),
    "MSG-51": Message(
        "Không kết nối được tới dữ liệu doanh nghiệp. Vui lòng thử lại sau.",
        "Could not connect to your company's data. Please try again later.",
    ),
    "MSG-57": Message(
        "Trợ lý ảo hiện không trả lời được. Vui lòng thử lại sau ít phút.",
        "The assistant cannot answer right now. Please try again in a few minutes.",
    ),
    "MSG-84": Message(
        "Tệp không hợp lệ. Chỉ chấp nhận {danh_sach}, dung lượng tối đa {toi_da} MB. "
        "Tệp bạn chọn là {duoi_that}, {kich_thuoc} MB.",
        "The file is not valid. Only {danh_sach} files up to {toi_da} MB are accepted. "
        "The file you chose is {duoi_that}, {kich_thuoc} MB.",
    ),
    "MSG-120": Message(
        "Tệp {ten_tep} vượt giới hạn: PDF tối đa 300 trang, bảng tính tối đa 10.000 dòng. Tệp này có {so_luong}. "
        "Hãy tách tệp thành nhiều phần.",
        "The file {ten_tep} is over the limit: PDF files may have at most 300 pages, spreadsheets at most "
        "10,000 rows. This file has {so_luong}. Split it into several files.",
    ),
    "MSG-121": Message(
        "Kho tri thức đã dùng {hien_tai}/{tran} đoạn của gói {ten_goi}. Tài liệu {ten_tai_lieu} cần thêm khoảng "
        "{so_doan} đoạn nên chưa đưa vào kho được. Các tài liệu đã có vẫn dùng bình thường. Hãy xoá bớt tài liệu cũ "
        "hoặc nâng gói.",
        "The knowledge base has used {hien_tai}/{tran} chunks of the {ten_goi} package. The document {ten_tai_lieu} "
        "needs about {so_doan} more chunks, so it was not added. Existing documents still work. Delete old "
        "documents or upgrade the package.",
        vi_plain="Kho tri thức đã dùng {hien_tai}/{tran} đoạn của gói {ten_goi} nên chưa nhận thêm tài liệu. "
        "Các tài liệu đã có vẫn dùng bình thường. Hãy xoá bớt tài liệu cũ hoặc nâng gói.",
        en_plain="The knowledge base has used {hien_tai}/{tran} chunks of the {ten_goi} package, so no more "
        "documents can be added. Existing documents still work. Delete old documents or upgrade the package.",
    ),
    "MSG-122": Message(
        "Trợ lý ảo đã hết lượt dùng chung của hôm nay. Vui lòng quay lại sau {gio_dat_lai}. Lượt hỏi trong tháng của "
        "doanh nghiệp không bị trừ.",
        "The assistant has used up today's shared allowance. Please come back after {gio_dat_lai}. Your company's "
        "monthly questions were not deducted.",
    ),
    "MSG-123": Message(
        "Tôi không tìm thấy căn cứ trong các tài liệu nội bộ bạn được xem để trả lời câu hỏi này, nên không đưa ra câu "
        "trả lời. Bạn có thể hỏi cụ thể hơn, hoặc liên hệ bộ phận phụ trách.",
        "I could not find support in the internal documents you can view to answer this question, so I will not "
        "give an answer. Try asking more specifically, or contact the responsible department.",
    ),
    "MSG-124": Message(
        'Xin chào! Tôi trả lời câu hỏi về quy định nội bộ kèm nguồn, và tra cứu được đơn của bạn. Ví dụ: "Nghỉ phép '
        'năm được bao nhiêu ngày?"',
        "Hello! I answer questions about internal rules with sources, and I can look up your requests. For example: "
        '"How many days of annual leave do I get?"',
    ),
    "MSG-137": Message(
        "Câu hỏi cần từ 3 đến 2.000 ký tự. Câu hỏi hiện có {n} ký tự.",
        "A question must be between 3 and 2,000 characters. Yours has {n} characters.",
    ),
    "MSG-127": Message(
        "Tệp {ten_tep} là bản quét ảnh, Hệ thống không đọc được chữ trong đó. Hãy tải lên bản PDF có chữ chọn được, "
        "hoặc tệp DOCX.",
        "The file {ten_tep} is a scanned image, so the System cannot read any text in it. Upload a PDF with "
        "selectable text, or a DOCX file.",
    ),
    "MSG-136": Message(
        "Tài liệu {ten_tai_lieu} đang được xử lý. Vui lòng chờ xử lý xong rồi thao tác lại.",
        "The document {ten_tai_lieu} is being processed. Please wait until processing finishes and try again.",
    ),
    "MSG-138": Message(
        "Tài liệu {ten_tai_lieu} đang chờ Hệ thống tự xử lý lại lúc {gio_thu_lai}. Vui lòng thao tác lại sau giờ đó, "
        "hoặc xoá tài liệu nếu không cần nữa.",
        "The document {ten_tai_lieu} is waiting for the System to process it again automatically at {gio_thu_lai}. "
        "Please try again after that time, or delete the document if you no longer need it.",
    ),
    "MSG-58": Message(
        "Dữ liệu gửi lên chưa hợp lệ ở {n} ô. Sửa các ô được đánh dấu rồi gửi lại.",
        "The submitted data is invalid in {n} fields. Fix the highlighted fields and submit again.",
    ),
    "MSG-59": Message(
        "Hệ thống gặp sự cố nên thao tác chưa được thực hiện. Vui lòng thử lại sau ít phút; "
        "nếu vẫn lỗi, báo hỗ trợ kèm mã tham chiếu {ma}.",
        "The System ran into a problem, so the action was not completed. Please try again in a few minutes; "
        "if it keeps failing, contact support with reference code {ma}.",
    ),
}
"""Kho câu báo của rag-service. Lô nào dùng mã mới thì thêm vào đây cùng câu tiếng Anh."""

FIELD_MESSAGES: dict[str, Message] = {
    "required": Message("Bắt buộc nhập.", "This field is required."),
    "invalid": Message("Giá trị không hợp lệ.", "The value is not valid."),
    "page": Message("Số trang phải từ 0 đến {max}.", "Page must be between 0 and {max}."),
    "size": Message("Số dòng mỗi trang phải từ 1 đến {max}.", "Page size must be between 1 and {max}."),
    "sort": Message(
        "Không sắp xếp được theo {truong}. Chỉ nhận: {cho_phep}.",
        "Cannot sort by {truong}. Allowed: {cho_phep}.",
    ),
    "min_length": Message("Cần ít nhất {min} ký tự.", "Enter at least {min} characters."),
    "max_length": Message("Tối đa {max} ký tự.", "Enter at most {max} characters."),
    "not_allowed": Message("Bỏ trống ô này với phạm vi đã chọn.", "Leave this empty for the selected scope."),
    "missing_ref": Message("Không còn tồn tại — hãy chọn lại.", "No longer exists — choose again."),
    "json": Message("Phải là một đối tượng JSON.", "Must be a JSON object."),
    "no_spaces": Message("Không được chứa khoảng trắng.", "Must not contain spaces."),
    "no_saved_key": Message(
        "Chưa có khoá riêng nào được lưu — nhập khoá để thử.", "No private key is saved — enter a key to test."
    ),
    "key_refused": Message(
        "Dịch vụ mô hình ngôn ngữ không nhận khoá này — kiểm tra lại khoá rồi lưu lại.",
        "The language model service does not accept this key — check the key and save again.",
    ),
    "month_format": Message("Tháng phải có dạng yyyy-MM.", "Month must look like yyyy-MM."),
    "month_future": Message("Không xem được tháng chưa tới.", "A future month cannot be viewed."),
    "one_target": Message(
        "Gửi đúng một trong hai: mẫu đơn hoặc đơn.", "Send exactly one of the two: a form or a request."
    ),
}
"""Câu báo của từng ô nhập trong `error.fields`."""

MODULE_NAMES: dict[str, Message] = {
    "ai": Message("Trợ lý ảo", "AI assistant"),
}
"""Tên mô-đun theo gói, điền vào câu báo mô-đun không có trong gói."""

PERMISSION_NAMES: dict[str, Message] = {
    "KNOWLEDGE_MANAGE": Message("Quản lý tài liệu tri thức", "Manage knowledge documents"),
    "KNOWLEDGE_QUERY": Message("Sử dụng trợ lý ảo", "Use the AI assistant"),
}
"""Tên quyền bằng ngôn ngữ nghiệp vụ cho các quyền mà rag-service kiểm."""


def pick_language(accept_language: str | None) -> Language:
    """Ngôn ngữ của phản hồi: tiếng Anh khi tiêu đề bắt đầu bằng `en`, còn lại tiếng Việt."""
    if accept_language is not None and accept_language.strip().lower().startswith("en"):
        return Language.EN
    return Language.VI


def _pick(message: Message, language: Language) -> tuple[str, str | None]:
    if language == Language.EN:
        return message.en, message.en_plain
    return message.vi, message.vi_plain


def render(
    catalog: dict[str, Message], key: str, language: Language, params: Mapping[str, object] | None = None
) -> str:
    """Câu báo đã điền tham số. Thiếu tham số thì dùng câu không chỗ điền nếu có, không thì để nguyên chỗ trống.

    Tham số là `Message` thì lấy bản đúng ngôn ngữ — cho tham số có chữ, như "301 trang" / "301 pages".
    """
    template, plain = _pick(catalog[key], language)
    values = {
        name: _pick(value, language)[0] if isinstance(value, Message) else value
        for name, value in (params or {}).items()
    }
    try:
        return template.format_map(values)
    except KeyError:
        fallback = template if plain is None else plain
        return fallback.format_map(_KeepMissing(values))


TIME_FORMATS = {Language.VI: "%H:%M %d/%m/%Y", Language.EN: "%H:%M %Y-%m-%d"}
"""Cách ghi mốc thời gian theo ngôn ngữ, giờ Việt Nam: "14:05 16/12/2026" tiếng Việt, "14:05 2026-12-16" tiếng Anh."""


def local_time_message(moment: datetime) -> Message:
    """Mốc giờ đổi sang giờ Việt Nam, viết sẵn cả hai ngôn ngữ — dùng làm tham số câu báo, bộ xử lý lỗi chọn theo
    ngôn ngữ của người gọi."""
    local = moment.astimezone(VIETNAM_TIME)
    return Message(local.strftime(TIME_FORMATS[Language.VI]), local.strftime(TIME_FORMATS[Language.EN]))


def decimal_message(value: float, digits: int = 1) -> Message:
    """Số thập phân viết theo ngôn ngữ: dấu phẩy ở tiếng Việt ("20,1"), dấu chấm ở tiếng Anh ("20.1")."""
    text = f"{value:.{digits}f}"
    return Message(text.replace(".", ","), text)


def render_message(code: str, language: Language, params: Mapping[str, object] | None = None) -> str:
    """Câu báo của một mã `MSG-*`. Mã chưa có trong kho thì trả chính mã, ghi cảnh báo — không làm sập bộ xử lý lỗi."""
    if code not in MESSAGES:
        logger.warning("Mã câu báo %s chưa có trong kho câu báo của rag-service", code)
        return code
    return render(MESSAGES, code, language, params)


def localized(names: dict[str, Message], key: str, language: Language) -> str:
    """Tên đã dịch của một mô-đun hay quyền; không có trong bảng thì trả nguyên khoá."""
    if key not in names:
        return key
    return _pick(names[key], language)[0]


class _KeepMissing(dict[str, object]):
    """Bảng tham số để `format_map` giữ nguyên `{ten}` khi thiếu, thay vì ném lỗi."""

    def __missing__(self, key: str) -> str:
        return "{" + key + "}"
