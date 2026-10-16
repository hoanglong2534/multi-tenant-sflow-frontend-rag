/** Cổng nhập nhân viên hàng loạt: tải tệp mẫu, đọc và kiểm tệp (chưa ghi gì), xác nhận nhập trong một giao dịch. */
import type { DownloadedFile } from '@/lib/api/download';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { ImportPreview, ImportResult } from '../types/user';

import { userImportHttpApi } from './userImportHttpApi';

/** Các thao tác nhập nhân viên hàng loạt. */
export interface UserImportApi {
  /** Tệp mẫu theo danh mục đơn vị, chức danh, vai trò hiện tại của doanh nghiệp. */
  downloadTemplate(): Promise<DownloadedFile>;
  /** Đọc và kiểm tệp — chưa ghi gì vào cơ sở dữ liệu. Sai cấu trúc cột hoặc quá giới hạn → lỗi. */
  previewImport(file: File): Promise<ImportPreview>;
  /**
   * Nhập mọi dòng hợp lệ của tệp trong một giao dịch, gửi lại chính tệp đó. Vượt hạn mức → lỗi, không tạo ai.
   * @param sendMail gửi thư thông báo tài khoản cho từng người được tạo.
   */
  confirmImport(file: File, sendMail: boolean): Promise<ImportResult>;
}

/** Cổng nhập nhân viên — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const userImportApi = selectAdapter<UserImportApi>(userImportHttpApi, () =>
  import('@/testing/mocks/userImportMockApi').then((m) => m.userImportMockApi),
);
