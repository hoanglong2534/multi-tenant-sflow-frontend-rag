/** Kiểu kỹ thuật dùng chung, không mang nghĩa nghiệp vụ. */

/** Nguồn dữ liệu: dữ liệu giả hay API thật — chọn ở đúng một chỗ (lib/api/selectAdapter.ts) */
export type ApiMode = 'mock' | 'http';

/** Tham số điền vào chuỗi thông báo MSG-* (02 §15.0 — `{...}` là chỗ điền giá trị thật lúc chạy) */
export type MessageParams = Record<string, string | number>;
