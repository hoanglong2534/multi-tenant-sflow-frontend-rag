"""Kiểm mã hoá AES-256-GCM theo đúng bộ số kiểm của hợp đồng tích hợp — bảo đảm khớp định dạng với service Java."""

import base64

import pytest

from sflow_rag.security.crypto import DecryptionError, decrypt_text, encrypt_text

CONTRACT_KEY = base64.b64decode("ICEiIyQlJicoKSorLC0uLzAxMjM0NTY3ODk6Ozw9Pj8=")
CONTRACT_NONCE = bytes.fromhex("000102030405060708090a0b")
CONTRACT_PLAIN = "Tenant@Pass-2026"
CONTRACT_STORED = "AAECAwQFBgcICQoLCDczxiRBq7zdirrrFENsCl5ba0C7uHGdrXyt4aTDgis="


def test_ma_hoa_voi_nonce_co_dinh_ra_dung_chuoi_trong_hop_dong() -> None:
    """Cùng khoá, nonce, bản rõ thì chuỗi lưu phải giống từng ký tự với bộ số kiểm."""
    assert encrypt_text(CONTRACT_PLAIN, CONTRACT_KEY, nonce=CONTRACT_NONCE) == CONTRACT_STORED


def test_giai_ma_chuoi_trong_hop_dong_ra_ban_ro() -> None:
    """Chuỗi do service Java sinh theo hợp đồng giải được ra đúng mật khẩu."""
    assert decrypt_text(CONTRACT_STORED, CONTRACT_KEY) == CONTRACT_PLAIN


def test_ma_hoa_hai_lan_ra_hai_chuoi_khac_nhau_nhung_cung_giai_duoc() -> None:
    """Nonce sinh ngẫu nhiên mỗi lần nên chuỗi lưu khác nhau; chuỗi nào cũng giải về bản rõ, kể cả chữ có dấu."""
    first = encrypt_text("Khoá bí mật — tiếng Việt", CONTRACT_KEY)
    second = encrypt_text("Khoá bí mật — tiếng Việt", CONTRACT_KEY)
    assert first != second
    assert decrypt_text(first, CONTRACT_KEY) == decrypt_text(second, CONTRACT_KEY) == "Khoá bí mật — tiếng Việt"


def test_sai_khoa_thi_khong_giai_duoc() -> None:
    """Khoá khác thì báo lỗi giải mã, không trả rác."""
    with pytest.raises(DecryptionError, match="sai khoá"):
        decrypt_text(CONTRACT_STORED, bytes(32))


def test_chuoi_bi_sua_mot_ky_tu_thi_khong_giai_duoc() -> None:
    """Thẻ xác thực bắt được chuỗi bị sửa."""
    raw = bytearray(base64.b64decode(CONTRACT_STORED))
    raw[20] ^= 0x01
    with pytest.raises(DecryptionError):
        decrypt_text(base64.b64encode(bytes(raw)).decode(), CONTRACT_KEY)


@pytest.mark.parametrize("broken", ["khong-phai-base64!!", base64.b64encode(bytes(10)).decode()])
def test_chuoi_hong_hoac_qua_ngan_thi_bao_loi_ro(broken: str) -> None:
    """Chuỗi không phải base64 hoặc ngắn hơn nonce cộng thẻ thì báo lỗi, không ném lỗi lạ của thư viện."""
    with pytest.raises(DecryptionError):
        decrypt_text(broken, CONTRACT_KEY)
