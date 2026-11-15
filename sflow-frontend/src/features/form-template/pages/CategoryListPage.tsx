/**
 * Trang Danh mục lĩnh vực: các nhóm phân loại mẫu đơn (Nhân sự, Tài chính…) theo thứ tự nhân viên thấy khi chọn loại đơn.
 * Thêm, sửa, kéo thả đổi thứ tự, xoá lĩnh vực không còn mẫu đơn. Trang trống có nút tạo sẵn bốn lĩnh vực gợi ý.
 * Dữ liệu lấy qua hook ở formQueries.ts.
 */
import { App, Button, Space } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/components/feedback/EmptyState';
import { MessageText } from '@/components/feedback/MessageText';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { useNotify } from '@/components/feedback/useNotify';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { isMsgCode } from '@/config/messages';
import { isAppError } from '@/lib/api/envelope';

import { useDeleteCategory, useFormCategories, useReorderCategories } from '../api/formQueries';
import { useCreateSuggestedCategories } from '../api/formSuggestions';
import { CategoryFormModal } from '../components/CategoryFormModal';
import { CategoryList } from '../components/CategoryList';
import type { FormCategory } from '../types/form';

/** Hộp thêm, sửa: `undefined` = đóng, `null` = thêm mới, còn lại = lĩnh vực đang sửa. */
type EditorState = FormCategory | null | undefined;

/** Xếp lĩnh vực theo thứ tự tạm (vừa kéo, chưa lưu xong) để danh sách không nhảy về chỗ cũ trong lúc chờ máy chủ. */
function applyPendingOrder(categories: FormCategory[], pendingOrder: number[] | null): FormCategory[] {
  if (!pendingOrder) return categories;
  return pendingOrder
    .map((id) => categories.find((category) => category.id === id))
    .filter((category): category is FormCategory => category !== undefined);
}

/** Trang danh mục lĩnh vực mẫu đơn. */
export function CategoryListPage() {
  const { t } = useTranslation(['d_form', 'common']);
  const { modal } = App.useApp();
  const notify = useNotify();
  const categories = useFormCategories();
  const reorder = useReorderCategories();
  const deleteCategory = useDeleteCategory();
  const createSuggested = useCreateSuggestedCategories(t);
  const [editor, setEditor] = useState<EditorState>(undefined);
  const [pendingOrder, setPendingOrder] = useState<number[] | null>(null);

  const items = applyPendingOrder(categories.data ?? [], pendingOrder);

  const saveOrder = (orderedIds: number[]) => {
    setPendingOrder(orderedIds);
    reorder.mutate(orderedIds, { onSettled: () => setPendingOrder(null) });
  };

  /** Xoá bị từ chối vì còn mẫu đơn — hiện câu kèm số mẫu đơn. */
  const showDeleteError = (error: unknown) => {
    if (!isAppError(error)) return;
    modal.error({
      title: t('categories.deleteBlockedTitle'),
      content: <MessageText code={isMsgCode(error.code) ? error.code : 'MSG-85'} params={error.params} />,
      okText: t('common:action.understood'),
    });
  };

  const confirmDelete = (category: FormCategory) =>
    modal.confirm({
      title: t('categories.deleteTitle', { name: category.categoryName }),
      content: t('categories.deleteBody'),
      okText: t('common:action.delete'),
      okButtonProps: { danger: true },
      cancelText: t('common:action.cancel'),
      onOk: () =>
        deleteCategory
          .mutateAsync(category.id)
          .then(() => notify.show({ code: 'MSG-03', params: { tenDoiTuong: t('categories.deletedName', { name: category.categoryName }) } }))
          .catch(showDeleteError),
    });

  const createSuggestions = () =>
    createSuggested.mutate(undefined, {
      onSuccess: (result) =>
        modal.info({
          title: t('suggestions.categoriesDone', { n: result.created }),
          content: result.skipped.length > 0 ? t('suggestions.skipped', { names: result.skipped.join(', ') }) : t('suggestions.categoriesHint'),
        }),
    });

  const isEmpty = categories.data?.length === 0;

  return (
    <PageContainer>
      <PageHeader
        title={t('common:screens.SCR-39')}
        description={t('categories.description')}
        extra={
          <Button type="primary" onClick={() => setEditor(null)}>
            {t('categories.add')}
          </Button>
        }
      />
      <SectionCard>
        <QueryStateView isLoading={categories.isLoading} error={categories.error} onRetry={() => void categories.refetch()}>
          {isEmpty ? (
            <EmptyState
              description={t('categories.empty')}
              action={
                <Space>
                  <Button type="primary" onClick={() => setEditor(null)}>
                    {t('categories.add')}
                  </Button>
                  <Button loading={createSuggested.isPending} onClick={createSuggestions}>
                    {t('categories.useSuggestions')}
                  </Button>
                </Space>
              }
            />
          ) : (
            <CategoryList categories={items} saving={reorder.isPending} onReorder={saveOrder} onEdit={setEditor} onDelete={confirmDelete} />
          )}
        </QueryStateView>
      </SectionCard>
      <CategoryFormModal open={editor !== undefined} category={editor ?? null} onClose={() => setEditor(undefined)} />
    </PageContainer>
  );
}
