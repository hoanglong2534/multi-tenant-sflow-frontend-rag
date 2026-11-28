/**
 * Các ô của bảng mẫu đơn (tên, quy trình gán, phiên bản, thao tác trên dòng) và bộ cột theo cột ẩn đang bật.
 */
import { EditOutlined, LayoutOutlined, MoreOutlined, WarningOutlined } from '@ant-design/icons';
import { Button, Dropdown, Flex, Space, Tag, theme, Tooltip, Typography, type MenuProps } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useTranslation } from 'react-i18next';

import { DisabledReason } from '@/components/feedback/DisabledReason';
import { MessageText } from '@/components/feedback/MessageText';
import { useNotify } from '@/components/feedback/useNotify';
import { CategoryIcon } from '@/components/form-category/CategoryIcon';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { StatusTag } from '@/components/status/StatusTag';
import { FORM_STATUS_TONE } from '@/components/status/statusTones';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { formatDateTime } from '@/utils/format/dateTime';
import { useConfirmDanger } from '@/components/modal/useConfirmDanger';

import { useDeleteForm } from '../api/formQueries';
import type { FormQuota, FormRow } from '../types/form';
import { baseStatusOf, isQuotaFull, rowStatusKey } from '../utils/formStatus';

/** Khoá cột ẩn "Người tạo" — người xem tự bật. */
export const CREATED_BY_COLUMN = 'createdBy';
/** Khoá cột ẩn "Ngày tạo" — người xem tự bật. */
export const CREATED_AT_COLUMN = 'createdAt';

/** Giá trị bộ lọc lĩnh vực nghĩa là "chưa phân loại". */
export const UNCATEGORIZED = '0';

/** Bề rộng tối đa của dòng mô tả dưới tên mẫu đơn. */
const DESCRIPTION_WIDTH = 280;

/** Các hộp đang mở của trang. */
export interface OpenDialogs {
  /** Khoá phiên bản đang mở hộp xuất bản; `null` khi hộp đóng. */
  publishId: number | null;
  /** Mẫu đơn đang mở hộp thu hồi. */
  archive: FormRow | null;
  /** Mẫu đơn đang mở hộp nhân bản. */
  duplicate: FormRow | null;
}

/** Ô tên: liên kết mở thông tin chung (khi được sửa), mô tả một dòng, số trường và số đơn. */
function NameCell({ row }: { row: FormRow }) {
  const { t } = useTranslation('d_form');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const canEdit = usePermission('FORM_EDIT');
  const canSeeTickets = usePermission('TICKET_VIEW_ALL');
  const ticketText = t('list.ticketCount', { n: row.ticketCount });
  return (
    <Flex vertical>
      {canEdit ? (
        <TransitionLink to={screenPath('SCR-41', { formId: row.id })} shared>
          {row.formName}
        </TransitionLink>
      ) : (
        <Typography.Text>{row.formName}</Typography.Text>
      )}
      {row.description ? (
        <Typography.Text
          type="secondary"
          ellipsis
          style={{ maxWidth: DESCRIPTION_WIDTH, fontSize: token.fontSizeSM }}
        >
          {row.description}
        </Typography.Text>
      ) : null}
      <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM, maxWidth: DESCRIPTION_WIDTH }}>
        <CategoryIcon icon={row.category?.icon ?? null} />{' '}
        {row.category?.categoryName ?? t('list.uncategorized')} · {t(`formType.${row.formType}`)} ·{' '}
        {t('list.fieldCount', { n: row.fieldCount })} ·{' '}
        {canSeeTickets ? (
          <TransitionLink to={`${screenPath('SCR-53')}?tab=all&formId=${row.publishedId ?? row.id}`}>
            {ticketText}
          </TransitionLink>
        ) : (
          ticketText
        )}
      </Typography.Text>
    </Flex>
  );
}

/** Ô quy trình áp dụng: liên kết sơ đồ quy trình khi được xem quy trình; chưa gán thì cảnh báo. */
function WorkflowCell({ row }: { row: FormRow }) {
  const { t } = useTranslation('d_form');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const canViewWorkflow = usePermission('WORKFLOW_VIEW');
  if (!row.workflow) {
    return (
      <Typography.Text style={{ color: token.colorWarning }}>
        <WarningOutlined aria-hidden /> {t('list.noWorkflow')}
      </Typography.Text>
    );
  }
  if (!canViewWorkflow) return <span>{row.workflow.workflowName}</span>;
  return (
    <TransitionLink to={screenPath('SCR-49', { workflowId: row.workflow.id })}>
      {row.workflow.workflowName}
    </TransitionLink>
  );
}

/** Ô phiên bản: phiên bản đang dùng (hoặc mới nhất), kèm thẻ khi đang có bản nháp phiên bản mới. */
function VersionCell({ row }: { row: FormRow }) {
  const { t } = useTranslation('d_form');
  const { token } = theme.useToken();
  const shown = row.publishedVersion ?? row.version;
  return (
    <Flex vertical gap={token.marginXXS} align="flex-start">
      <span style={{ fontVariantNumeric: 'tabular-nums' }}>v{shown}</span>
      {row.hasDraft && row.publishedVersion !== null ? (
        <Tag style={{ marginInlineEnd: 0 }}>{t('list.draftOf', { version: row.version })}</Tag>
      ) : null}
    </Flex>
  );
}

/** Nút Sửa, Dựng bố cục và menu thao tác khác trên một dòng — chỉ mục người dùng có quyền và hợp trạng thái. */
function RowActions({
  row,
  quota,
  onOpen,
}: {
  row: FormRow;
  quota: FormQuota | undefined;
  onOpen: (patch: Partial<OpenDialogs>) => void;
}) {
  const { t } = useTranslation(['d_form', 'common']);
  const confirmDanger = useConfirmDanger();
  const notify = useNotify();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const canCreate = usePermission('FORM_CREATE');
  const canEdit = usePermission('FORM_EDIT');
  const canPublish = usePermission('FORM_PUBLISH');
  const canArchive = usePermission('FORM_ARCHIVE');
  const deleteForm = useDeleteForm();

  // Xuất bản bản nháp khi mã đã có bản đang dùng chỉ thay phiên bản — không tính thêm vào hạn mức
  const blockedByQuota = quota !== undefined && isQuotaFull(quota) && row.publishedId === null;
  const isWithdrawnLatest = row.status === 'ARCHIVED' && !row.hasDraft && row.publishedId === null;

  const confirmDelete = () =>
    confirmDanger({
      title: t('list.deleteTitle', { name: row.formName, version: row.version }),
      content:
        row.publishedId === null
          ? t('list.deleteBody')
          : t('list.deleteDraftBody', { version: row.publishedVersion }),
      onOk: () =>
        deleteForm
          .mutateAsync(row.id)
          .then(() => notify.showDeleted(t('list.deletedName', { name: row.formName }))),
    });

  const quotaReason = quota ? (
    <MessageText
      code="MSG-43"
      params={{ tenGoi: quota.packageName, hanMuc: quota.limit ?? 0, hienTai: quota.published }}
    />
  ) : null;
  /** Mục menu xuất bản: khoá kèm câu hạn mức khi đã chạm hạn mức. */
  const publishItem = (key: string, label: string) => ({
    key,
    label: blockedByQuota ? <DisabledReason reason={quotaReason}>{label}</DisabledReason> : label,
    disabled: blockedByQuota,
    onClick: () => onOpen({ publishId: row.id }),
  });

  const items: MenuProps['items'] = [];
  if (canCreate)
    items.push({ key: 'duplicate', label: t('list.duplicate'), onClick: () => onOpen({ duplicate: row }) });
  if (canPublish && isWithdrawnLatest) items.push(publishItem('republish', t('list.republish')));
  if (canArchive && row.publishedId !== null) {
    items.push({ key: 'archive', label: t('list.archive'), onClick: () => onOpen({ archive: row }) });
  }
  if (row.version > 1)
    items.push({
      key: 'versions',
      label: t('list.versions'),
      onClick: () => navigate(screenPath('SCR-44', { formId: row.id })),
    });
  if (canEdit && row.status === 'DRAFT')
    items.push({ key: 'delete', label: t('common:action.delete'), danger: true, onClick: confirmDelete });

  return (
    <Space size={4}>
      {canEdit ? (
        <>
          <Tooltip title={t('common:action.edit')}>
            <Button
              size="small"
              icon={<EditOutlined />}
              aria-label={t('list.editLabel', { name: row.formName })}
              onClick={() => navigate(screenPath('SCR-41', { formId: row.id }))}
            />
          </Tooltip>
          <Tooltip title={t('list.builder')}>
            <Button
              size="small"
              icon={<LayoutOutlined />}
              aria-label={t('list.builderLabel', { name: row.formName })}
              onClick={() => navigate(screenPath('SCR-42', { formId: row.id }))}
            />
          </Tooltip>
        </>
      ) : null}
      {canPublish && row.status === 'DRAFT' && blockedByQuota ? (
        <DisabledReason reason={quotaReason}>
          <Button size="small" disabled>
            {t('list.publish')}
          </Button>
        </DisabledReason>
      ) : null}
      {canPublish && row.status === 'DRAFT' && !blockedByQuota ? (
        <Button size="small" data-testid="row-publish" onClick={() => onOpen({ publishId: row.id })}>
          {t('list.publish')}
        </Button>
      ) : null}
      {items.length > 0 ? (
        <Dropdown menu={{ items }} trigger={['click']}>
          <Button
            size="small"
            icon={<MoreOutlined />}
            aria-label={t('list.more', { name: row.formName })}
            loading={deleteForm.isPending}
          />
        </Dropdown>
      ) : null}
    </Space>
  );
}

/** Các cột của bảng mẫu đơn. */
export function useColumns(
  visibleOptional: string[],
  quota: FormQuota | undefined,
  onOpen: (patch: Partial<OpenDialogs>) => void,
): ColumnsType<FormRow> {
  const { t } = useTranslation('d_form');
  const { token } = theme.useToken();
  const columns: ColumnsType<FormRow> = [
    {
      key: 'formCode',
      title: t('list.code'),
      dataIndex: 'formCode',
      width: 130,
      sorter: true,
      render: (value: string) => (
        <span style={{ fontFamily: token.fontFamilyCode, wordBreak: 'break-all' }}>{value}</span>
      ),
    },
    { key: 'formName', title: t('list.name'), sorter: true, render: (_value, row) => <NameCell row={row} /> },
    {
      key: 'workflow',
      title: t('list.workflow'),
      width: 170,
      render: (_value, row) => <WorkflowCell row={row} />,
    },
    { key: 'version', title: t('list.version'), render: (_value, row) => <VersionCell row={row} /> },
    {
      key: 'status',
      title: t('list.status'),
      render: (_value, row) => {
        const statusKey = rowStatusKey(row);
        return (
          <StatusTag tone={FORM_STATUS_TONE[baseStatusOf(statusKey)]}>{t(`status.${statusKey}`)}</StatusTag>
        );
      },
    },
  ];
  if (visibleOptional.includes(CREATED_BY_COLUMN)) {
    columns.push({
      key: CREATED_BY_COLUMN,
      title: t('list.createdBy'),
      render: (_value, row) => row.createdBy?.name ?? '—',
    });
  }
  if (visibleOptional.includes(CREATED_AT_COLUMN)) {
    columns.push({
      key: CREATED_AT_COLUMN,
      title: t('list.createdAt'),
      dataIndex: 'createdAt',
      sorter: true,
      render: (value: string) => formatDateTime(value),
    });
  }
  columns.push({
    key: 'actions',
    title: t('list.actions'),
    fixed: 'right',
    render: (_value, row) => <RowActions row={row} quota={quota} onOpen={onOpen} />,
  });
  return columns;
}
