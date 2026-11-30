/**
 * Chuyển đổi giữa giá trị biểu mẫu dựng động và giá trị đơn gửi máy chủ, cùng việc tải các tệp đang chờ lên đơn và kiểm
 * bản cất nội dung lúc phiên đăng nhập hết hạn — trang soạn đơn và trang hiệu chỉnh dùng chung. Trường tệp không đi trong
 * giá trị đơn: ô tệp giữ danh sách tệp, tệp mới tải lên riêng sau khi đơn đã có khoá.
 */
import type { FormInstance } from 'antd';

import type { FieldValue, FormFieldDefinition } from '@/types/form';

import { ticketApi } from '../api/ticketApi';
import type { TicketFileItem } from '../components/TicketFileField';
import type { TicketDetail, TicketValue, TicketValues } from '../types/ticket';

/** Tách giá trị biểu mẫu thành giá trị gửi máy chủ — bỏ trường tệp (tệp tải riêng), ô chưa nhập thành `null`. */
export function toTicketValues(fields: FormFieldDefinition[], raw: Record<string, FieldValue | TicketFileItem[] | undefined>): TicketValues {
  const values: TicketValues = {};
  for (const field of fields) {
    if (field.fieldType === 'FILE') continue;
    const value = raw[field.fieldKey];
    values[field.fieldKey] = value === undefined ? null : (value as TicketValue);
  }
  return values;
}

/** Nội dung biểu mẫu đơn cất lại lúc phiên đăng nhập hết hạn: giá trị các ô (trừ tệp). */
export interface TicketDraft {
  /** Giá trị các ô, dạng gửi máy chủ. */
  values: TicketValues;
}

/** Bản cất có đúng hình dạng nội dung biểu mẫu đơn không — bản cất đọc từ bộ nhớ trình duyệt nên phải kiểm trước khi dùng. */
export function isTicketDraft(value: unknown): value is TicketDraft {
  if (typeof value !== 'object' || value === null) return false;
  const values = (value as Partial<TicketDraft>).values;
  return typeof values === 'object' && values !== null;
}

/** Giá trị ban đầu của biểu mẫu từ đơn đã lưu: giá trị trường cộng các tệp đã đính kèm theo trường. */
export function savedFormValues(fields: FormFieldDefinition[], ticket: TicketDetail): Record<string, FieldValue> {
  const result: Record<string, FieldValue> = { ...ticket.values };
  for (const field of fields) {
    if (field.fieldType !== 'FILE') continue;
    const items: TicketFileItem[] = ticket.attachments
      .filter((attachment) => attachment.fieldKey === field.fieldKey)
      .map((attachment) => ({ name: attachment.fileName, size: attachment.fileSize, attachmentId: attachment.id, file: null }));
    result[field.fieldKey] = items;
  }
  return result;
}

/**
 * Tải các tệp đang chờ trong các ô tệp lên đơn, rồi thay tệp chờ bằng tệp đã lưu trong ô. Dừng ở tệp lỗi đầu tiên.
 * @returns `null` khi tải xong hết; lỗi của tệp hỏng (để trang gắn dưới đúng ô hoặc hiện ở đầu biểu mẫu).
 */
export async function uploadPendingFiles(form: FormInstance, fields: FormFieldDefinition[], ticketId: number): Promise<unknown> {
  for (const field of fields) {
    if (field.fieldType !== 'FILE') continue;
    const items = (form.getFieldValue(field.fieldKey) as TicketFileItem[] | undefined) ?? [];
    const next: TicketFileItem[] = [];
    for (const item of items) {
      if (item.file === null) {
        next.push(item);
        continue;
      }
      try {
        const attachment = await ticketApi.uploadAttachment(ticketId, field.fieldKey, item.file);
        next.push({ name: attachment.fileName, size: attachment.fileSize, attachmentId: attachment.id, file: null });
      } catch (error) {
        form.setFieldValue(field.fieldKey, [...next, ...items.slice(next.length)]);
        return error;
      }
    }
    form.setFieldValue(field.fieldKey, next);
  }
  return null;
}

/** `true` khi hai giá trị một trường khác nhau. */
export function isValueChanged(current: TicketValue | undefined, previous: TicketValue | undefined): boolean {
  return JSON.stringify(current ?? null) !== JSON.stringify(previous ?? null);
}
