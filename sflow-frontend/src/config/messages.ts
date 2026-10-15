/**
 * Kho mã thông báo — 121 mã `MSG-*` của tài liệu đặc tả, kèm KIỂU HIỂN THỊ của từng mã:
 *   success  — dải xanh, tự ẩn sau 4 giây
 *   warning  — dải vàng, người dùng tự đóng
 *   error    — dải đỏ, người dùng tự đóng
 *   block    — hộp thoại, phải bấm nút mới đóng
 *   inline   — hiện ngay dưới ô nhập gây lỗi
 *
 * Dãy số có ngắt quãng là CỐ Ý: mỗi nhóm chừa khoảng trống, vài mã đã loại. Mã không tái sử dụng.
 * Nội dung hai ngôn ngữ ở src/locales/{vi,en}/common.json, khoá `msg.<mã>`.
 * Danh sách phải khớp kho câu báo của tài liệu đặc tả — sửa tài liệu trước rồi mới sửa ở đây.
 */
/** Cách hiện một câu báo: dải xanh, dải vàng, dải đỏ, hộp thoại, hoặc ngay dưới ô nhập. */
export type MessageKind = 'success' | 'warning' | 'error' | 'block' | 'inline';

/** Kiểu hiển thị của từng mã thông báo. */
export const MESSAGE_KINDS = {
  'MSG-01': 'success',
  'MSG-02': 'success',
  'MSG-03': 'success',
  'MSG-04': 'success',
  'MSG-05': 'success',
  'MSG-06': 'success',
  'MSG-07': 'success',
  'MSG-10': 'error',
  'MSG-11': 'block',
  'MSG-12': 'block',
  'MSG-13': 'block',
  'MSG-14': 'block',
  'MSG-15': 'block',
  'MSG-16': 'warning',
  'MSG-17': 'block',
  'MSG-18': 'block',
  'MSG-20': 'success',
  'MSG-21': 'error',
  'MSG-22': 'error',
  'MSG-23': 'error',
  'MSG-24': 'success',
  'MSG-25': 'inline',
  'MSG-26': 'inline',
  'MSG-27': 'inline',
  'MSG-30': 'block',
  'MSG-31': 'block',
  'MSG-32': 'block',
  'MSG-33': 'warning',
  'MSG-34': 'warning',
  'MSG-40': 'block',
  'MSG-41': 'block',
  'MSG-42': 'block',
  'MSG-43': 'block',
  'MSG-44': 'block',
  'MSG-45': 'block',
  'MSG-50': 'error',
  'MSG-51': 'error',
  'MSG-52': 'warning',
  'MSG-53': 'error',
  'MSG-54': 'inline',
  'MSG-55': 'block',
  'MSG-56': 'warning',
  'MSG-57': 'error',
  'MSG-58': 'error',
  'MSG-59': 'error',
  'MSG-60': 'block',
  'MSG-61': 'inline',
  'MSG-62': 'block',
  'MSG-63': 'inline',
  'MSG-64': 'error',
  'MSG-65': 'block',
  'MSG-66': 'inline',
  'MSG-67': 'block',
  'MSG-68': 'block',
  'MSG-69': 'warning',
  'MSG-70': 'block',
  'MSG-71': 'block',
  'MSG-72': 'block',
  'MSG-73': 'block',
  'MSG-74': 'block',
  'MSG-75': 'block',
  'MSG-76': 'block',
  'MSG-77': 'block',
  'MSG-78': 'block',
  'MSG-79': 'block',
  'MSG-80': 'block',
  'MSG-81': 'block',
  'MSG-82': 'block',
  'MSG-83': 'block',
  'MSG-84': 'inline',
  'MSG-85': 'block',
  'MSG-86': 'inline',
  'MSG-87': 'warning',
  'MSG-88': 'inline',
  'MSG-89': 'block',
  'MSG-90': 'block',
  'MSG-91': 'block',
  'MSG-93': 'block',
  'MSG-94': 'inline',
  'MSG-96': 'warning',
  'MSG-97': 'warning',
  'MSG-98': 'block',
  'MSG-99': 'block',
  'MSG-100': 'block',
  'MSG-101': 'block',
  'MSG-102': 'block',
  'MSG-103': 'block',
  'MSG-104': 'warning',
  'MSG-105': 'warning',
  'MSG-106': 'inline',
  'MSG-107': 'inline',
  'MSG-108': 'block',
  'MSG-109': 'block',
  'MSG-110': 'block',
  'MSG-111': 'block',
  'MSG-112': 'block',
  'MSG-113': 'block',
  'MSG-114': 'block',
  'MSG-115': 'block',
  'MSG-116': 'block',
  'MSG-117': 'block',
  'MSG-118': 'inline',
  'MSG-119': 'inline',
  'MSG-120': 'inline',
  'MSG-121': 'block',
  'MSG-122': 'block',
  'MSG-123': 'inline',
  'MSG-124': 'inline',
  'MSG-125': 'warning',
  'MSG-126': 'warning',
  'MSG-127': 'error',
  'MSG-128': 'error',
  'MSG-129': 'warning',
  'MSG-130': 'block',
  'MSG-131': 'block',
  'MSG-132': 'success',
  'MSG-133': 'success',
  'MSG-134': 'warning',
  'MSG-135': 'warning',
  'MSG-136': 'warning',
  'MSG-137': 'inline',
} as const satisfies Record<string, MessageKind>;

/** Một mã thông báo có trong kho. */
export type MsgCode = keyof typeof MESSAGE_KINDS;

/** Kiểm một giá trị có phải mã thông báo có trong kho không. */
export function isMsgCode(value: unknown): value is MsgCode {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(MESSAGE_KINDS, value);
}

/** Kiểu hiển thị của một mã thông báo. */
export function messageKindOf(code: MsgCode): MessageKind {
  return MESSAGE_KINDS[code];
}
