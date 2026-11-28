/**
 * Hộp thu hồi một mẫu đơn đang dùng: nêu số đơn đang chạy theo mẫu, bấm xác nhận thì mẫu thôi nhận đơn mới.
 */
import { useTranslation } from 'react-i18next';

import { ReasonModal } from '@/components/modal/ReasonModal';

import { useArchiveForm } from '../api/formQueries';
import type { FormRow } from '../types/form';

/** Hộp thu hồi mẫu đơn đang dùng: lý do tuỳ chọn, nói rõ đơn đang chạy vẫn chạy tiếp. */
export function ArchiveFormModal({ row, onClose }: { row: FormRow | null; onClose: () => void }) {
  const { t } = useTranslation('d_form');
  const archive = useArchiveForm();
  const close = () => {
    archive.reset();
    onClose();
  };
  return (
    <ReasonModal
      open={row !== null}
      title={t('archive.title', { name: row?.formName ?? '' })}
      description={t('archive.body', { name: row?.formName ?? '', n: row?.runningTicketCount ?? 0 })}
      reason="optional"
      reasonLabel={t('archive.reason')}
      confirmLabel={t('archive.submit')}
      danger
      loading={archive.isPending}
      error={archive.error}
      onConfirm={({ reason }) => {
        if (!row?.publishedId) return;
        archive.mutate({ id: row.publishedId, reason: reason || null }, { onSuccess: close });
      }}
      onCancel={close}
    />
  );
}
