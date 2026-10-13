/**
 * Kiểu liệt kê dùng ở từ hai feature trở lên (11 §7.1 `types/`).
 * Giá trị là CHUỖI đúng như 02 §9.1 và 07 §1.6 — không dùng số thứ tự.
 */

/** Ngôn ngữ giao diện — RB-12: chỉ Việt và Anh */
export const LANGUAGES = ['vi', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}

/** Phạm vi phiên — có claim `tenant` là phạm vi tenant, không có là phạm vi nền tảng (07 §1.2) */
export type Scope = 'PLATFORM' | 'TENANT';

/** 02 §9.1 TenantStatus — 7 giá trị */
export type TenantStatus =
  | 'PENDING'
  | 'PROVISIONING'
  | 'PROVISION_FAILED'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'EXPIRED'
  | 'TERMINATED';

/** 02 §9.1 UserStatus */
export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'LOCKED';
