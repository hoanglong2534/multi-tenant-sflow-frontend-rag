/**
 * Mô-đun bật/tắt theo gói dịch vụ: đơn từ, báo cáo, trợ lý AI. Tên khớp khoá tính năng của gói dịch vụ trong CSDL
 * và khối `modules` máy chủ trả sau đăng nhập. Máy chủ chặn bằng 403; ẩn menu chỉ là lớp trải nghiệm.
 */
/** Các mô-đun bật/tắt được theo gói. */
export const MODULE_CODES = ['tickets', 'report', 'ai'] as const;

/** Mã một mô-đun. */
export type ModuleCode = (typeof MODULE_CODES)[number];

/** Trạng thái bật/tắt của từng mô-đun. */
export type ModuleFlags = Record<ModuleCode, boolean>;
