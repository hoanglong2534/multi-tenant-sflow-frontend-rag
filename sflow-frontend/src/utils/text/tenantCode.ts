/** Quy tắc định dạng mã doanh nghiệp, dùng chung cho các ô nhập mã ở trang giới thiệu, trang tạo doanh nghiệp, kiểm chứng cô lập. */

/** Mã doanh nghiệp: 3–30 ký tự, chữ thường, số, gạch nối, không bắt đầu bằng gạch nối. */
export const TENANT_CODE_PATTERN = /^[a-z0-9][a-z0-9-]{2,29}$/;
