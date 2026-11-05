/**
 * Xoá dữ liệu doanh nghiệp bấm từ trang Danh sách doanh nghiệp. Dòng danh sách không có ngày chấm dứt, nên trước hết tải chi
 * tiết doanh nghiệp: chưa đủ 90 ngày kể từ lúc chấm dứt thì hộp báo ngày sớm nhất được xoá; đủ thì mở popup xoá hai bước như
 * ở trang chi tiết. Quyền xoá thật vẫn do máy chủ kiểm.
 */
import { Alert, Button, Modal } from 'antd';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { formatDate } from '@/utils/format/dateTime';

import { useTenant } from '../api/platformQueries';
import { DeleteTenantDataModal } from './DeleteTenantDataModal';
import { earliestDeletionDate } from './TenantInfoTab';
import type { TenantStatusTarget } from './TenantStatusModal';

/** Props của `TenantDataDeletionFromList`. */
interface TenantDataDeletionFromListProps {
  /** Doanh nghiệp cần xoá dữ liệu; `null` = đóng. */
  tenant: TenantStatusTarget | null;
  /** Đóng hộp. */
  onClose: () => void;
}

/** Hộp xoá dữ liệu mở từ một dòng của danh sách doanh nghiệp. */
export function TenantDataDeletionFromList({ tenant, onClose }: TenantDataDeletionFromListProps) {
  const { t } = useTranslation('a_platform');
  const detail = useTenant(tenant?.id ?? null);

  if (!tenant) return null;

  const terminatedAt = detail.data?.info.terminatedAt ?? null;
  const deletableFrom = terminatedAt ? earliestDeletionDate(terminatedAt) : null;
  const canDeleteNow = deletableFrom !== null && new Date().toISOString() >= deletableFrom;

  if (detail.data && canDeleteNow) {
    return <DeleteTenantDataModal tenant={tenant} summary={detail.data.dataSummary} onClose={onClose} />;
  }

  return (
    <Modal
      open
      title={t('tenantActions.deleteData')}
      onCancel={onClose}
      footer={<Button onClick={onClose}>{t('common:action.close')}</Button>}
      destroyOnHidden
    >
      <QueryStateView isLoading={detail.isLoading} error={detail.error} onRetry={() => void detail.refetch()}>
        <Alert
          type="warning"
          showIcon
          message={
            terminatedAt && deletableFrom ? (
              <MessageText code="MSG-65" params={{ ngayChamDut: formatDate(terminatedAt), ngay: formatDate(deletableFrom) }} />
            ) : (
              t('tenants.deleteNotTerminated', { code: tenant.tenantCode })
            )
          }
        />
      </QueryStateView>
    </Modal>
  );
}
