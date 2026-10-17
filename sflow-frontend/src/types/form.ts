/**
 * Kiểu dữ liệu một trường của mẫu đơn và ràng buộc của nó — dùng chung cho trình dựng mẫu đơn, bộ dựng biểu mẫu động
 * (xem trước mẫu đơn, sau này trang tạo đơn) và bộ kiểm giá trị trường.
 */
import type { FieldType } from './enums';

/**
 * Ràng buộc của một trường. Chỉ ô có nghĩa với kiểu trường mới khác `null`: chữ có độ dài và biểu thức; số, ngày có nhỏ
 * nhất, lớn nhất; tệp có đuôi và dung lượng. Mốc ngày ghi dạng số `yyyyMMdd`, ví dụ 20261001.
 */
export interface FieldValidation {
  /** Bắt buộc nhập (hộp kiểm nhiều ô: phải chọn ít nhất một). */
  isRequired: boolean;
  /** Độ dài tối thiểu của chữ. */
  minLength: number | null;
  /** Độ dài tối đa của chữ. */
  maxLength: number | null;
  /** Giá trị nhỏ nhất (số) hoặc mốc ngày sớm nhất `yyyyMMdd`. */
  minValue: number | null;
  /** Giá trị lớn nhất (số) hoặc mốc ngày muộn nhất `yyyyMMdd`. */
  maxValue: number | null;
  /** Biểu thức định dạng mà chữ phải khớp. */
  customPattern: string | null;
  /**
   * Đuôi tệp cho phép, chữ thường không dấu chấm, ví dụ `['pdf', 'png']`.
   * Tài liệu API ghi kiểu chuỗi (cột lưu chuỗi) — giao diện gửi mảng cho dễ dùng, chờ duyệt (EP-06-12).
   */
  allowedExtensions: string[] | null;
  /** Dung lượng tối đa mỗi tệp, MB, 1 → 50. */
  maxSizeMb: number | null;
  /** Câu báo lỗi do quản trị tự soạn, hiện cho người nhập sai; `null` = dùng câu mặc định. */
  errorMessage: string | null;
}

/** Một trường của mẫu đơn kèm ràng buộc — đủ để dựng ô nhập và kiểm giá trị. */
export interface FormFieldDefinition {
  /** Khoá trường; `null` với trường mới chưa lưu. */
  id: number | null;
  /** Mã trường: chữ thường, số, `_`, bắt đầu bằng chữ; duy nhất trong mẫu đơn. */
  fieldKey: string;
  /** Nhãn hiển thị. */
  fieldLabel: string;
  /** Kiểu trường. */
  fieldType: FieldType;
  /** Gợi ý trong ô nhập. */
  placeholder: string | null;
  /** Chú thích dưới ô. */
  helpText: string | null;
  /** Giá trị điền sẵn, dạng chuỗi (ngày `yyyy-MM-dd`, hộp kiểm một ô `true`/`false`, nhiều ô cách nhau dấu phẩy). */
  defaultValue: string | null;
  /**
   * Các lựa chọn của trường chọn (ít nhất 2) và hộp kiểm nhiều ô (ít nhất 2). Hộp kiểm không khai lựa chọn là một ô
   * có/không. Tài liệu API ghi kiểu chuỗi — giao diện gửi mảng, chờ duyệt (EP-06-12).
   */
  options: string[] | null;
  /** Ràng buộc. */
  validation: FieldValidation;
}

/** Thông tin một tệp người dùng chọn — đủ để kiểm đuôi và dung lượng, không giữ nội dung. */
export interface PickedFile {
  /** Tên tệp gốc. */
  name: string;
  /** Kích thước, byte. */
  size: number;
}

/**
 * Giá trị một trường khi nhập: chữ (chữ, chữ dài, chọn, ngày `yyyy-MM-dd`) · số · có/không (hộp kiểm một ô) · danh sách
 * lựa chọn (hộp kiểm nhiều ô) · danh sách tệp · `null` khi bỏ trống.
 */
export type FieldValue = string | number | boolean | string[] | PickedFile[] | null;
