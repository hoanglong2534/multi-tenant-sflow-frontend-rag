/**
 * Trang Tải lên và phân quyền tài liệu, hai chế độ theo địa chỉ trang. Chế độ tải lên: chọn hoặc kéo tối đa 10 tệp một
 * lượt, mỗi tệp được kiểm loại thật và dung lượng ngay khi chọn, có tên sửa được, tiến trình và kết quả riêng — tệp lỗi
 * không chặn tệp khác; một phạm vi được đọc áp cho cả lượt. Chế độ sửa (có khoá tài liệu): sửa tên, mô tả, phạm vi (thu hẹp
 * phạm vi phải xác nhận) và thay tệp — bản cũ vẫn dùng được tới khi bản mới xử lý xong.
 */
import { Skeleton } from 'antd';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { isAppError } from '@/lib/api/envelope';
import { goToStatusPage } from '@/lib/api/errorHandler';

import { useKnowledgeDocument } from '../api/knowledgeQueries';
import { UploadMode } from '../components/KnowledgeUploadMode';
import { EditMode } from '../components/KnowledgeEditMode';

/** Đọc khoá tài liệu trên địa chỉ trang; `null` khi đang ở chế độ tải lên. `undefined` khi khoá sai dạng. */
function readDocumentId(raw: string | undefined): number | null | undefined {
  if (raw === undefined) return null;
  const id = Number.parseInt(raw, 10);
  return Number.isInteger(id) && id > 0 ? id : undefined;
}

/** Trang Tải lên và phân quyền tài liệu. */
export function KnowledgeUploadPage() {
  const { t } = useTranslation('i_assistant');
  const { documentId: rawId } = useParams<{ documentId: string }>();
  const documentId = readDocumentId(rawId);
  const documentQuery = useKnowledgeDocument(documentId ?? null);
  const loadError = documentQuery.error;

  useEffect(() => {
    if (documentId === undefined) goToStatusPage('not-found');
    else if (isAppError(loadError) && loadError.status === 404) goToStatusPage('not-found', loadError);
  }, [documentId, loadError]);

  if (documentId === null) {
    return (
      <PageContainer>
        <PageHeader title={t('upload.title')} description={t('upload.description')} />
        <UploadMode />
      </PageContainer>
    );
  }
  const document = documentQuery.data;
  return (
    <PageContainer>
      <PageHeader title={document ? t('edit.title', { name: document.docName }) : t('common:screens.SCR-62')} description={t('edit.description')} />
      {document ? <EditMode key={document.id} document={document} /> : <Skeleton active />}
    </PageContainer>
  );
}
