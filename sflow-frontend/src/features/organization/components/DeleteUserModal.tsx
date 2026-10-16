/**
 * Popup xoá mềm một nhân viên (nghỉ việc): nêu rõ tài khoản không đăng nhập được, không còn trong danh sách nhưng mọi đơn và
 * nhật ký cũ vẫn hiện đúng tên; kèm thống kê đơn đã gửi, bước đã xử lý, việc đang giữ. Cần lý do. Không xoá được quản trị
 * viên cuối cùng hay người đang làm trưởng đơn vị — máy chủ chặn, câu báo hiện ngay trong popup.
 */
import { Trans, useTranslation } from 'react-i18next';

import { useNotify } from '@/components/feedback/useNotify';
import { ReasonModal } from '@/components/modal/ReasonModal';

import { useDeleteUser } from '../api/userQueries';
import type { UserTicketStats } from '../types/user';

/** Người bị xoá. */
export interface DeleteUserTarget {
  /** Khoá người dùng. */
  id: number;
  /** Họ và tên. */
  fullName: string;
  /** Thống kê đơn từ của người này. */
  ticketStats: UserTicketStats;
}

/** Props của `DeleteUserModal`. */
interface DeleteUserModalProps {
  /** Người bị xoá; `null` = popup đóng. */
  target: DeleteUserTarget | null;
  /** Gọi khi popup đóng mà không xoá. */
  onClose: () => void;
  /** Gọi sau khi xoá xong — trang thường quay về danh sách nhân viên. */
  onDeleted: () => void;
}

/** Popup xoá mềm nhân viên. */
export function DeleteUserModal({ target, onClose, onDeleted }: DeleteUserModalProps) {
  const { t } = useTranslation('c_org');
  const notify = useNotify();
  const deleteUser = useDeleteUser();

  const close = () => {
    deleteUser.reset();
    onClose();
  };

  const description = target ? (
    <>
      <Trans t={t} i18nKey="userModals.deleteBody" values={{ name: target.fullName }} components={{ b: <b /> }} />
      <p style={{ marginBottom: 0 }}>
        {t('userModals.deleteStats', {
          submitted: target.ticketStats.submitted,
          processed: target.ticketStats.processed,
          pending: target.ticketStats.pending,
        })}
      </p>
    </>
  ) : null;

  return (
    <ReasonModal
      open={target !== null}
      title={t('userModals.deleteTitle')}
      description={description}
      danger
      reason="required"
      confirmLabel={t('userModals.deleteConfirm')}
      loading={deleteUser.isPending}
      error={deleteUser.error}
      onCancel={close}
      onConfirm={({ reason }) => {
        if (!target) return;
        deleteUser
          .mutateAsync({ id: target.id, reason })
          .then(() => {
            notify.show({ code: 'MSG-03', params: { tenDoiTuong: t('userModals.deletedName', { name: target.fullName }) } });
            deleteUser.reset();
            onDeleted();
          })
          // Lỗi đã hiện ngay trong popup qua `error`
          .catch(() => undefined);
      }}
    />
  );
}
