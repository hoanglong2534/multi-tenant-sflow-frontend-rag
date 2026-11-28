"""Mã hoá, giải mã AES-256-GCM cùng định dạng với service Java.

Chuỗi lưu = base64( nonce 12 byte ‖ bản mã ‖ thẻ xác thực 16 byte ). Dùng cho mật khẩu CSDL của doanh nghiệp
(nhận từ platform-service) và khoá mô hình ngôn ngữ riêng của doanh nghiệp.
"""

import base64
import binascii
import os

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

NONCE_BYTES = 12
"""Độ dài nonce của AES-GCM."""

TAG_BYTES = 16
"""Độ dài thẻ xác thực của AES-GCM."""


class DecryptionError(ValueError):
    """Chuỗi mã hoá hỏng, sai khoá hoặc đã bị sửa — không giải được."""


def encrypt_text(plain_text: str, key: bytes, nonce: bytes | None = None) -> str:
    """Mã hoá một chuỗi UTF-8 thành chuỗi lưu.

    Chỉ truyền `nonce` khi kiểm thử với bộ số cố định; mã thật để trống cho hàm tự sinh ngẫu nhiên.
    """
    used_nonce = nonce if nonce is not None else os.urandom(NONCE_BYTES)
    if len(used_nonce) != NONCE_BYTES:
        raise ValueError(f"nonce phải dài {NONCE_BYTES} byte, đang có {len(used_nonce)}")
    cipher_and_tag = AESGCM(key).encrypt(used_nonce, plain_text.encode("utf-8"), None)
    return base64.b64encode(used_nonce + cipher_and_tag).decode("ascii")


def decrypt_text(stored: str, key: bytes) -> str:
    """Giải chuỗi lưu ra chuỗi gốc. Báo `DecryptionError` khi chuỗi hỏng hoặc sai khoá, không lộ chi tiết."""
    try:
        raw = base64.b64decode(stored, validate=True)
    except binascii.Error as error:
        raise DecryptionError("chuỗi mã hoá không phải base64") from error
    if len(raw) < NONCE_BYTES + TAG_BYTES:
        raise DecryptionError("chuỗi mã hoá quá ngắn")
    nonce, cipher_and_tag = raw[:NONCE_BYTES], raw[NONCE_BYTES:]
    try:
        plain_bytes = AESGCM(key).decrypt(nonce, cipher_and_tag, None)
    except InvalidTag as error:
        raise DecryptionError("sai khoá hoặc chuỗi mã hoá đã bị sửa") from error
    return plain_bytes.decode("utf-8")
