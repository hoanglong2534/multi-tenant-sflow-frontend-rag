/**
 * Trang Chi tiết doanh nghiệp: năm tab (Thông tin · Kết nối dữ liệu · Hợp đồng · Hoá đơn · Mức sử dụng) và các nút đổi
 * trạng thái hiện theo trạng thái hiện tại:
 * Gia hạn (ACTIVE, EXPIRED) · Tạm khoá (ACTIVE) · Mở khoá (SUSPENDED) · Chấm dứt (ACTIVE, SUSPENDED, EXPIRED) ·
 * Chạy lại khởi tạo (PROVISION_FAILED) · Xoá dữ liệu (TERMINATED — khoá tới khi đủ 90 ngày kể từ lúc chấm dứt).
 */
import { Alert, Button, Empty, Flex, Space, Tabs, theme, Tooltip, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';

import { MessageText } from '@/components/feedback/MessageText';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { TENANT_STATUS_TONE } from '@/components/status/statusTones';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { daysUntil, formatDate } from '@/utils/format/dateTime';
import { parseId } from '@/utils/route/parseId';

import { useTenant } from '../api/platformQueries';
import { DeleteTenantDataModal } from '../components/DeleteTenantDataModal';
import { splitProvisionError } from '../components/provisionError';
import { ProvisionRetryModal } from '../components/ProvisionRetryModal';
import { SubscriptionTable } from '../components/SubscriptionTable';
import { TenantConnectionTab } from '../components/TenantConnectionTab';
import { earliestDeletionDate, TenantInfoTab } from '../components/TenantInfoTab';
import { TenantStatusModal, type TenantStatusAction, type TenantStatusTarget } from '../components/TenantStatusModal';
import { TenantInvoicesTab } from '../components/TenantInvoicesTab';
import { TenantUsageTab } from '../components/TenantUsageTab';
import type { TenantDetail } from '../types/tenant';

/** Khoá năm tab, theo thứ tự hiển thị — giá trị hợp lệ của `?tab=`. */
const TAB_KEYS = ['info', 'connection', 'subscriptions', 'invoices', 'usage'];

/** Phần đầu trang: tên, trạng thái, mã, gói, hết hạn, các nút chuyển trạng thái. */
function TenantHeaderActions({
  detail,
  onStatus,
  onRetry,
  onDeleteData,
}: {
  detail: TenantDetail;
  onStatus: (action: TenantStatusAction) => void;
  onRetry: () => void;
  onDeleteData: () => void;
}) {
  const { t } = useTranslation('a_platform');
  const navigate = useAppNavigate();
  const { status, id, terminatedAt } = detail.info;
  const canRenew = status === 'ACTIVE' || status === 'EXPIRED';
  const canTerminate = status === 'ACTIVE' || status === 'SUSPENDED' || status === 'EXPIRED';
  const deletableFrom = terminatedAt ? earliestDeletionDate(terminatedAt) : null;
  const canDeleteNow = deletableFrom !== null && new Date().toISOString() >= deletableFrom;

  return (
    <Space wrap>
      {canRenew ? (
        <Button type="primary" onClick={() => navigate(pathOf('SCR-16', { tenantId: id }))}>
          {t('tenantActions.renew')}
        </Button>
      ) : null}
      {status === 'ACTIVE' ? <Button onClick={() => onStatus('SUSPENDED')}>{t('tenantActions.suspend')}</Button> : null}
      {status === 'SUSPENDED' ? <Button onClick={() => onStatus('ACTIVE')}>{t('tenantActions.resume')}</Button> : null}
      {status === 'PROVISION_FAILED' ? (
        <Button danger onClick={onRetry}>
          {t('tenantActions.retry')}
        </Button>
      ) : null}
      {canTerminate ? (
        <Button danger onClick={() => onStatus('TERMINATED')}>
          {t('tenantActions.terminate')}
        </Button>
      ) : null}
      {status === 'TERMINATED' && terminatedAt ? (
        <Tooltip
          title={
            canDeleteNow ? undefined : (
              <MessageText code="MSG-65" params={{ ngayChamDut: formatDate(terminatedAt), ngay: formatDate(deletableFrom ?? terminatedAt) }} />
            )
          }
        >
          {/* Bọc span để chú giải vẫn hiện khi nút bị khoá */}
          <span>
            <Button danger disabled={!canDeleteNow} onClick={onDeleteData}>
              {t('tenantActions.deleteData')}
            </Button>
          </span>
        </Tooltip>
      ) : null}
    </Space>
  );
}

/** Trang chi tiết một doanh nghiệp. */
export function TenantDetailPage() {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const params = useParams<{ tenantId: string }>();
  const parsedId = parseId(params.tenantId);
  const tenant = useTenant(parsedId);
  // Các tab chỉ dựng khi đã tải được doanh nghiệp, lúc đó khoá chắc chắn hợp lệ
  const tenantId = parsedId ?? 0;
  // Tab đang mở đọc từ `?tab=` — trang giám sát mở thẳng tab Mức sử dụng, trang nâng cấp mở tab Kết nối dữ liệu
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab') ?? '';
  const activeTab = TAB_KEYS.includes(tabParam) ? tabParam : 'info';
  const [statusAction, setStatusAction] = useState<TenantStatusAction | null>(null);
  const [retryOpen, setRetryOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const detail = tenant.data;
  const info = detail?.info;
  const target: TenantStatusTarget | null = info ? { id: info.id, tenantCode: info.tenantCode, tenantName: info.tenantName } : null;
  const isFailed = info?.status === 'PROVISION_FAILED';
  const failure = splitProvisionError(info?.provisionError ?? null);
  const failedStepLabel = t(`provision.step.${failure.step}`, { defaultValue: failure.step });

  const subtitle = info ? (
    <Space size="small" wrap>
      <Typography.Text code>{info.tenantCode}</Typography.Text>
      <span>· {t('detail.packageLabel', { ten: info.package?.packageName ?? '—' })}</span>
      {/* Chưa có kỳ hợp đồng thì không có ngày hết hạn để đếm */}
      {info.expireDate ? <span>· {t('detail.expireLabel', { ngay: formatDate(info.expireDate), n: daysUntil(info.expireDate) })}</span> : null}
    </Space>
  ) : null;

  const tabs = detail
    ? [
        { key: 'info', label: t('detail.tab.info'), children: <TenantInfoTab info={detail.info} /> },
        {
          key: 'connection',
          label: t('detail.tab.connection'),
          children: isFailed ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('detail.notProvisioned')} />
          ) : (
            <TenantConnectionTab tenantId={tenantId} connection={detail.connection} />
          ),
        },
        {
          key: 'subscriptions',
          label: t('detail.tab.subscriptions'),
          children: (
            <Flex vertical gap={token.margin}>
              <Flex justify="flex-end">
                <Button onClick={() => navigate(pathOf('SCR-16', { tenantId }))}>{t('detail.allSubscriptions')}</Button>
              </Flex>
              <SubscriptionTable tenantId={tenantId} subscriptions={detail.subscriptions} />
            </Flex>
          ),
        },
        {
          key: 'invoices',
          label: t('detail.tab.invoices'),
          children: <TenantInvoicesTab tenantId={tenantId} invoices={detail.invoices} />,
        },
        {
          key: 'usage',
          label: t('detail.tab.usage'),
          children: isFailed ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('detail.notProvisioned')} />
          ) : (
            <TenantUsageTab tenantId={tenantId} />
          ),
        },
      ]
    : [];

  return (
    <PageContainer>
      <PageHeader
        title={
          info ? (
            <Space>
              <span data-shared-target="">{info.tenantName}</span>
              <StatusTag tone={TENANT_STATUS_TONE[info.status]}>{t(`tenantStatus.${info.status}`)}</StatusTag>
            </Space>
          ) : (
            t('common:screens.SCR-15')
          )
        }
        description={subtitle}
        breadcrumb={[{ title: t('common:screens.SCR-13') }, { title: info?.tenantName ?? t('common:screens.SCR-15') }]}
        extra={
          detail ? (
            <TenantHeaderActions
              detail={detail}
              onStatus={setStatusAction}
              onRetry={() => setRetryOpen(true)}
              onDeleteData={() => setDeleteOpen(true)}
            />
          ) : null
        }
      />
      <QueryStateView isLoading={tenant.isLoading} error={tenant.error} notFound={parsedId === null} onRetry={() => void tenant.refetch()}>
        <Flex vertical gap={token.marginLG}>
          {isFailed ? (
            <Alert
              type="error"
              showIcon
              message={<MessageText code="MSG-64" params={{ tenBuoc: failedStepLabel, lyDoCuThe: failure.reason }} />}
              action={
                <Button danger onClick={() => setRetryOpen(true)}>
                  {t('tenantActions.retry')}
                </Button>
              }
            />
          ) : null}
          <SectionCard>
            <Tabs items={tabs} activeKey={activeTab} onChange={(key) => setSearchParams({ tab: key }, { replace: true })} />
          </SectionCard>
        </Flex>
      </QueryStateView>

      <TenantStatusModal tenant={statusAction ? target : null} action={statusAction ?? 'SUSPENDED'} onClose={() => setStatusAction(null)} />
      <ProvisionRetryModal tenant={retryOpen ? target : null} onClose={() => setRetryOpen(false)} />
      {detail ? (
        <DeleteTenantDataModal tenant={deleteOpen ? target : null} summary={detail.dataSummary} onClose={() => setDeleteOpen(false)} />
      ) : null}
    </PageContainer>
  );
}
