/**
 * MỘT CHỖ HIỂN THỊ thông báo, theo 5 kiểu của 02 §15.0:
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

export interface NotifyInput {
  code: MsgCode;
  params?: MessageParams;
  serverMessage?: string | null;
  serverAction?: string | null;
  reference?: string | null;
}

interface Instances {
  message: MessageInstance;
  notification: NotificationInstance;
  modal: Omit<ModalStaticFunctions, 'warn'>;
}

let instances: Instances | null = null;

const SUCCESS_SECONDS = 4;

function show(input: NotifyInput): void {
  if (!instances) return;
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

export const notifier = {
  show,
  /** Hiện lỗi đã chuẩn hoá: câu của máy chủ nếu có, không thì mẫu câu của mã (NFR-27) */
  showError(error: AppError, operation: Operation): void {
    show({
      code: displayCodeOf(error, operation),
      params: error.params,
      serverMessage: error.serverMessage,
      serverAction: error.serverAction,
      reference: error.reference,
    });
  },
};

export type Notifier = typeof notifier;

/** Đặt một lần bên trong <AntApp> ở App.tsx */
export function NotifierBridge() {
  const { message, notification, modal } = App.useApp();
  useEffect(() => {
    instances = { message, notification, modal };
    return () => {
      instances = null;
    };
  }, [message, notification, modal]);
  return null;
}
