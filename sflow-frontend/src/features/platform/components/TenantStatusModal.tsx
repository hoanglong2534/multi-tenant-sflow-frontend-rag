/**
 * SCR-15-M1 · Đổi trạng thái vòng đời doanh nghiệp · FR-03 · BR-07, BR-11 · EP-03-16
 * Mở từ SCR-13 và SCR-15. Ba biến thể:
 * - Tạm khoá: lý do bắt buộc — người dùng không đăng nhập được (MSG-13), dữ liệu giữ nguyên, mở khoá lúc nào cũng được.
 * - Mở khoá: lý do tuỳ chọn — người dùng đăng nhập lại được ngay.
 * - Chấm dứt (nền đỏ): lý do bắt buộc + gõ lại mã — mất quyền truy cập vĩnh viễn, dữ liệu giữ tối thiểu 90 ngày.
 */
import { Trans, useTranslation } from 'react-i18next';

import { ReasonModal } from '@/components/modal/ReasonModal';

import { useChangeTenantStatus } from '../api/platformQueries';

/** Thao tác đổi trạng thái — trùng trạng thái đích của EP-03-16. */
export type TenantStatusAction = 'SUSPENDED' | 'ACTIVE' | 'TERMINATED';

/** Tenant cần đổi trạng thái. */
export interface TenantStatusTarget {
  /** Khoá tenant. */
  id: number;
  /** Mã tenant — dùng cho ô gõ lại khi chấm dứt. */
  tenantCode: string;
  /** Tên pháp lý. */
  tenantName: string;
}

/** Props của `TenantStatusModal`. */
interface TenantStatusModalProps {
  /** Tenant đang thao tác; `null` = đóng popup. */
  tenant: TenantStatusTarget | null;
  /** Biến thể. */
  action: TenantStatusAction;
  /** Đóng popup (huỷ hoặc xong). */
  onClose: () => void;
}

/** Khoá i18n theo biến thể. */
const VARIANT_KEY: Record<TenantStatusAction, 'suspend' | 'resume' | 'terminate'> = {
  SUSPENDED: 'suspend',
  ACTIVE: 'resume',
  TERMINATED: 'terminate',
};

/** Popup tạm khoá / mở khoá / chấm dứt một tenant. */
export function TenantStatusModal({ tenant, action, onClose }: TenantStatusModalProps) {
  const { t } = useTranslation('a_platform');
  const change = useChangeTenantStatus(tenant?.id ?? 0);
  const variant = VARIANT_KEY[action];
  const isTerminate = action === 'TERMINATED';

  const close = () => {
    change.reset();
    onClose();
  };

  return (
    <ReasonModal
      open={tenant !== null}
      title={t(`statusModal.${variant}.title`)}
      description={
        <Trans
          ns="a_platform"
          i18nKey={`statusModal.${variant}.body`}
          values={{ ten: tenant?.tenantName ?? '' }}
          components={{ b: <strong /> }}
        />
      }
      danger={isTerminate}
      reason={action === 'ACTIVE' ? 'optional' : 'required'}
      confirmCode={isTerminate ? tenant?.tenantCode : undefined}
      confirmLabel={t(`statusModal.${variant}.confirm`)}
      loading={change.isPending}
      error={change.error}
      onCancel={close}
      onConfirm={({ reason, confirmCode }) =>
        change.mutate(
          { targetStatus: action, reason: reason || undefined, confirmCode: isTerminate ? confirmCode : undefined },
          { onSuccess: close },
        )
      }
    />
  );
}
