/**
 * Mã MSG-* → câu đã dịch, đủ NGUYÊN NHÂN + VIỆC CẦN LÀM (NFR-27, 11 §7.1).
 * Máy chủ đã điền tham số theo Accept-Language thì hiện nguyên câu của máy chủ (07 §1.3); không thì tự điền mẫu câu.
 * Chữ đậm trong mẫu câu dùng <Trans components> — KHÔNG chèn HTML thô (NFR-19).
 */
import { Typography } from 'antd';
import { Trans, useTranslation } from 'react-i18next';

import type { MsgCode } from '@/config/messages';
import type { MessageParams } from '@/types/common';

export interface MessageTextProps {
  code: MsgCode;
  params?: MessageParams;
  serverMessage?: string | null;
  serverAction?: string | null;
  /** Mã tham chiếu 8 ký tự — chỉ để báo hỗ trợ (MSG-50, MSG-59, 02 SCR-09) */
  reference?: string | null;
}

const RICH = { b: <strong />, i: <em /> };

export function MessageText({ code, params, serverMessage, serverAction, reference }: MessageTextProps) {
  const { t } = useTranslation('common');
  return (
    <span data-msg-code={code}>
      {serverMessage ? (
        <>
          {serverMessage}
          {serverAction ? ` ${serverAction}` : null}
        </>
      ) : (
        <Trans ns="common" i18nKey={`msg.${code}`} values={params} components={RICH} />
      )}
      {reference ? (
        <Typography.Text type="secondary" style={{ display: 'block' }}>
          {t('feedback.reference', { reference })}
        </Typography.Text>
      ) : null}
    </span>
  );
}
