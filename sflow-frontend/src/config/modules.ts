/**
 * Mô-đun bật/tắt theo gói dịch vụ (FR-75) — khoá của `service_packages.features_json` (06 §9.3)
 * và của `modules` trong EP-04-15. Máy chủ chặn bằng 403 MSG-31 (07 §1.11); ẩn menu chỉ là lớp trải nghiệm.
 */
export const MODULE_CODES = ['tickets', 'report', 'ai'] as const;

export type ModuleCode = (typeof MODULE_CODES)[number];

export type ModuleFlags = Record<ModuleCode, boolean>;
