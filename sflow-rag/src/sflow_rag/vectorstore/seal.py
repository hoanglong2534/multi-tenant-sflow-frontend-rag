"""Dấu niêm phong của đoạn đã qua kiểm quyền. Chỉ hàm truy vấn của kho véc-tơ được cầm dấu này — luật tầng trong
`pyproject.toml` cấm mọi gói khác nhập mô-đun này, nên ngoài kho véc-tơ không ai dựng được đoạn "đã kiểm quyền"."""


class _Seal:
    """Kiểu riêng của dấu niêm phong — không tạo thêm được bản thứ hai ngoài `SEAL`."""

    __slots__ = ()

    def __repr__(self) -> str:
        return "<dấu niêm phong của kho véc-tơ>"


SEAL = _Seal()
"""Dấu duy nhất; đoạn mang dấu khác bị từ chối ngay lúc tạo."""
