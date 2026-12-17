/**
 * Popup Xem nguồn trích dẫn: tên tài liệu, vị trí (mục, trang), phạm vi được đọc và đoạn trích có tô sáng phần được dùng để
 * trả lời; nút mở tài liệu gốc (PDF mở đúng trang ở thẻ mới, loại khác tải về). Mỗi lần mở đều hỏi lại máy chủ — tài liệu
 * đã xoá, đã thay bản khác hay người xem hết quyền thì báo "không còn mở được" nhưng vẫn hiện đoạn trích đã chụp. Trên
 * điện thoại popup phủ trọn màn.
 */
import { FileSearchOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Modal, Skeleton, Typography, theme } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { usePhoneModalProps } from '@/components/modal/usePhoneModalProps';
import { StatusTag } from '@/components/status/StatusTag';
import { saveFile } from '@/lib/api/download';
import { useDownloadOriginal, useSourceAvailability } from '@/lib/knowledge/knowledgeSourceQueries';
import { formatSourceLocation, splitExcerpt } from '@/lib/knowledge/sourceFormat';
import type { KnowledgeExcerpt, SourceAvailability } from '@/lib/knowledge/sourceTypes';

/** Thời gian giữ địa chỉ tạm của tệp PDF đã mở ở thẻ mới, mili giây — đủ để trình duyệt nạp xong rồi mới thu hồi. */
const OBJECT_URL_LIFETIME_MS = 60_000;

/** Props của `SourceModal`. */
interface SourceModalProps {
  /** Đoạn nguồn cần xem; `null` = popup đóng. */
  source: KnowledgeExcerpt | null;
  /** `true` khi mở từ một câu trả lời — đoạn trích là bản chụp lúc trả lời; `false` khi mở từ khối tài liệu liên quan. */
  snapshot: boolean;
  /** Đóng popup. */
  onClose: () => void;
}

/** Thẻ phạm vi được đọc của tài liệu. */
function ScopeLabel({ availability }: { availability: SourceAvailability }) {
  const { t } = useTranslation('common');
  if (!availability.scopeType) return null;
  const label = t(`knowledgeSource.scope.${availability.scopeType}`, { name: availability.scopeName ?? '' });
  return <StatusTag tone="info">{label}</StatusTag>;
}

/** Popup xem nguồn trích dẫn. */
export function SourceModal({ source, snapshot, onClose }: SourceModalProps) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  const check = useSourceAvailability(
    source ? { documentId: source.documentId, fileGeneration: source.fileGeneration } : null,
  );
  const download = useDownloadOriginal();
  const phoneModalProps = usePhoneModalProps();
  const [openFailed, setOpenFailed] = useState(false);
  const availability = check.data;
  const location = source ? formatSourceLocation(t, source) : null;
  const unavailable = openFailed || check.isError || availability?.available === false;

  const close = () => {
    setOpenFailed(false);
    onClose();
  };

  const openOriginal = async () => {
    if (!source || !availability?.fileName) return;
    // Mở thẻ mới NGAY trong cú bấm (sau khi chờ tải, trình duyệt coi là cửa sổ tự bật và chặn)
    const isPdfPage = source.fileType === 'PDF' && source.page !== null;
    const tab = isPdfPage ? window.open('', '_blank') : null;
    // Cắt đường thẻ mới với ngược về trang này (thay cho `noopener` — có `noopener` thì không giữ được thẻ để nạp tệp sau)
    if (tab) tab.opener = null;
    try {
      const file = await download.mutateAsync({
        documentId: source.documentId,
        fileName: availability.fileName,
      });
      if (!tab) {
        saveFile(file);
        return;
      }
      const url = URL.createObjectURL(file.blob);
      tab.location.href = `${url}#page=${source.page ?? 1}`;
      window.setTimeout(() => URL.revokeObjectURL(url), OBJECT_URL_LIFETIME_MS);
    } catch {
      // Tài liệu vừa bị xoá hoặc vừa mất quyền giữa lúc mở popup và lúc bấm — báo "không còn mở được", giữ đoạn trích
      tab?.close();
      setOpenFailed(true);
    }
  };

  return (
    <Modal
      open={source !== null}
      onCancel={close}
      title={source?.docName}
      width={640}
      destroyOnHidden
      {...phoneModalProps}
      footer={
        <Flex justify="end" gap={token.marginXS}>
          <Button onClick={close}>{t('action.close')}</Button>
          <Button
            type="primary"
            icon={<FileSearchOutlined />}
            disabled={unavailable || !availability}
            loading={download.isPending}
            onClick={() => void openOriginal()}
          >
            {t('knowledgeSource.openOriginal')}
          </Button>
        </Flex>
      }
    >
      {source ? (
        <Flex vertical gap={token.marginSM} data-testid="source-modal">
          <Flex wrap gap={token.marginXS} align="center">
            {location ? (
              <Typography.Text type="secondary" data-testid="source-location">
                {location}
              </Typography.Text>
            ) : null}
            {availability?.available ? <ScopeLabel availability={availability} /> : null}
          </Flex>
          {check.isLoading ? <Skeleton active paragraph={{ rows: 1 }} title={false} /> : null}
          {unavailable ? (
            <Alert
              type="warning"
              showIcon
              message={<MessageText code="MSG-135" />}
              data-testid="source-unavailable"
            />
          ) : null}
          <Typography.Text type="secondary">
            {snapshot ? t('knowledgeSource.snapshotNote') : t('knowledgeSource.currentNote')}
          </Typography.Text>
          <Typography.Paragraph
            data-testid="source-excerpt"
            style={{
              whiteSpace: 'pre-wrap',
              margin: 0,
              padding: token.paddingSM,
              background: token.colorFillQuaternary,
              borderRadius: token.borderRadius,
            }}
          >
            {splitExcerpt(source.excerpt, source.highlight).map((part, index) =>
              part.highlighted ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>,
            )}
          </Typography.Paragraph>
        </Flex>
      ) : null}
    </Modal>
  );
}
