"""Phân trang và sắp xếp theo quy ước chung của API: `page` đếm từ 0, `size` 1–100, `sort` chỉ nhận trường cho phép.

Trường sắp xếp lạ bị từ chối 400 thay vì lặng lẽ bỏ qua — để không lộ tên cột và để giao diện biết mình gửi sai.
"""

from dataclasses import dataclass
from enum import StrEnum

from pydantic import Field

from sflow_rag.common.envelope import CamelModel
from sflow_rag.common.errors import FieldProblem, bad_request

DEFAULT_PAGE_SIZE = 20
"""Số dòng mỗi trang khi người gọi không ghi."""

MAX_PAGE_SIZE = 100
"""Số dòng mỗi trang tối đa người gọi được xin."""

MAX_PAGE_INDEX = 1_000_000
"""Số trang lớn nhất được xin (đếm từ 0) — số lớn hơn nữa làm phép tính số dòng bỏ qua tràn kiểu số nguyên của CSDL
và thành lỗi 500; không danh sách nào dài tới mức đó."""


class SortDirection(StrEnum):
    """Chiều sắp xếp."""

    ASC = "asc"
    DESC = "desc"


@dataclass(frozen=True)
class SortOrder:
    """Một cặp trường + chiều đã kiểm."""

    field: str
    direction: SortDirection

    def as_text(self) -> str:
        """Dạng `trường,chiều` như trên địa chỉ."""
        return f"{self.field},{self.direction.value}"


@dataclass(frozen=True)
class PageRequest:
    """Tham số phân trang đã kiểm của một yêu cầu."""

    page: int
    size: int
    sort: list[SortOrder]

    @property
    def offset(self) -> int:
        """Số dòng bỏ qua trong câu truy vấn."""
        return self.page * self.size


class PageMeta(CamelModel):
    """Phần `meta` của danh sách có phân trang."""

    page: int = Field(description="Trang hiện tại, đếm từ 0")
    size: int = Field(description="Số dòng mỗi trang")
    total_elements: int = Field(description="Tổng số dòng khớp bộ lọc")
    total_pages: int = Field(description="Tổng số trang")
    sort: str = Field(
        description="Cách sắp đang áp dụng, dạng `trường,chiều`; nhiều cặp nối bằng `;` — cùng kiểu chuỗi với "
        "service Java và giao diện"
    )


def parse_page_request(
    page: int, size: int, sort: list[str] | None, allowed_fields: set[str], default_sort: list[SortOrder]
) -> PageRequest:
    """Kiểm `page`, `size`, `sort` của một danh sách; sai ở đâu thì báo lỗi đúng ô đó."""
    problems: list[FieldProblem] = []
    if page < 0 or page > MAX_PAGE_INDEX:
        problems.append(FieldProblem("page", "page", {"max": MAX_PAGE_INDEX}))
    if size < 1 or size > MAX_PAGE_SIZE:
        problems.append(FieldProblem("size", "size", {"max": MAX_PAGE_SIZE}))
    orders: list[SortOrder] = []
    for raw in sort or []:
        order = _parse_sort(raw, allowed_fields)
        if order is None:
            allowed_text = ", ".join(sorted(allowed_fields))
            problems.append(FieldProblem("sort", "sort", {"truong": raw, "cho_phep": allowed_text}))
        else:
            orders.append(order)
    if problems:
        raise bad_request(problems)
    return PageRequest(page=page, size=size, sort=orders or default_sort)


def _parse_sort(raw: str, allowed_fields: set[str]) -> SortOrder | None:
    field_name, _, direction_text = raw.partition(",")
    direction_text = direction_text.strip().lower() or SortDirection.ASC.value
    if field_name.strip() not in allowed_fields or direction_text not in (SortDirection.ASC, SortDirection.DESC):
        return None
    return SortOrder(field=field_name.strip(), direction=SortDirection(direction_text))


def page_meta(request: PageRequest, total_elements: int) -> PageMeta:
    """Phần `meta` cho một trang kết quả."""
    total_pages = (total_elements + request.size - 1) // request.size
    return PageMeta(
        page=request.page,
        size=request.size,
        total_elements=total_elements,
        total_pages=total_pages,
        sort=";".join(order.as_text() for order in request.sort),
    )
