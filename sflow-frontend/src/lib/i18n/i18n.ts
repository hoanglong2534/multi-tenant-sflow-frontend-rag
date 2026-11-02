/**
 * Khởi tạo react-i18next: 10 không gian tên — `common` và 9 tệp theo từng nhóm chức năng (a_platform … i_assistant).
 * Tiếng Việt (mặc định) gộp sẵn vào bản dựng để màn đầu hiện ngay; tiếng Anh tách thành khối riêng, chỉ tải khi có người
 * chọn — gói tải đầu nhẹ đi gần một nửa phần bản dịch.
 *
 * Ngôn ngữ lấy từ đâu: người dùng doanh nghiệp → ngôn ngữ lưu trong hồ sơ; quản trị viên nền tảng và người chưa
 * đăng nhập → lựa chọn lưu ở trình duyệt; mặc định tiếng Việt.
 */
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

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

/** Tên các không gian tên dịch — mỗi tên ứng với một tệp JSON trong `locales/vi` và `locales/en`. */
const NAMESPACES = [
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

/** Ngôn ngữ mặc định khi chưa có lựa chọn nào. */
export const DEFAULT_LANGUAGE: Language = 'vi';

/** Bản dịch tiếng Việt, theo không gian tên — gộp sẵn vào bản dựng. */
const resources = {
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
} as const;

/**
 * Bộ nạp lười các tệp dịch của ngôn ngữ khác tiếng Việt, khoá là đường dẫn tệp (ví dụ `/src/locales/en/common.json`).
 * Vite tách mỗi tệp thành một khối riêng và chỉ tải khi hàm được gọi.
 */
const LAZY_BUNDLES = import.meta.glob<Record<string, unknown>>('/src/locales/en/*.json', { import: 'default' });

/** Ngôn ngữ đang tải dở — gọi lại cùng ngôn ngữ thì chờ chung một lần tải. */
const pendingLoads = new Map<Language, Promise<void>>();

/** Đọc tên không gian tên từ đường dẫn tệp dịch: `/src/locales/en/c_org.json` → `c_org`. */
function namespaceOfPath(path: string): string {
  const fileName = path.split('/').pop() ?? '';
  return fileName.replace(/\.json$/, '');
}

async function fetchBundles(language: Language): Promise<void> {
  const prefix = `/src/locales/${language}/`;
  const entries = Object.entries(LAZY_BUNDLES).filter(([path]) => path.startsWith(prefix));
  if (entries.length !== NAMESPACES.length) {
    throw new Error(`Ngôn ngữ "${language}" có ${entries.length} tệp dịch, cần đủ ${NAMESPACES.length}`);
  }
  const bundles = await Promise.all(entries.map(async ([path, load]) => ({ namespace: namespaceOfPath(path), data: await load() })));
  for (const { namespace, data } of bundles) {
    i18next.addResourceBundle(language, namespace, data, true, true);
  }
}

/**
 * Bảo đảm bản dịch của `language` đã nạp xong trước khi đổi sang ngôn ngữ đó. Tiếng Việt có sẵn nên trả ngay.
 * Lỗi mạng khi tải khối dịch thì ném lỗi — người gọi quyết định giữ ngôn ngữ cũ hay báo lỗi.
 */
export function loadLanguage(language: Language): Promise<void> {
  if (i18next.hasResourceBundle(language, 'common')) return Promise.resolve();
  const pending = pendingLoads.get(language);
  if (pending) return pending;
  const load = fetchBundles(language).finally(() => pendingLoads.delete(language));
  pendingLoads.set(language, load);
  return load;
}

void i18next.use(initReactI18next).init({
  resources,
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  supportedLngs: ['vi', 'en'],
  ns: NAMESPACES,
  defaultNS: 'common',
  // React tự thoát chuỗi khi hiển thị — không thoát hai lần. KHÔNG có chỗ nào chèn HTML thô.
  interpolation: { escapeValue: false },
  returnNull: false,
  initImmediate: false,
});

/** Thực thể i18next đã khởi tạo, dùng chung toàn ứng dụng. */
export const i18n = i18next;

/** Ngôn ngữ đang dùng — bộ chặn yêu cầu gửi giá trị này trong `Accept-Language` để máy chủ trả câu báo đúng ngôn ngữ. */
export function currentLanguage(): Language {
  const lng = i18next.resolvedLanguage ?? i18next.language;
  return isLanguage(lng) ? lng : DEFAULT_LANGUAGE;
}
