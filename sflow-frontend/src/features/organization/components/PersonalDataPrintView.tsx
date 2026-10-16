/**
 * Mẫu in dữ liệu cá nhân của một nhân viên — dựng ngoài vùng nhìn thấy để chụp thành PDF ở popup xuất dữ liệu cá nhân.
 * Dùng màu, cỡ chữ cố định (không theo màu doanh nghiệp) để tệp in giống nhau ở mọi doanh nghiệp.
 */
import { useTranslation } from 'react-i18next';

import { formatDate, formatDateTime } from '@/utils/format/dateTime';

import type { PersonalData } from '../types/user';

/** Bề rộng mẫu in, điểm ảnh — gần tỷ lệ khổ A4 dọc. */
export const PERSONAL_PRINT_WIDTH_PX = 794;

const TEXT_COLOR = '#0F172A';
const MUTED_COLOR = '#64748B';
const BORDER_COLOR = '#E2E8F0';

/** Một hàng "nhãn — giá trị" của mẫu in. */
function Row({ label, value }: { label: string; value: string }) {
  return (
    <tr>
      <td style={{ padding: '6px 8px', color: MUTED_COLOR, width: '35%', borderBottom: `1px solid ${BORDER_COLOR}` }}>{label}</td>
      <td style={{ padding: '6px 8px', borderBottom: `1px solid ${BORDER_COLOR}` }}>{value}</td>
    </tr>
  );
}

/** Mẫu in dữ liệu cá nhân. */
export function PersonalDataPrintView({ data }: { data: PersonalData }) {
  const { t } = useTranslation('c_org');
  const empty = '—';
  const genderText = data.identity.gender ? t(`users.gender.${data.identity.gender}`) : empty;
  return (
    <div style={{ background: '#FFFFFF', color: TEXT_COLOR, padding: 48, fontFamily: 'Inter, Arial, sans-serif', fontSize: 14 }}>
      <h1 style={{ fontSize: 22, margin: '0 0 4px' }}>{t('personalData.printTitle')}</h1>
      <p style={{ color: MUTED_COLOR, margin: '0 0 24px' }}>{t('personalData.printExportedAt', { time: formatDateTime(data.exportedAt) })}</p>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <tbody>
          <Row label={t('users.username')} value={data.identity.username} />
          <Row label={t('users.fullName')} value={data.identity.fullName} />
          <Row label={t('users.genderLabel')} value={genderText} />
          <Row label={t('users.dob')} value={data.identity.dob ? formatDate(data.identity.dob) : empty} />
          <Row label={t('users.email')} value={data.contact.email} />
          <Row label={t('users.phone')} value={data.contact.phone ?? empty} />
          <Row label={t('users.department')} value={data.organization.departmentName ?? empty} />
          <Row label={t('users.position')} value={data.organization.positionName ?? empty} />
          <Row label={t('users.roles')} value={data.roles.join(', ') || empty} />
          <Row label={t('personalData.ticketCount')} value={String(data.tickets.length)} />
          <Row label={t('personalData.stepCount')} value={String(data.processedStepCount)} />
        </tbody>
      </table>
    </div>
  );
}
