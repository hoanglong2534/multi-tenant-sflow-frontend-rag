/**
 * Hộp "Chính sách bảo mật" mở từ chân trang giới thiệu: nói ngắn thông tin form tư vấn thu những gì, dùng làm gì, giữ bao lâu
 * và cách yêu cầu xoá. Nội dung là bản nháp, chờ nhà cung cấp duyệt.
 */
import { Modal } from 'antd';
import { useTranslation } from 'react-i18next';

/** Khoá dịch các đoạn của chính sách, theo thứ tự hiện. */
const SECTIONS = ['collect', 'use', 'keep', 'rights'] as const;

/** Props của `PrivacyModal`. */
interface PrivacyModalProps {
  /** `true` = hộp đang mở. */
  open: boolean;
  /** Đóng hộp. */
  onClose: () => void;
}

/** Hộp chính sách bảo mật. */
export function PrivacyModal({ open, onClose }: PrivacyModalProps) {
  const { t } = useTranslation('a_platform');
  return (
    <Modal open={open} onCancel={onClose} onOk={onClose} okText={t('landing.privacy.close')} cancelButtonProps={{ style: { display: 'none' } }} title={t('landing.privacy.title')}>
      <p className="sl-muted">{t('landing.privacy.draftNote')}</p>
      {SECTIONS.map((key) => (
        <section key={key} className="sl-privacy-block">
          <h4>{t(`landing.privacy.${key}Title`)}</h4>
          <p>{t(`landing.privacy.${key}Body`, { email: t('landing.contactInfo.email') })}</p>
        </section>
      ))}
    </Modal>
  );
}
