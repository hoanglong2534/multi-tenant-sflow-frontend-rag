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

/** Mã của câu "Hệ thống gặp sự cố…" — câu này chèn mã tham chiếu ngay trong câu. */
const SYSTEM_ERROR_CODE: MsgCode = 'MSG-59';

/**
 * Chọn khoá dịch và tham số cho câu báo. Câu "Hệ thống gặp sự cố…" chèn mã tham chiếu vào giữa câu:
 * có mã thì điền vào, không có (lỗi mạng, lỗi do trình duyệt tự phát hiện) thì dùng bản câu không nhắc mã.
 */
function resolveTemplate(code: MsgCode, params: MessageParams | undefined, reference: string | null | undefined) {
  if (code !== SYSTEM_ERROR_CODE || params?.ma !== undefined) {
    return { i18nKey: `msg.${code}`, values: params, referenceInline: false };
  }
  if (reference) {
    return { i18nKey: `msg.${code}`, values: { ...params, ma: reference }, referenceInline: true };
  }
  return { i18nKey: 'feedback.systemErrorNoReference', values: params, referenceInline: false };
}

/** Hiện câu báo của một mã thông báo, kèm mã tham chiếu nếu có. */
export function MessageText({ code, params, serverMessage, serverAction, reference }: MessageTextProps) {
  const { t } = useTranslation('common');
  const template = resolveTemplate(code, params, reference);
  // Mã tham chiếu đã nằm trong câu thì không lặp lại ở dòng phụ
  const showReferenceLine = Boolean(reference) && !template.referenceInline;
  return (
    <span data-msg-code={code}>
      {serverMessage ? (
        <>
          {serverMessage}
          {serverAction ? ` ${serverAction}` : null}
        </>
      ) : (
        <Trans ns="common" i18nKey={template.i18nKey} values={template.values} components={RICH} />
      )}
      {showReferenceLine ? (
        <Typography.Text type="secondary" style={{ display: 'block' }}>
          {t('feedback.reference', { reference })}
        </Typography.Text>
      ) : null}
    </span>
  );
}
