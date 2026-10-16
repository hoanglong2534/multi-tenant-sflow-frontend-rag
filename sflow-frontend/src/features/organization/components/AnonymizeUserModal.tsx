/**
 * Popup ẩn danh dữ liệu cá nhân của một nhân viên — thao tác KHÔNG hoàn tác được: bảng hai cột nêu rõ cái gì bị xoá trắng
 * (họ tên, thư, điện thoại, ảnh, ngày sinh) và cái gì giữ nguyên (nhật ký phê duyệt, đơn đã gửi, bước đã xử lý). Phải gõ lại
 * đúng họ tên và nêu lý do. Không ẩn danh được quản trị viên cuối cùng hay người đang làm trưởng đơn vị.
 */
import { Flex, Typography } from 'antd';
import { Trans, useTranslation } from 'react-i18next';

import { ReasonModal } from '@/components/modal/ReasonModal';

import { useAnonymizeUser } from '../api/userQueries';
import type { UserTicketStats } from '../types/user';

/** Người bị ẩn danh. */
export interface AnonymizeTarget {
  /** Khoá người dùng. */
  id: number;
  /** Họ và tên hiện tại — phải gõ lại đúng để xác nhận. */
  fullName: string;
  /** Thống kê đơn từ của người này. */
  ticketStats: UserTicketStats;
}

/** Props của `AnonymizeUserModal`. */
interface AnonymizeUserModalProps {
  /** Người bị ẩn danh; `null` = popup đóng. */
  target: AnonymizeTarget | null;
  /** Gọi khi popup đóng (huỷ hoặc xong). */
  onClose: () => void;
}

/** Hai cột "sẽ xoá trắng" và "sẽ giữ nguyên". */
function LoseKeepTable({ stats }: { stats: UserTicketStats }) {
  const { t } = useTranslation('c_org');
  return (
    <Flex gap="large" wrap style={{ marginTop: 8 }}>
      <Flex vertical style={{ flex: '1 1 200px' }}>
        <Typography.Text strong>{t('userModals.anonymizeLose')}</Typography.Text>
        <Typography.Text>{t('userModals.anonymizeLoseList')}</Typography.Text>
      </Flex>
      <Flex vertical style={{ flex: '1 1 200px' }}>
        <Typography.Text strong>{t('userModals.anonymizeKeep')}</Typography.Text>
        <Typography.Text>{t('userModals.anonymizeKeepList', { logs: stats.processed, tickets: stats.submitted })}</Typography.Text>
      </Flex>
    </Flex>
  );
}

/** Popup ẩn danh dữ liệu cá nhân. */
export function AnonymizeUserModal({ target, onClose }: AnonymizeUserModalProps) {
  const { t } = useTranslation('c_org');
  const anonymize = useAnonymizeUser();

  const close = () => {
    anonymize.reset();
    onClose();
  };

  const description = target ? (
    <>
      <Trans t={t} i18nKey="userModals.anonymizeBody" values={{ name: target.fullName }} components={{ b: <b /> }} />
      <LoseKeepTable stats={target.ticketStats} />
    </>
  ) : null;

  return (
    <ReasonModal
      open={target !== null}
      title={t('userModals.anonymizeTitle')}
      description={description}
      danger
      reason="required"
      reasonLabel={t('userModals.anonymizeReason')}
      confirmCode={target?.fullName}
      confirmCodeLabel={t('userModals.anonymizeRetype', { name: target?.fullName ?? '' })}
      confirmLabel={t('userModals.anonymizeConfirm')}
      loading={anonymize.isPending}
      error={anonymize.error}
      onCancel={close}
      onConfirm={({ reason, confirmCode }) => {
        if (!target) return;
        anonymize
          .mutateAsync({ id: target.id, input: { confirmFullName: confirmCode, reason } })
          .then(close)
          // Lỗi đã hiện ngay trong popup qua `error`
          .catch(() => undefined);
      }}
    />
  );
}
