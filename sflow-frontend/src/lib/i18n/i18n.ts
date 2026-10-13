/**
 * react-i18next — 10 không gian tên = `common` + 9 phân hệ A…I (TD-41, 11 §7.1, §10.8).
 * Tệp dịch gộp vào bản dựng để đổi ngôn ngữ không chờ mạng (NFR-26 — dưới 2 giây).
 *
 * Nguồn ngôn ngữ (BR-69): người dùng tenant → `users.language` từ EP-04-15; System Admin và người chưa
 * đăng nhập → lựa chọn lưu ở trình duyệt (07 EP-04-07; 02 SCR-01 mục d), mặc định `vi`.
 */
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

import enAPlatform from '@/locales/en/a_platform.json';
import enBAuth from '@/locales/en/b_auth.json';
import enCOrg from '@/locales/en/c_org.json';
import enCommon from '@/locales/en/common.json';
import enDForm from '@/locales/en/d_form.json';
import enEWorkflow from '@/locales/en/e_workflow.json';
import enFTicket from '@/locales/en/f_ticket.json';
import enGNotify from '@/locales/en/g_notify.json';
import enHReport from '@/locales/en/h_report.json';
import enIAssistant from '@/locales/en/i_assistant.json';
import viAPlatform from '@/locales/vi/a_platform.json';
import viBAuth from '@/locales/vi/b_auth.json';
import viCOrg from '@/locales/vi/c_org.json';
import viCommon from '@/locales/vi/common.json';
import viDForm from '@/locales/vi/d_form.json';
import viEWorkflow from '@/locales/vi/e_workflow.json';
import viFTicket from '@/locales/vi/f_ticket.json';
import viGNotify from '@/locales/vi/g_notify.json';
import viHReport from '@/locales/vi/h_report.json';
import viIAssistant from '@/locales/vi/i_assistant.json';
import { isLanguage, type Language } from '@/types/enums';

export const NAMESPACES = [
  'common',
  'a_platform',
  'b_auth',
  'c_org',
  'd_form',
  'e_workflow',
  'f_ticket',
  'g_notify',
  'h_report',
  'i_assistant',
] as const;
export type Namespace = (typeof NAMESPACES)[number];

export const DEFAULT_LANGUAGE: Language = 'vi';

export const resources = {
  vi: {
    common: viCommon,
    a_platform: viAPlatform,
    b_auth: viBAuth,
    c_org: viCOrg,
    d_form: viDForm,
    e_workflow: viEWorkflow,
    f_ticket: viFTicket,
    g_notify: viGNotify,
    h_report: viHReport,
    i_assistant: viIAssistant,
  },
  en: {
    common: enCommon,
    a_platform: enAPlatform,
    b_auth: enBAuth,
    c_org: enCOrg,
    d_form: enDForm,
    e_workflow: enEWorkflow,
    f_ticket: enFTicket,
    g_notify: enGNotify,
    h_report: enHReport,
    i_assistant: enIAssistant,
  },
} as const;

void i18next.use(initReactI18next).init({
  resources,
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  supportedLngs: ['vi', 'en'],
  ns: NAMESPACES,
  defaultNS: 'common',
  // React tự thoát chuỗi khi hiển thị — không thoát hai lần. KHÔNG có chỗ nào chèn HTML thô (NFR-19).
  interpolation: { escapeValue: false },
  returnNull: false,
  initImmediate: false,
});

export const i18n = i18next;

/** Ngôn ngữ đang dùng — bộ chặn yêu cầu gửi giá trị này trong `Accept-Language` (TD-14) */
export function currentLanguage(): Language {
  const lng = i18next.resolvedLanguage ?? i18next.language;
  return isLanguage(lng) ? lng : DEFAULT_LANGUAGE;
}
