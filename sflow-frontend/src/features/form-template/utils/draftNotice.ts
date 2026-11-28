/**
 * Câu báo sau khi lưu một mẫu đơn đang dùng: máy chủ không sửa thẳng bản đang dùng mà sinh bản nháp mới, nên câu "Đã lưu"
 * chung chung dễ làm người dùng tưởng nhân viên đã thấy thay đổi. Dùng chung cho trang thông tin chung và trình dựng.
 */
import type { TFunction } from 'i18next';

import { notifier } from '@/components/feedback/notifier';

import type { FormSaveResult } from '../types/form';

/**
 * Báo "Đã tạo bản nháp vN — nhân viên vẫn dùng vM tới khi bạn xuất bản" khi lần lưu vừa rồi sinh bản nháp mới; lưu thẳng
 * vào bản nháp thì không báo thêm (câu "Đã lưu" của lần lưu là đủ).
 */
export function announceDraftCreated(saved: FormSaveResult, t: TFunction): void {
  if (saved.redirectedFromId === undefined) return;
  // Cùng mã câu báo với câu "Đã lưu" nên câu này thay chỗ câu đó, không hiện chồng hai dòng
  notifier.show({
    code: 'MSG-01',
    serverMessage: t('d_form:editor.draftCreated', { version: saved.version, published: saved.publishedVersion ?? saved.version - 1 }),
  });
}
