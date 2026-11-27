/** Bộ điều hợp HTTP của nhập nhân viên hàng loạt. */
import { http } from '@/lib/api/http';
import { apiPaths } from '@/lib/api/paths';

import type { ImportPreview, ImportResult } from '../types/user';

import type { UserImportApi } from './userImportApi';

/** Bộ điều hợp HTTP của cổng nhập nhân viên — gọi máy chủ thật. */
export const userImportHttpApi: UserImportApi = {
  downloadTemplate: () => http.download('EP-05-35', apiPaths.tenant('/users/import/template'), 'mau-nhap-nhan-vien.xlsx'),
  previewImport: (file) => {
    const body = new FormData();
    body.append('file', file);
    return http.post<ImportPreview>('EP-05-36', apiPaths.tenant('/users/import/preview'), body);
  },
  confirmImport: (file, sendMail) => {
    const body = new FormData();
    body.append('file', file);
    // Tuỳ chọn gửi thư theo hộp kiểm của trang nhập — tham số bổ sung giao diện gửi thêm
    body.append('sendMail', String(sendMail));
    return http.post<ImportResult>('EP-05-37', apiPaths.tenant('/users/import'), body);
  },
};
