/**
 * Hộp xác nhận cho thao tác KHÔNG HOÀN TÁC ĐƯỢC, nêu rõ hậu quả bằng mã MSG (NFR-28).
 * Hộp xác nhận thuần tuý không cấp mã popup — dùng MSG-* (02 §13.3).
 */
import { App } from 'antd';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import type { MsgCode } from '@/config/messages';
import type { MessageParams } from '@/types/common';

import { MessageText } from './MessageText';

interface ConfirmOptions {
  code: MsgCode;
  params?: MessageParams;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
}

export function useConfirmDialog() {
  const { modal } = App.useApp();
  const { t } = useTranslation('common');
  return useCallback(
    ({ code, params, danger = true, onConfirm }: ConfirmOptions) =>
      modal.confirm({
        content: <MessageText code={code} params={params} />,
        okText: t('action.confirm'),
        cancelText: t('action.cancel'),
        okButtonProps: { danger },
        onOk: onConfirm,
      }),
    [modal, t],
  );
}
