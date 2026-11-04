/** Tách lý do khởi tạo lỗi dạng `"BƯỚC: lý do"` (máy chủ lưu như vậy) để điền vào câu báo "khởi tạo thất bại ở bước …". */

/** Bước lỗi và lý do đã tách. */
interface ProvisionFailure {
  /** Tên bước, ví dụ `SEED_CATALOG`; chuỗi rỗng khi không đọc được. */
  step: string;
  /** Lý do cụ thể. */
  reason: string;
}

/**
 * Tách `provisionError` thành tên bước và lý do. Bỏ dấu chấm cuối của lý do — câu báo đã có dấu chấm sau chỗ điền, giữ lại
 * thì thành "…đầu tiên..".
 */
export function splitProvisionError(error: string | null): ProvisionFailure {
  const [step = '', ...rest] = (error ?? '').split(':');
  const reason = rest.join(':').trim().replace(/[.。]+$/, '');
  return { step: step.trim(), reason };
}
