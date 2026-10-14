/**
 * Hỏi trước khi rời biểu mẫu còn thay đổi chưa lưu — MSG-70 với ba nút: *Lưu và rời đi* · *Rời đi không lưu* · *Ở lại*
 * (02 §15). Dùng ở nút Huỷ của các biểu mẫu cấu hình (SCR-12 và các lô sau).
 */
import { Button, Flex, Modal, theme } from 'antd';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';

/** Props của `UnsavedChangesDialog`. */
interface UnsavedChangesDialogProps {
  /** Đang mở. */
  open: boolean;
  /** Đang lưu (sau khi bấm *Lưu và rời đi*). */
  saving?: boolean;
  /** Bấm *Lưu và rời đi*. */
  onSaveAndLeave: () => void;
  /** Bấm *Rời đi không lưu*. */
  onLeave: () => void;
  /** Bấm *Ở lại* hoặc đóng popup. */
  onStay: () => void;
}

/** Popup MSG-70 hỏi lưu, bỏ hay ở lại khi còn thay đổi chưa lưu. */
export function UnsavedChangesDialog({ open, saving, onSaveAndLeave, onLeave, onStay }: UnsavedChangesDialogProps) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  return (
    <Modal
      open={open}
      onCancel={onStay}
      title={t('unsaved.title')}
      footer={
        <Flex justify="flex-end" gap={token.marginSM} wrap>
          <Button onClick={onStay}>{t('unsaved.stay')}</Button>
          <Button danger onClick={onLeave}>
            {t('unsaved.leave')}
          </Button>
          <Button type="primary" loading={saving} onClick={onSaveAndLeave}>
            {t('unsaved.saveAndLeave')}
          </Button>
        </Flex>
      }
    >
      <MessageText code="MSG-70" />
    </Modal>
  );
}
