/**
 * Phần "Đăng ký tư vấn" trên trang giới thiệu: bên trái là form, bên phải là thông tin liên hệ, cam kết phản hồi trong một ngày
 * làm việc và ba việc sẽ diễn ra sau khi gửi. Form do trang giữ để bảng giá điền sẵn gói khách chọn.
 */
import { ClockCircleOutlined, MailOutlined, PhoneOutlined } from '@ant-design/icons';
import type { FormInstance } from 'antd';
import { useTranslation } from 'react-i18next';

import { ContactRequestForm, type ContactFormValues } from './ContactRequestForm';
import { LandingSection } from './LandingSection';

/** Khoá dịch ba việc sẽ diễn ra sau khi gửi. */
const NEXT_STEPS = ['s1', 's2', 's3'] as const;

/** Props của `ContactSection`. */
interface ContactSectionProps {
  /** Mã neo của phần. */
  id: string;
  /** Đối tượng form do trang giữ. */
  form: FormInstance<ContactFormValues>;
}

/** Phần đăng ký tư vấn. */
export function ContactSection({ id, form }: ContactSectionProps) {
  const { t } = useTranslation('a_platform');
  return (
    <LandingSection id={id} title={t('landing.contactTitle')} subtitle={t('landing.contactSubtitle')} tone="accent">
      <div className="sl-contact">
        <div className="sl-card sl-contact-form">
          <ContactRequestForm form={form} />
        </div>
        <aside className="sl-card sl-contact-info" aria-label={t('landing.contact.infoTitle')}>
          <div className="sl-promise">
            <ClockCircleOutlined aria-hidden />
            <div>
              <strong>{t('landing.contact.promiseTitle')}</strong>
              <p className="sl-muted">{t('landing.contact.promiseBody')}</p>
            </div>
          </div>
          <h3>{t('landing.contact.nextTitle')}</h3>
          <ol className="sl-next-steps">
            {NEXT_STEPS.map((key) => (
              <li key={key}>{t(`landing.contact.next.${key}`)}</li>
            ))}
          </ol>
          <h3>{t('landing.contact.infoTitle')}</h3>
          <ul className="sl-contact-lines">
            <li>
              <MailOutlined aria-hidden /> <a href={`mailto:${t('landing.contactInfo.email')}`}>{t('landing.contactInfo.email')}</a>
            </li>
            <li>
              <PhoneOutlined aria-hidden /> {t('landing.contactInfo.phone')}
            </li>
          </ul>
        </aside>
      </div>
    </LandingSection>
  );
}
