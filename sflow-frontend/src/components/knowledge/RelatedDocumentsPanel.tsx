/**
 * Khối "Tài liệu liên quan" ở trang soạn đơn và trang chi tiết đơn: tối đa 3 tài liệu nội bộ liên quan tới loại đơn (tìm
 * theo tên mẫu đơn, lĩnh vực và bước hiện tại — không theo nội dung người dùng nhập), nhấp một tài liệu mở popup xem đoạn
 * liên quan. Chỉ hiện khi gói bật trợ lý ảo và người xem có quyền hỏi; tìm lỗi thì ẩn hẳn, không cản việc xử lý đơn.
 */
import { DownOutlined, FileTextOutlined, UpOutlined } from '@ant-design/icons';
import { Button, Card, Flex, Skeleton, Typography, theme } from 'antd';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useModuleEnabled } from '@/hooks/useModuleEnabled';
import { usePermission } from '@/hooks/usePermission';
import { useRelatedDocuments } from '@/lib/knowledge/knowledgeSourceQueries';
import { formatSourceLocation } from '@/lib/knowledge/sourceFormat';
import type { KnowledgeExcerpt, RelatedDocumentsTarget } from '@/lib/knowledge/sourceTypes';

import { SourceModal } from './SourceModal';

/** Số dòng khung xương lúc đang tìm. */
const SKELETON_ROWS = 3;
/** Bề rộng cột tài liệu liên quan bên phải, điểm ảnh. */
const SIDE_COLUMN_WIDTH = 300;

/** `true` khi trang nên dành chỗ cho khối tài liệu liên quan: gói bật trợ lý ảo và người xem có quyền hỏi. */
export function useRelatedDocumentsVisible(): boolean {
  const moduleEnabled = useModuleEnabled('ai');
  const canQuery = usePermission('KNOWLEDGE_QUERY');
  return moduleEnabled && canQuery;
}

/** Khối tài liệu liên quan tới mẫu đơn đang soạn hoặc đơn đang xem. */
export function RelatedDocumentsPanel({ target }: { target: RelatedDocumentsTarget }) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  const visible = useRelatedDocumentsVisible();
  const related = useRelatedDocuments(target, visible);
  const [expanded, setExpanded] = useState(true);
  const [opened, setOpened] = useState<KnowledgeExcerpt | null>(null);

  if (!visible || related.isError) return null;
  const documents = related.data ?? [];
  const toggle = (
    <Button
      type="text"
      size="small"
      icon={expanded ? <UpOutlined /> : <DownOutlined />}
      aria-label={expanded ? t('knowledgeSource.collapse') : t('knowledgeSource.expand')}
      aria-expanded={expanded}
      onClick={() => setExpanded((value) => !value)}
    />
  );

  return (
    <Card
      title={t('knowledgeSource.relatedTitle')}
      extra={toggle}
      variant="outlined"
      size="small"
      data-testid="related-documents"
    >
      {expanded ? (
        <Flex vertical gap={token.marginXS}>
          {related.isLoading ? <Skeleton active title={false} paragraph={{ rows: SKELETON_ROWS }} /> : null}
          {!related.isLoading && documents.length === 0 ? (
            <Typography.Text type="secondary">{t('knowledgeSource.relatedEmpty')}</Typography.Text>
          ) : null}
          {documents.map((document) => (
            <Button
              key={document.documentId}
              type="text"
              onClick={() => setOpened(document)}
              style={{
                height: 'auto',
                padding: token.paddingXS,
                textAlign: 'left',
                whiteSpace: 'normal',
                justifyContent: 'flex-start',
              }}
            >
              <Flex gap={token.marginXS} align="start">
                <FileTextOutlined style={{ marginTop: 4, color: token.colorPrimary }} />
                <Flex vertical>
                  <Typography.Text strong>{document.docName}</Typography.Text>
                  <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
                    {formatSourceLocation(t, document)}
                  </Typography.Text>
                </Flex>
              </Flex>
            </Button>
          ))}
        </Flex>
      ) : (
        <Typography.Text type="secondary">
          {t('knowledgeSource.relatedCount', { n: documents.length })}
        </Typography.Text>
      )}
      <SourceModal source={opened} snapshot={false} onClose={() => setOpened(null)} />
    </Card>
  );
}

/**
 * Bố cục hai cột: nội dung chính bên trái, khối tài liệu liên quan bên phải. Gói không bật trợ lý ảo hoặc người xem thiếu
 * quyền hỏi thì nội dung chiếm trọn bề ngang.
 */
export function WithRelatedDocuments({
  target,
  children,
}: {
  target: RelatedDocumentsTarget;
  children: ReactNode;
}) {
  const { token } = theme.useToken();
  const visible = useRelatedDocumentsVisible();
  if (!visible) return <>{children}</>;
  return (
    <Flex gap={token.margin} align="start">
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
      <div style={{ width: SIDE_COLUMN_WIDTH, flexShrink: 0, position: 'sticky', top: token.margin }}>
        <RelatedDocumentsPanel target={target} />
      </div>
    </Flex>
  );
}
