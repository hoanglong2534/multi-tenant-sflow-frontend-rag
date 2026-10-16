/**
 * Gửi thư giả lập của mock và sinh mật khẩu tạm. Mock không gửi thư thật — chỉ lưu vào hộp thư đi để kiểm. Địa chỉ thư có
 * chữ `loimail` giả lập dịch vụ thư lỗi: hàm gửi trả `false`, thao tác gọi nó vẫn có hiệu lực.
 */
import type { MasterDb } from './model';

/** Chữ trong địa chỉ thư giả lập dịch vụ thư lỗi. */
export const MAIL_FAILURE_MARK = 'loimail';

/** Độ dài mật khẩu sinh ngẫu nhiên. */
const GENERATED_PASSWORD_LENGTH = 12;
const PASSWORD_LETTERS = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
const PASSWORD_DIGITS = '23456789';

/** Một thư cần gửi. */
export interface MailInput {
  /** Mã mẫu thư, ví dụ `MAIL-07` (thư thông tin tài khoản). */
  template: string;
  /** Địa chỉ người nhận. */
  to: string;
  /** Tiêu đề. */
  subject: string;
}

/**
 * Gửi một thư (lưu vào hộp thư đi của mock).
 * @returns `false` khi dịch vụ thư lỗi — địa chỉ có chữ `loimail`.
 */
export function sendMail(master: MasterDb, mail: MailInput): boolean {
  if (mail.to.includes(MAIL_FAILURE_MARK)) return false;
  master.mailOutbox.push({ ...mail, sentAt: new Date().toISOString() });
  return true;
}

/** Mật khẩu ngẫu nhiên 12 ký tự có cả chữ và số — bỏ các ký tự dễ nhầm như `l`, `1`, `O`, `0`. */
export function generatePassword(): string {
  const all = PASSWORD_LETTERS + PASSWORD_DIGITS;
  const random = new Uint32Array(GENERATED_PASSWORD_LENGTH);
  crypto.getRandomValues(random);
  const chars = [...random].map((value) => all[value % all.length] ?? 'a');
  // Bảo đảm có ít nhất một chữ và một số ở hai vị trí đầu
  chars[0] = PASSWORD_LETTERS[(random[0] ?? 0) % PASSWORD_LETTERS.length] ?? 'a';
  chars[1] = PASSWORD_DIGITS[(random[1] ?? 0) % PASSWORD_DIGITS.length] ?? '2';
  return chars.join('');
}

/** Mật khẩu đủ mạnh: từ 8 ký tự, có ít nhất một chữ cái và một chữ số. */
export function isStrongPassword(password: string): boolean {
  return password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
}
