/**
 * Popup khoá hoặc mở khoá tài khoản nhân viên. Khoá cần lý do, nêu rõ người bị khoá không đăng nhập được nhưng đơn cũ và
 * nhật ký vẫn tra cứu được; mở khoá lý do tuỳ chọn. Dùng ở danh sách và hồ sơ nhân viên.
 */
import { Trans, useTranslation } from 'react-i18next';

import { ReasonModal } from '@/components/modal/ReasonModal';
import type { UserStatus } from '@/types/enums';

import { useChangeUserStatus } from '../api/userQueries';

/** Người được khoá hoặc mở khoá. */
export interface LockTarget {
  /** Khoá người dùng. */
  id: number;
  /** Họ và tên. */
  fullName: string;
  /** Trạng thái hiện tại — đang hoạt động thì khoá, đang bị khoá thì mở khoá. */
  status: UserStatus;
  /** Số việc đang chờ người này xử lý — chỉ nhắc khi lớn hơn 0. */
  pendingCount?: number;
}

/** Props của `LockUserModal`. */
interface LockUserModalProps {
  /** Người được khoá hoặc mở khoá; `null` = popup đóng. */
  target: LockTarget | null;
  /** Gọi khi popup đóng (huỷ hoặc xong). */
  onClose: () => void;
}

/** Popup khoá hoặc mở khoá tài khoản. */
export function LockUserModal({ target, onClose }: LockUserModalProps) {
  const { t } = useTranslation('c_org');
  const changeStatus = useChangeUserStatus();
  const isLocking = target?.status !== 'LOCKED';
  const pendingCount = target?.pendingCount ?? 0;

  const description = target ? (
    <>
      <Trans t={t} i18nKey={isLocking ? 'userModals.lockBody' : 'userModals.unlockBody'} values={{ name: target.fullName }} components={{ b: <b /> }} />
      {isLocking && pendingCount > 0 ? <p style={{ marginBottom: 0 }}>{t('userModals.lockPending', { n: pendingCount })}</p> : null}
    </>
  ) : null;

  const close = () => {
    changeStatus.reset();
    onClose();
  };

  return (
    <ReasonModal
      open={target !== null}
      title={isLocking ? t('userModals.lockTitle') : t('userModals.unlockTitle')}
      description={description}
      danger={isLocking}
      reason={isLocking ? 'required' : 'optional'}
      confirmLabel={isLocking ? t('userModals.lockConfirm') : t('userModals.unlockConfirm')}
      loading={changeStatus.isPending}
      error={changeStatus.error}
      onCancel={close}
      onConfirm={({ reason }) => {
        if (!target) return;
        const input = { targetStatus: isLocking ? ('LOCKED' as const) : ('ACTIVE' as const), reason: reason || null };
        changeStatus
          .mutateAsync({ id: target.id, input })
          .then(close)
          // Lỗi đã hiện ngay trong popup qua `error`
          .catch(() => undefined);
      }}
    />
  );
}
