/**
 * Khối "Tài liệu liên quan" ở trang soạn đơn và trang chi tiết đơn: tối đa 3 tài liệu nội bộ liên quan tới loại đơn (tìm
 * theo tên mẫu đơn, lĩnh vực và bước hiện tại — không theo nội dung người dùng nhập), nhấp một tài liệu mở popup xem đoạn
 * liên quan. Chỉ hiện khi gói bật trợ lý ảo và người xem có quyền hỏi; tìm lỗi thì ẩn hẳn, không cản việc xử lý đơn.
 * Máy tính: cột bên phải nội dung, mở sẵn. Điện thoại: dưới nội dung, gập sẵn còn một dòng đếm số tài liệu.
 */
import { DownOutlined, FileTextOutlined, UpOutlined } from '@ant-design/icons';
import { Button, Card, Flex, Skeleton, Typography, theme } from 'antd';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useModuleEnabled } from '@/hooks/useModuleEnabled';
import { usePermission } from '@/hooks/usePermission';
import { useViewport } from '@/hooks/useViewport';
import { useRelatedDocuments } from '@/lib/knowledge/knowledgeSourceQueries';
import { formatSourceLocation } from '@/lib/knowledge/sourceFormat';
import type { KnowledgeExcerpt, RelatedDocumentsTarget } from '@/lib/knowledge/sourceTypes';

import { SourceModal } from './SourceModal';

/** Số dòng khung xương lúc đang tìm. */
const SKELETON_ROWS = 3;
/** Bề rộng cột tài liệu liên quan bên phải, điểm ảnh. */
const SIDE_COLUMN_WIDTH = 300;

/** Dòng vị trí nhỏ dưới tên tài liệu; đoạn không có mục lẫn trang (`null`) thì không hiện gì. */
function LocationLine({ text }: { text: string | null }) {
  const { token } = theme.useToken();
  if (!text) return null;
  return (
    <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
      {text}
    </Typography.Text>
  );
}

/** `true` khi trang nên dành chỗ cho khối tài liệu liên quan: gói bật trợ lý ảo và người xem có quyền hỏi. */
function useRelatedDocumentsVisible(): boolean {
  const moduleEnabled = useModuleEnabled('ai');
  const canQuery = usePermission('KNOWLEDGE_QUERY');
  return moduleEnabled && canQuery;
}

/**
 * Khối tài liệu liên quan tới mẫu đơn đang soạn hoặc đơn đang xem.
 * @param defaultExpanded `false` = mở trang thì khối gập, chỉ hiện số tài liệu.
 */
function RelatedDocumentsPanel({ target, defaultExpanded }: { target: RelatedDocumentsTarget; defaultExpanded: boolean }) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  const visible = useRelatedDocumentsVisible();
  const related = useRelatedDocuments(target, visible);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const { isPhone } = useViewport();
  const [opened, setOpened] = useState<KnowledgeExcerpt | null>(null);

  if (!visible || related.isError) return null;
  const documents = related.data ?? [];
  const toggle = (
    <Button
      type="text"
      size={isPhone ? 'middle' : 'small'}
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
                  <LocationLine text={formatSourceLocation(t, document)} />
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
 * Bố cục hai cột: nội dung chính bên trái, khối tài liệu liên quan bên phải; trên điện thoại khối xuống dưới nội dung và gập
 * sẵn. Gói không bật trợ lý ảo hoặc người xem thiếu quyền hỏi thì chỉ có nội dung.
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
  const { isPhone } = useViewport();
  if (!visible) return <>{children}</>;
  if (isPhone) {
    return (
      <Flex vertical gap={token.margin}>
        {children}
        <RelatedDocumentsPanel target={target} defaultExpanded={false} />
      </Flex>
    );
  }
  return (
    <Flex gap={token.margin} align="start">
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
      <div style={{ width: SIDE_COLUMN_WIDTH, flexShrink: 0, position: 'sticky', top: token.margin }}>
        <RelatedDocumentsPanel target={target} defaultExpanded />
      </div>
    </Flex>
  );
}
