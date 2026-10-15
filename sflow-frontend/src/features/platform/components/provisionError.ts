/** Tách lý do khởi tạo lỗi dạng `"BƯỚC: lý do"` (máy chủ lưu như vậy) để điền vào câu báo "khởi tạo thất bại ở bước …". */

/** Bước lỗi và lý do đã tách. */
export interface ProvisionFailure {
  /** Tên bước, ví dụ `SEED_CATALOG`; chuỗi rỗng khi không đọc được. */
  step: string;
  /** Lý do cụ thể. */
  reason: string;
}

/** Tách `provisionError` thành tên bước và lý do. */
export function splitProvisionError(error: string | null): ProvisionFailure {
  const [step = '', ...rest] = (error ?? '').split(':');
  return { step: step.trim(), reason: rest.join(':').trim() };
}
