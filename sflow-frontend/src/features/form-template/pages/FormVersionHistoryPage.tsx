/**
 * Trang Lịch sử phiên bản mẫu đơn: mọi phiên bản cùng mã (mới nhất trước) kèm trạng thái, người tạo, số trường, số đơn neo
 * vào đúng phiên bản; xem trước, so sánh hai phiên bản, khôi phục cấu trúc một bản cũ thành bản nháp mới. Không có chức năng
 * xoá phiên bản — đơn đã gửi luôn mở lại đúng cấu trúc của phiên bản nó neo vào. Dữ liệu lấy qua hook ở formQueries.ts.
 */
import { App, Button, Space, Table, theme, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { ColumnToggle } from '@/components/data-table/ColumnToggle';
import { DisabledReason } from '@/components/feedback/DisabledReason';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { FORM_STATUS_TONE } from '@/components/status/statusTones';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { formatDateTime } from '@/utils/format/dateTime';

import { useFormTemplate, useFormVersions, useRestoreVersion } from '../api/formQueries';
import { VersionCompare } from '../components/VersionCompare';
import type { FormVersion } from '../types/form';
import { baseStatusOf, statusKeyOf } from '../utils/formStatus';

const WORKFLOW_COLUMN = 'workflow';

/** Đọc khoá mẫu đơn trên địa chỉ trang; `null` khi khoá sai. */
function parseId(raw: string | undefined): number | null {
  const id = Number.parseInt(raw ?? '', 10);
  return Number.isInteger(id) ? id : null;
}

/** Cặp phiên bản đang so: cũ và mới. */
interface ComparePair {
  /** Khoá phiên bản cũ hơn. */
  olderId: number;
  /** Khoá phiên bản mới hơn. */
  newerId: number;
}

/** Trang lịch sử phiên bản. */
export function FormVersionHistoryPage() {
  const { t } = useTranslation(['d_form', 'common']);
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const { formId } = useParams<{ formId: string }>();
  const id = parseId(formId);
  const form = useFormTemplate(id);
  const versions = useFormVersions(id);
  const restore = useRestoreVersion();
  const canEdit = usePermission('FORM_EDIT');
  const [visibleOptional, setVisibleOptional] = useState<string[]>([]);
  const [pair, setPair] = useState<ComparePair | null>(null);

  const rows = versions.data ?? [];
  // Mặc định so hai phiên bản mới nhất
  const comparePair: ComparePair | null = pair ?? (rows.length >= 2 && rows[0] && rows[1] ? { olderId: rows[1].id, newerId: rows[0].id } : null);
  // Mỗi mã chỉ có một bản nháp — đang có thì phải xuất bản hoặc xoá nó trước khi khôi phục bản khác
  const draftRow = rows.find((row) => row.status === 'DRAFT');

  const confirmRestore = (row: FormVersion) =>
    modal.confirm({
      title: t('versions.restoreTitle', { version: row.version }),
      content: t('versions.restoreBody', { version: row.version, next: (rows[0]?.version ?? row.version) + 1 }),
      okText: t('versions.restore'),
      cancelText: t('common:action.cancel'),
      onOk: () =>
        restore.mutateAsync({ id: row.id, sourceVersionId: row.id }).then((draft) => navigate(screenPath('SCR-42', { formId: draft.id }))),
    });

  /** Mở khối so sánh với phiên bản liền trước. */
  const compareWithPrevious = (row: FormVersion) => {
    const previous = rows.find((candidate) => candidate.version === row.version - 1);
    if (previous) setPair({ olderId: previous.id, newerId: row.id });
  };

  const columns: ColumnsType<FormVersion> = [
    { key: 'version', title: t('versions.version'), render: (_value, row) => <strong>v{row.version}</strong> },
    {
      key: 'status',
      title: t('list.status'),
      render: (_value, row) => {
        const key = statusKeyOf(row.status, row.archiveReason);
        return <StatusTag tone={FORM_STATUS_TONE[baseStatusOf(key)]}>{t(`status.${key}`)}</StatusTag>;
      },
    },
    { key: 'createdAt', title: t('versions.createdAt'), render: (_value, row) => formatDateTime(row.createdAt) },
    { key: 'createdBy', title: t('versions.createdBy'), render: (_value, row) => row.createdBy?.name ?? '—' },
    { key: 'fieldCount', title: t('versions.fieldCount'), align: 'right', render: (_value, row) => row.fieldCount },
  ];
  if (rows.some((row) => row.ticketCount !== undefined)) {
    columns.push({
      key: 'ticketCount',
      title: t('versions.ticketCount'),
      align: 'right',
      render: (_value, row) => <TransitionLink to={`${screenPath('SCR-53')}?tab=all&formId=${row.id}`}>{t('versions.tickets', { n: row.ticketCount ?? 0 })}</TransitionLink>,
    });
  }
  if (visibleOptional.includes(WORKFLOW_COLUMN)) {
    columns.push({ key: WORKFLOW_COLUMN, title: t('list.workflow'), render: (_value, row) => row.workflowName ?? '—' });
  }
  columns.push({
    key: 'actions',
    title: t('list.actions'),
    render: (_value, row) => (
      <Space size="small" wrap>
        <Button size="small" onClick={() => navigate(screenPath('SCR-43', { formId: row.id }))}>
          {t('versions.preview')}
        </Button>
        {row.version > 1 ? (
          <Button size="small" onClick={() => compareWithPrevious(row)}>
            {t('versions.compareWith', { version: row.version - 1 })}
          </Button>
        ) : null}
        {canEdit && row.status === 'ARCHIVED' && !draftRow ? (
          <Button size="small" loading={restore.isPending} onClick={() => confirmRestore(row)}>
            {t('versions.restore')}
          </Button>
        ) : null}
        {canEdit && row.status === 'ARCHIVED' && draftRow ? (
          <DisabledReason reason={t('versions.restoreBlocked', { version: draftRow.version })}>
            <Button size="small" disabled data-testid="restore-blocked">
              {t('versions.restore')}
            </Button>
          </DisabledReason>
        ) : null}
      </Space>
    ),
  });

  const formName = form.data?.formName ?? '';

  return (
    <PageContainer>
      <PageHeader
        title={t('versions.title', { name: formName })}
        description={t('versions.description')}
        breadcrumb={[{ title: <TransitionLink to={screenPath('SCR-40')}>{t('screens.SCR-40')}</TransitionLink> }, { title: formName }, { title: t('screens.SCR-44') }]}
      />
      <QueryStateView isLoading={versions.isLoading || form.isLoading} error={versions.error ?? form.error} onRetry={() => void versions.refetch()}>
        <SectionCard extra={<ColumnToggle columns={[{ key: WORKFLOW_COLUMN, label: t('list.workflow') }]} visible={visibleOptional} onChange={setVisibleOptional} />}>
          <Table<FormVersion> rowKey="id" size="middle" pagination={false} columns={columns} dataSource={rows} />
        </SectionCard>
        <div style={{ marginTop: token.margin }}>
          <SectionCard title={t('versions.compareTitle')}>
            {comparePair ? (
              <VersionCompare versions={rows} olderId={comparePair.olderId} newerId={comparePair.newerId} onChange={(olderId, newerId) => setPair({ olderId, newerId })} />
            ) : (
              <Typography.Text type="secondary" data-testid="single-version">
                {t('versions.singleVersion')}
              </Typography.Text>
            )}
          </SectionCard>
        </div>
      </QueryStateView>
    </PageContainer>
  );
}
