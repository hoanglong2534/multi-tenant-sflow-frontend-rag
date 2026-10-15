/**
 * Đổi mã thông báo thành câu đã dịch, đủ NGUYÊN NHÂN + VIỆC CẦN LÀM.
 * Máy chủ đã điền tham số theo ngôn ngữ người dùng thì hiện nguyên câu của máy chủ; không thì tự điền mẫu câu.
 * Chữ đậm trong mẫu câu dùng <Trans components> — KHÔNG chèn HTML thô.
 */
import { Typography } from 'antd';
import { Trans, useTranslation } from 'react-i18next';

import type { MsgCode } from '@/config/messages';
import type { MessageParams } from '@/types/common';

/** Dữ liệu để hiện một câu báo. */
export interface MessageTextProps {
  /** Mã thông báo. */
  code: MsgCode;
  /** Tham số điền vào mẫu câu. */
  params?: MessageParams;
  /** Câu máy chủ đã dựng sẵn — ưu tiên hiện khi có. */
  serverMessage?: string | null;
  /** Gợi ý việc cần làm máy chủ gửi kèm. */
  serverAction?: string | null;
  /** Mã tham chiếu 8 ký tự của lỗi máy chủ — người dùng đọc cho bộ phận hỗ trợ tra nhật ký. */
  reference?: string | null;
}

const RICH = { b: <strong />, i: <em /> };

/** Hiện câu báo của một mã thông báo, kèm mã tham chiếu nếu có. */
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
