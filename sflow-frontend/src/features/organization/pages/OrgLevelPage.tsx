/**
 * Trang Cấu hình cấp tổ chức: khai tên và thứ tự các bậc của cây tổ chức, tối đa 5 cấp tính cả cấp gốc. Kéo thả để đổi
 * thứ tự, khối "Xem trước cấu trúc" cập nhật ngay. Người chỉ có quyền xem thấy bảng nhưng không có nút thêm, sửa, xoá.
 * Dữ liệu lấy qua hook ở organizationQueries.ts.
 */
import { App, Button, Flex, Result, Skeleton, Tag, theme, Typography } from 'antd';
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { DisabledReason } from '@/components/feedback/DisabledReason';
import { MessageText } from '@/components/feedback/MessageText';
import { useNotify } from '@/components/feedback/useNotify';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';

import { useCreateOrgLevel, useDeleteOrgLevel, useOrgLevels, useReorderOrgLevels } from '../api/organizationQueries';
import { OrgLevelFormModal } from '../components/OrgLevelFormModal';
import { OrgLevelTable } from '../components/OrgLevelTable';
import { MAX_ORG_LEVELS, type OrgLevel } from '../types/organization';

/** Ba khoá dịch của bộ gợi ý 3 cấp, theo thứ tự từ cao xuống thấp. */
const SUGGESTION_KEYS = ['levels.suggestion1', 'levels.suggestion2', 'levels.suggestion3'] as const;

/** Trạng thái hộp biểu mẫu: đóng, thêm mới, hoặc sửa một cấp. */
type FormState = { mode: 'closed' } | { mode: 'create' } | { mode: 'edit'; level: OrgLevel };

/** Khối "Xem trước cấu trúc": tên các cấp nối bằng mũi tên theo thứ tự hiện tại. */
function StructurePreview({ levels }: { levels: OrgLevel[] }) {
  const { t } = useTranslation('c_org');
  const { token } = theme.useToken();
  return (
    <Flex vertical gap={token.marginXS}>
      <Typography.Text type="secondary" strong style={{ fontSize: token.fontSizeSM, textTransform: 'uppercase' }}>
        {t('levels.preview')}
      </Typography.Text>
      <Flex wrap align="center" gap={token.marginXS} data-testid="level-preview">
        {levels.map((level, index) => (
          <Fragment key={level.id}>
            {index > 0 ? <Typography.Text type="secondary">→</Typography.Text> : null}
            <Tag color={index === 0 ? 'processing' : 'default'} style={{ marginInlineEnd: 0 }}>
              {level.levelName}
            </Tag>
          </Fragment>
        ))}
      </Flex>
    </Flex>
  );
}

/** Trang cấu hình cấp tổ chức của doanh nghiệp. */
export function OrgLevelPage() {
  const { t } = useTranslation(['c_org', 'common']);
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const notify = useNotify();
  const canEdit = usePermission('ORG_LEVEL_EDIT');
  const screenPath = useTenantScreenPath();
  const levelsQuery = useOrgLevels();
  const reorder = useReorderOrgLevels();
  const deleteLevel = useDeleteOrgLevel();
  const createLevel = useCreateOrgLevel();
  const [formState, setFormState] = useState<FormState>({ mode: 'closed' });
  // Thứ tự vừa kéo, hiện ngay trong lúc chờ máy chủ; lỗi thì bỏ để về thứ tự máy chủ đang giữ
  const [pendingOrder, setPendingOrder] = useState<number[] | null>(null);

  const serverLevels = levelsQuery.data ?? [];
  const levels = pendingOrder
    ? pendingOrder.map((id) => serverLevels.find((level) => level.id === id)).filter((level) => level !== undefined)
    : serverLevels;
  const isFull = serverLevels.length >= MAX_ORG_LEVELS;

  const saveOrder = (orderedIds: number[]) => {
    setPendingOrder(orderedIds);
    reorder.mutate(orderedIds, { onSettled: () => setPendingOrder(null) });
  };

  const confirmDelete = (level: OrgLevel) =>
    modal.confirm({
      title: t('levels.deleteTitle', { name: level.levelName }),
      content: t('levels.deleteBody'),
      okText: t('common:action.delete'),
      okButtonProps: { danger: true },
      cancelText: t('common:action.cancel'),
      onOk: () =>
        deleteLevel
          .mutateAsync(level.id)
          .then(() => notify.show({ code: 'MSG-03', params: { tenDoiTuong: t('levels.deletedName', { name: level.levelName }) } }))
          // Lỗi đã được bộ xử lý chung báo — chỉ nuốt để hộp xác nhận đóng lại
          .catch(() => undefined),
    });

  /** Tạo lần lượt ba cấp gợi ý — chỉ dùng khi doanh nghiệp chưa có cấp nào. */
  const applySuggestion = async () => {
    for (const key of SUGGESTION_KEYS) {
      await createLevel.mutateAsync({ levelName: t(key), description: null });
    }
  };

  const addButton = (
    <Button type="primary" disabled={isFull} onClick={() => setFormState({ mode: 'create' })}>
      {t('levels.add')}
    </Button>
  );

  const renderBody = () => {
    if (levelsQuery.isLoading) return <Skeleton active paragraph={{ rows: 5 }} />;
    if (levelsQuery.error) {
      return (
        <Result
          status="warning"
          title={<MessageText code="MSG-50" />}
          extra={<Button onClick={() => void levelsQuery.refetch()}>{t('common:action.retry')}</Button>}
        />
      );
    }
    if (serverLevels.length === 0) {
      return (
        <Result
          status="info"
          title={t('levels.emptyTitle')}
          subTitle={t('levels.emptyBody')}
          extra={
            canEdit ? (
              <Flex gap={token.marginSM} justify="center">
                {addButton}
                <Button loading={createLevel.isPending} onClick={() => void applySuggestion().catch(() => undefined)}>
                  {t('levels.useSuggestion')}
                </Button>
              </Flex>
            ) : null
          }
        />
      );
    }
    return (
      <Flex vertical gap={token.marginLG}>
        <OrgLevelTable
          levels={levels}
          canEdit={canEdit}
          saving={reorder.isPending}
          onReorder={saveOrder}
          onEdit={(level) => setFormState({ mode: 'edit', level })}
          onDelete={confirmDelete}
        />
        <Flex justify="space-between" align="flex-end" wrap gap={token.margin}>
          <StructurePreview levels={levels} />
          <Flex vertical align="flex-end" gap={token.marginXXS}>
            <Typography.Text type="secondary">{t('levels.used', { n: serverLevels.length, max: MAX_ORG_LEVELS })}</Typography.Text>
            {/* Đủ cấp thì ghi rõ lý do nút "Thêm cấp" bị khoá ngay trên trang — không chỉ trong chú giải khi rê chuột */}
            {isFull && canEdit ? (
              <Typography.Text type="warning">
                <MessageText code="MSG-72" />
              </Typography.Text>
            ) : null}
            <TransitionLink to={screenPath('SCR-31')}>{t('levels.toChart')}</TransitionLink>
          </Flex>
        </Flex>
      </Flex>
    );
  };

  const headerAction = isFull ? (
    <DisabledReason reason={<MessageText code="MSG-72" />}>{addButton}</DisabledReason>
  ) : (
    addButton
  );

  return (
    <PageContainer>
      <PageHeader title={t('common:screens.SCR-30')} description={t('levels.description')} extra={canEdit && serverLevels.length > 0 ? headerAction : null} />
      <SectionCard>{renderBody()}</SectionCard>
      <OrgLevelFormModal
        open={formState.mode !== 'closed'}
        level={formState.mode === 'edit' ? formState.level : null}
        onClose={() => setFormState({ mode: 'closed' })}
      />
    </PageContainer>
  );
}
