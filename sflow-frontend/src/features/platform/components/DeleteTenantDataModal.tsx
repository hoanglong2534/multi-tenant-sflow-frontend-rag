/**
 * Popup Xoá dữ liệu doanh nghiệp đã chấm dứt.
 * Chỉ mở được khi doanh nghiệp `TERMINATED` và đã qua 90 ngày kể từ lúc chấm dứt (nút ở chi tiết doanh nghiệp bị khoá trước
 * đó). Cảnh báo nền đỏ, hai bước xác nhận: bước 1 liệt kê những gì sẽ mất, bước 2 gõ lại mã doanh nghiệp + lý do 5–500 ký tự.
 * Kết quả: CSDL của doanh nghiệp bị xoá, dòng doanh nghiệp ở Master giữ lại, nhật ký `DATA_DELETE` không bao giờ bị dọn.
 */
import { Flex, Typography } from 'antd';
import { Trans, useTranslation } from 'react-i18next';

import { useNotify } from '@/components/feedback/useNotify';
import { ReasonModal } from '@/components/modal/ReasonModal';

import { useDeleteTenantData } from '../api/platformQueries';
import type { TenantDataSummary } from '../types/tenant';

import type { TenantStatusTarget } from './TenantStatusModal';

/** Props của `DeleteTenantDataModal`. */
interface DeleteTenantDataModalProps {
  /** Tenant cần xoá dữ liệu; `null` = đóng popup. */
  tenant: TenantStatusTarget | null;
  /**
   * Số liệu những gì sẽ mất. Nội dung popup được tính cả khi popup đang đóng, nên máy chủ thiếu khối này thì hiện "—"
   * thay vì làm sập trang chi tiết.
   */
  summary: TenantDataSummary | undefined;
  /** Đóng popup. */
  onClose: () => void;
}

/** Popup hai bước xoá vùng dữ liệu của tenant đã chấm dứt. */
export function DeleteTenantDataModal({ tenant, summary, onClose }: DeleteTenantDataModalProps) {
  const { t } = useTranslation('a_platform');
  const notify = useNotify();
  const deleteData = useDeleteTenantData(tenant?.id ?? 0);

  const close = () => {
    deleteData.reset();
    onClose();
  };

  return (
    <ReasonModal
      open={tenant !== null}
      title={t('deleteData.title')}
      danger
      twoStep
      description={
        <Flex vertical>
          <Trans ns="a_platform" i18nKey="deleteData.body" values={{ ten: tenant?.tenantName ?? '' }} components={{ b: <strong /> }} />
          <Typography.Text strong>
            {t('deleteData.loss', { users: summary?.userCount ?? '—', tickets: summary?.ticketCount ?? '—', documents: summary?.documentCount ?? '—' })}
          </Typography.Text>
        </Flex>
      }
      reason="required"
      confirmCode={tenant?.tenantCode}
      confirmLabel={t('deleteData.confirm')}
      loading={deleteData.isPending}
      error={deleteData.error}
      onCancel={close}
      onConfirm={({ reason, confirmCode }) =>
        deleteData.mutate(
          { reason, confirmCode },
          {
            onSuccess: () => {
              notify.show({ code: 'MSG-03', params: { tenDoiTuong: t('deleteData.objectName', { ten: tenant?.tenantName ?? '' }) } });
              close();
            },
          },
        )
      }
    />
  );
}
