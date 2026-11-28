/**
 * Mã thông báo GIẢ đúng dạng JWT `header.payload.signature` để lớp giao diện xử lý y như mã thật.
 * Chữ ký là chuỗi cố định — chỉ hợp lệ với bộ điều hợp mock. Thân chỉ mang danh tính, KHÔNG mang quyền.
 */
import { env } from '@/config/env';
import { readTokenClaims, type TokenClaims } from '@/lib/store/token';

function base64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Cấp mã đăng nhập giả cho người dùng `subject`; `tenantCode` = `null` ở khu nền tảng. */
export function issueMockToken(subject: number, tenantCode: string | null): { token: string; expiresAt: string } {
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = nowSec + env.mockTokenTtlMin * 60;
  const payload: Record<string, unknown> = { sub: String(subject), iat: nowSec, exp };
  if (tenantCode) payload.tenant = tenantCode;
  const token = [base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' })), base64Url(JSON.stringify(payload)), 'mock-signature'].join('.');
  return { token, expiresAt: new Date(exp * 1000).toISOString() };
}

/** "Máy chủ mock" đọc lại mã thông báo như đọc tiêu đề Authorization của yêu cầu */
export function currentMockClaims(): TokenClaims | null {
  return readTokenClaims();
}
