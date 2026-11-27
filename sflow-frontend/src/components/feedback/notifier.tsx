/**
 * Chỗ DUY NHẤT hiển thị câu báo, theo 5 kiểu hiển thị của kho câu báo:
 *   success — dải xanh tự ẩn sau 4 giây · warning, error — người dùng tự đóng · block — hộp thoại phải bấm nút ·
 *   inline — thuộc về ô nhập; nếu lọt tới đây thì hiện như lỗi.
 * Không thành phần nào gọi thẳng `message.*`, `notification.*`, `Modal.*` của antd — dùng `useNotify()` hoặc `notifier`.
 * `NotifierBridge` (trong <AntApp>) cấp các thực thể có theme của antd cho mã nằm ngoài cây React (errorHandler).
 */
import { App } from 'antd';
import type { MessageInstance } from 'antd/es/message/interface';
import type { ModalStaticFunctions } from 'antd/es/modal/confirm';
import type { NotificationInstance } from 'antd/es/notification/interface';
import { useEffect } from 'react';

import { messageKindOf, type MsgCode } from '@/config/messages';
import { displayCodeOf, type Operation } from '@/lib/api/errorMapping';
import { i18n } from '@/lib/i18n/i18n';
import type { AppError } from '@/lib/api/envelope';
import type { MessageParams } from '@/types/common';

import { MessageText } from './MessageText';

/** Dữ liệu để hiện một câu báo. */
interface NotifyInput {
  /** Mã thông báo. */
  code: MsgCode;
  /** Tham số điền vào mẫu câu. */
  params?: MessageParams;
  /** Câu máy chủ đã dựng sẵn — ưu tiên hiện khi có. */
  serverMessage?: string | null;
  /** Gợi ý việc cần làm máy chủ gửi kèm. */
  serverAction?: string | null;
  /** Mã tham chiếu của lỗi máy chủ. */
  reference?: string | null;
}

/** Ba bộ hiển thị của antd lấy từ ngữ cảnh `App` — có thì câu báo mới theo màu, ngôn ngữ đang áp. */
interface Instances {
  /** Dòng báo ngắn ở giữa trên (câu thành công). */
  message: MessageInstance;
  /** Thẻ báo ở góc phải trên (lỗi, cảnh báo). */
  notification: NotificationInstance;
  /** Hộp báo chặn, phải bấm *Đã hiểu* mới đóng. */
  modal: Omit<ModalStaticFunctions, 'warn'>;
}

let instances: Instances | null = null;
/** Câu báo phát ra trước khi bộ hiển thị gắn xong (lúc khởi động ứng dụng) — hiện ngay khi gắn. */
let pendingInputs: NotifyInput[] = [];

const SUCCESS_SECONDS = 4;

function show(input: NotifyInput): void {
  if (!instances) {
    // Chưa gắn giao diện: giữ lại, mỗi mã một câu (câu sau thay câu trước)
    pendingInputs = [...pendingInputs.filter((pending) => pending.code !== input.code), input];
    return;
  }
  const content = <MessageText {...input} />;
  const key = input.code;
  switch (messageKindOf(input.code)) {
    case 'success':
      instances.message.success({ content, key, duration: SUCCESS_SECONDS });
      return;
    case 'warning':
      instances.notification.warning({ message: content, key, duration: 0 });
      return;
    case 'block':
      instances.modal.warning({ content, okText: i18n.t('common:action.understood') });
      return;
    case 'error':
    case 'inline':
      instances.notification.error({ message: content, key, duration: 0 });
  }
}

/** Bộ hiển thị câu báo dùng chung, gọi được cả ngoài React. */
export const notifier = {
  show,
  /** Hiện lỗi đã chuẩn hoá: câu của máy chủ nếu có, không thì mẫu câu của mã. */
  showError(error: AppError, operation: Operation): void {
    show({
      code: displayCodeOf(error, operation),
      params: error.params,
      serverMessage: error.serverMessage,
      serverAction: error.serverAction,
      reference: error.reference,
    });
  },
  /** Hiện câu báo "Đã xoá …" sau khi xoá xong một đối tượng. */
  showDeleted(objectName: string): void {
    show({ code: 'MSG-03', params: { tenDoiTuong: objectName } });
  },
  /** Hiện câu thành công tự dựng (không có mã thông báo riêng) — cùng kiểu dải xanh tự ẩn như câu thành công có mã. */
  showSuccessText(text: string): void {
    instances?.message.success({ content: text, duration: SUCCESS_SECONDS });
  },
};

/** Kiểu của bộ hiển thị câu báo. */
export type Notifier = typeof notifier;

/** Đặt một lần bên trong <AntApp> ở App.tsx */
export function NotifierBridge() {
  const { message, notification, modal } = App.useApp();
  useEffect(() => {
    instances = { message, notification, modal };
    const waiting = pendingInputs;
    pendingInputs = [];
    waiting.forEach(show);
    return () => {
      instances = null;
    };
  }, [message, notification, modal]);
  return null;
}
