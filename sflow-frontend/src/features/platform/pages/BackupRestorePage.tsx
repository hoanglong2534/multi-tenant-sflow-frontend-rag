/**
 * SCR-23 · Sao lưu và phục hồi · FR-09 · EP-03-37 → 41 · popup SCR-23-M1
 *
 * Màn nguy hiểm nhất của hệ thống (02 SCR-23): phục hồi ghi đè không đảo ngược được. Hai khối tách bạch bằng màu:
 * - Khối *Sao lưu* (trung tính): chọn doanh nghiệp đã khởi tạo xong (điền sẵn từ `?tenantId=`), *Sao lưu ngay* → thanh
 *   tiến trình *"Đang xuất dữ liệu, không đóng trang"* → tải tệp về; lỗi kết nối → MSG-51. Bảng lịch sử 7 bản mỗi trang,
 *   mới nhất trước; *Tải lại* bản cũ — tệp đã dọn → MSG-56.
 * - Khối *Phục hồi* (viền cảnh báo): doanh nghiệp đích, tệp `.sql`/`.zip` ≤ 2 GB → đọc phần đầu tệp (mã tenant, thời
 *   điểm, phiên bản); sai định dạng MSG-54, khác tenant đích MSG-55. *Phục hồi* → SCR-23-M1; đang phục hồi khoá toàn màn.
 */
import { Alert, Button, Descriptions, Flex, Progress, Spin, theme, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import { ServerTable } from '@/components/data-table/ServerTable';
import { MessageText } from '@/components/feedback/MessageText';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { BACKUP_STATUS_TONE } from '@/components/status/statusTones';
import { FileDropInput } from '@/components/upload/FileDropInput';
import { isMsgCode } from '@/config/messages';
import { isAppError } from '@/lib/api/envelope';
import { saveFile } from '@/lib/api/download';
import { currentLanguage } from '@/lib/i18n/i18n';
import type { TenantStatus } from '@/types/enums';
import { formatDateTime } from '@/utils/format/dateTime';
import { formatBytes } from '@/utils/format/number';

import { useBackups, useCreateBackup, useDownloadBackup, useInspectRestore, useRestoreTenant } from '../api/operationsQueries';
import { RestoreConfirmModal, type RestoreTarget } from '../components/RestoreConfirmModal';
import { TenantSelect } from '../components/TenantSelect';
import type { BackupRow } from '../types/operations';
import type { TenantListItem } from '../types/tenant';

/** Tenant đã khởi tạo xong — chỉ những tenant này sao lưu, phục hồi được (02 SCR-23 mục b). */
const PROVISIONED_STATUSES: TenantStatus[] = ['ACTIVE', 'SUSPENDED', 'EXPIRED', 'TERMINATED'];
/** Số bản hiện mỗi trang lịch sử — bằng số bản được giữ tệp (NFR-41). */
const HISTORY_PAGE_SIZE = 7;
/** Đuôi tệp bản sao được nhận. */
const BACKUP_EXTENSIONS = ['.sql', '.zip'];
/** Dung lượng tối đa của tệp bản sao: 2 GB. */
const MAX_BACKUP_BYTES = 2 * 1024 * 1024 * 1024;

/** Doanh nghiệp đang chọn ở một khối: khoá và (khi biết) mã, tên để hiện trong popup. */
interface SelectedTenant {
  /** Khoá tenant. */
  id: number;
  /** Mã và tên — có khi chọn từ ô gợi ý; `null` khi đến từ địa chỉ trang. */
  info: RestoreTarget | null;
}

/** Đổi dòng gợi ý của ô chọn doanh nghiệp thành thông tin hiện trong popup. */
function toTarget(tenant: TenantListItem | undefined): RestoreTarget | null {
  return tenant ? { tenantCode: tenant.tenantCode, tenantName: tenant.tenantName } : null;
}

/** Khối *Sao lưu*: chọn doanh nghiệp, sao lưu ngay, lịch sử bản sao. */
function BackupSection({ initialTenantId }: { initialTenantId: number | undefined }) {
  const { t } = useTranslation(['a_platform', 'common']);
  const { token } = theme.useToken();
  const [tenantId, setTenantId] = useState<number | undefined>(initialTenantId);
  const [page, setPage] = useState(0);
  const backups = useBackups(tenantId, page, HISTORY_PAGE_SIZE);
  const createBackup = useCreateBackup();
  const downloadBackup = useDownloadBackup();

  /** Sao lưu xong thì tải tệp vừa tạo về máy (FR-09 kịch bản 1). */
  const backupNow = () => {
    if (tenantId === undefined) return;
    createBackup.mutate(tenantId, {
      onSuccess: (backup) => downloadBackup.mutate(backup.id, { onSuccess: saveFile }),
    });
  };

  const columns: ColumnsType<BackupRow> = [
    { key: 'time', title: t('backups.column.time'), render: (_value, row) => formatDateTime(row.startedAt) },
    { key: 'type', title: t('backups.column.type'), render: (_value, row) => t(`backups.type.${row.backupType}`) },
    {
      key: 'status',
      title: t('backups.column.status'),
      render: (_value, row) => <StatusTag tone={BACKUP_STATUS_TONE[row.status]}>{t(`backups.status.${row.status}`)}</StatusTag>,
    },
    { key: 'actor', title: t('backups.column.actor'), render: (_value, row) => row.createdBy?.fullName ?? t('backups.scheduler') },
    {
      key: 'size',
      title: t('backups.column.size'),
      render: (_value, row) => (row.fileSizeBytes === null ? '—' : formatBytes(row.fileSizeBytes, currentLanguage())),
    },
    { key: 'schema', title: t('backups.column.schema'), render: (_value, row) => (row.schemaVersion ? `V${row.schemaVersion}` : '—') },
    {
      key: 'actions',
      title: t('backups.column.actions'),
      render: (_value, row) =>
        row.status === 'SUCCESS' || row.status === 'PURGED' ? (
          <Button size="small" onClick={() => downloadBackup.mutate(row.id, { onSuccess: saveFile })}>
            {t('backups.download')}
          </Button>
        ) : null,
    },
  ];

  return (
    <SectionCard title={t('backups.backupTitle')}>
      <Flex vertical gap={token.margin}>
        <Flex align="flex-end" gap={token.marginSM} wrap>
          <Flex vertical gap={token.marginXXS}>
            <label htmlFor="backup-tenant">{t('backups.tenant')}</label>
            <TenantSelect
              id="backup-tenant"
              statuses={PROVISIONED_STATUSES}
              value={tenantId}
              placeholder={t('backups.tenantPlaceholder')}
              onChange={(value) => {
                setTenantId(value);
                setPage(0);
              }}
              disabled={createBackup.isPending}
            />
          </Flex>
          <Button type="primary" disabled={tenantId === undefined} loading={createBackup.isPending} onClick={backupNow}>
            {t('backups.backupNow')}
          </Button>
        </Flex>
        {createBackup.isPending ? (
          <Flex vertical gap={token.marginXXS}>
            {/* Máy chủ không báo phần trăm (07 EP-03-38 chạy đồng bộ) — thanh đầy có sọc chạy làm chỉ báo "đang xuất" */}
            <Progress percent={100} status="active" showInfo={false} />
            <Typography.Text type="secondary">{t('backups.backingUp')}</Typography.Text>
          </Flex>
        ) : null}
        {tenantId === undefined ? (
          <Typography.Text type="secondary">{t('backups.pickTenant')}</Typography.Text>
        ) : (
          <ServerTable<BackupRow>
            rowKey="id"
            size="small"
            columns={columns}
            page={backups.data}
            loading={backups.isFetching}
            error={backups.error}
            onRetry={() => void backups.refetch()}
            onPageChange={(nextPage) => setPage(nextPage)}
            emptyText={t('backups.empty')}
            isFiltered={false}
            onClearFilters={() => undefined}
          />
        )}
      </Flex>
    </SectionCard>
  );
}

/** Khối *Phục hồi*: doanh nghiệp đích, tệp bản sao, thông tin đọc từ tệp, nút mở SCR-23-M1. */
function RestoreSection() {
  const { t } = useTranslation(['a_platform', 'common']);
  const { token } = theme.useToken();
  const [target, setTarget] = useState<SelectedTenant | null>(null);
  const [file, setFile] = useState<File | undefined>(undefined);
  const [rejected, setRejected] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const inspect = useInspectRestore();
  const restore = useRestoreTenant();

  /** Đọc phần đầu tệp khi đã có đủ doanh nghiệp đích và tệp. */
  const inspectIfReady = (tenantId: number | undefined, nextFile: File | undefined) => {
    inspect.reset();
    if (tenantId === undefined || !nextFile) return;
    inspect.mutate({ tenantId, file: nextFile });
  };

  const inspection = inspect.data ?? null;
  const inspectError = isAppError(inspect.error) && inspect.error.code && isMsgCode(inspect.error.code) ? inspect.error : null;

  const doRestore = () => {
    if (!target || !inspection) return;
    restore.mutate(
      {
        tenantId: target.id,
        input: { source: 'UPLOAD', uploadId: inspection.uploadId, confirmCode: target.info?.tenantCode ?? '', acknowledgeBackedUp: true },
      },
      {
        onSuccess: () => {
          setConfirming(false);
          setFile(undefined);
          inspect.reset();
        },
      },
    );
  };

  return (
    <SectionCard title={<Typography.Text type="danger">{t('backups.restoreTitle')}</Typography.Text>}>
      <div style={{ border: `1px solid ${token.colorErrorBorder}`, borderRadius: token.borderRadiusLG, padding: token.padding }}>
        <Flex vertical gap={token.margin}>
          <Alert type="warning" showIcon message={t('backups.restoreWarning')} />
          <Flex vertical gap={token.marginXXS}>
            <label htmlFor="restore-tenant">{t('backups.targetTenant')}</label>
            <TenantSelect
              id="restore-tenant"
              statuses={PROVISIONED_STATUSES}
              value={target?.id}
              placeholder={t('backups.tenantPlaceholder')}
              onChange={(value, tenant) => {
                setTarget(value === undefined ? null : { id: value, info: toTarget(tenant) });
                inspectIfReady(value, file);
              }}
            />
          </Flex>
          <Flex vertical gap={token.marginXXS}>
            <label htmlFor="restore-file">{t('backups.file')}</label>
            <FileDropInput
              id="restore-file"
              value={file}
              extensions={BACKUP_EXTENSIONS}
              maxBytes={MAX_BACKUP_BYTES}
              title={t('backups.fileDrop')}
              hint={t('backups.fileHint')}
              onChange={(nextFile) => {
                setRejected(false);
                setFile(nextFile);
                inspectIfReady(target?.id, nextFile);
              }}
              onReject={() => {
                setRejected(true);
                setFile(undefined);
                inspect.reset();
              }}
            />
          </Flex>
          {rejected ? <Alert type="error" showIcon message={<MessageText code="MSG-54" />} /> : null}
          {inspectError?.code && isMsgCode(inspectError.code) ? (
            <Alert type="error" showIcon message={<MessageText code={inspectError.code} params={inspectError.params} />} />
          ) : null}
          {inspect.isPending ? <Spin size="small" /> : null}
          {inspection ? (
            <Descriptions
              bordered
              size="small"
              column={1}
              title={t('backups.fileInfo')}
              items={[
                { key: 'code', label: t('backups.codeInFile'), children: <Typography.Text code>{inspection.tenantCodeInFile}</Typography.Text> },
                { key: 'time', label: t('backups.backedUpAt'), children: formatDateTime(inspection.backedUpAt) },
                { key: 'schema', label: t('backups.schemaInFile'), children: inspection.schemaVersion ? `V${inspection.schemaVersion}` : '—' },
              ]}
            />
          ) : null}
          <Flex justify="flex-end">
            <Button type="primary" danger disabled={!inspection || !target?.info} onClick={() => setConfirming(true)}>
              {t('backups.restore')}
            </Button>
          </Flex>
        </Flex>
      </div>
      <RestoreConfirmModal
        target={confirming ? (target?.info ?? null) : null}
        inspection={inspection}
        loading={restore.isPending}
        error={restore.error}
        onConfirm={doRestore}
        onCancel={() => {
          setConfirming(false);
          restore.reset();
        }}
      />
      {/* Đang phục hồi: khoá TOÀN BỘ màn hình kèm cảnh báo (02 SCR-23 mục f) */}
      <Spin fullscreen spinning={restore.isPending} tip={t('backups.restoring')} />
    </SectionCard>
  );
}

/** Màn SCR-23: sao lưu và phục hồi vùng dữ liệu của một tenant. */
export function BackupRestorePage() {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const [searchParams] = useSearchParams();
  const tenantParam = Number(searchParams.get('tenantId'));
  const initialTenantId = Number.isInteger(tenantParam) && tenantParam > 0 ? tenantParam : undefined;

  return (
    <PageContainer>
      <PageHeader title={t('screens.SCR-23')} description={t('backups.description')} />
      <Flex vertical gap={token.marginLG}>
        <BackupSection initialTenantId={initialTenantId} />
        <RestoreSection />
      </Flex>
    </PageContainer>
  );
}
