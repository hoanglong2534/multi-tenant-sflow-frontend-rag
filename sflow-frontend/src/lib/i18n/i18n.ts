/**
 * Khởi tạo react-i18next: 10 không gian tên — `common` và 9 tệp theo từng nhóm chức năng (a_platform … i_assistant).
 * Chỉ ba tệp tiếng Việt mà khung trang và màn đăng nhập cần (`common`, `b_auth`, `g_notify`) gộp sẵn vào bản dựng;
 * bảy tệp còn lại và toàn bộ tiếng Anh tách thành khối riêng, tải cùng lúc với mã của trang cần tới chúng.
 *
 * Ngôn ngữ lấy từ đâu: người dùng doanh nghiệp → ngôn ngữ lưu trong hồ sơ; quản trị viên nền tảng và người chưa
 * đăng nhập → lựa chọn lưu ở trình duyệt; mặc định tiếng Việt.
 */
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

import viBAuth from '@/locales/vi/b_auth.json';
import viCommon from '@/locales/vi/common.json';
import viGNotify from '@/locales/vi/g_notify.json';
import { isLanguage, type Language } from '@/types/enums';
import { PACKAGE_NAME_FORMAT, packageNameWithWord } from '@/utils/text/packageName';

/** Không gian tên nạp sẵn: chữ dùng chung, màn đăng nhập và chuông thông báo trên khung trang. */
const EAGER_NAMESPACES = ['common', 'b_auth', 'g_notify'] as const;

/** Không gian tên của từng nhóm chức năng — chỉ tải khi mở trang thuộc nhóm đó. */
export type LazyNamespace = 'a_platform' | 'c_org' | 'd_form' | 'e_workflow' | 'f_ticket' | 'h_report' | 'i_assistant';

/** Ngôn ngữ mặc định khi chưa có lựa chọn nào; cũng là ngôn ngữ dự phòng khi thiếu một câu dịch. */
export const DEFAULT_LANGUAGE: Language = 'vi';

/** Bản dịch tiếng Việt gộp sẵn vào bản dựng, theo không gian tên. */
const resources = {
  vi: {
    common: viCommon,
    b_auth: viBAuth,
    g_notify: viGNotify,
  },
} as const;

/**
 * Bộ nạp lười các tệp dịch, khoá là đường dẫn tệp (ví dụ `/src/locales/en/common.json`).
 * Vite tách mỗi tệp thành một khối riêng và chỉ tải khi hàm được gọi. Ba tệp tiếng Việt đã gộp sẵn thì loại ra.
 */
const LAZY_BUNDLES = import.meta.glob<Record<string, unknown>>(
  ['/src/locales/*/*.json', '!/src/locales/vi/common.json', '!/src/locales/vi/b_auth.json', '!/src/locales/vi/g_notify.json'],
  { import: 'default' },
);

/** Tệp dịch đang tải dở, khoá `ngôn ngữ/không gian tên` — gọi lại cùng tệp thì chờ chung một lần tải. */
const pendingLoads = new Map<string, Promise<void>>();

/** Không gian tên của các trang đã mở — khi đổi ngôn ngữ phải tải thêm bản dịch của chúng. */
const requestedNamespaces = new Set<LazyNamespace>();

/**
 * Ngôn ngữ giao diện đang hướng tới: đổi ngay khi bắt đầu tải một ngôn ngữ, trước cả lúc giao diện đổi xong,
 * để trang mở trong lúc đó cũng tải bản dịch của ngôn ngữ mới.
 */
let targetLanguage: Language = DEFAULT_LANGUAGE;

/** Tải một tệp dịch và đưa vào i18next; đã có sẵn thì trả ngay. */
function loadBundle(language: Language, namespace: string): Promise<void> {
  if (i18next.hasResourceBundle(language, namespace)) return Promise.resolve();
  const key = `${language}/${namespace}`;
  const pending = pendingLoads.get(key);
  if (pending) return pending;
  const loader = LAZY_BUNDLES[`/src/locales/${language}/${namespace}.json`];
  if (!loader) return Promise.reject(new Error(`Không có tệp dịch "${namespace}" của ngôn ngữ "${language}"`));
  const load = loader()
    .then((data) => {
      i18next.addResourceBundle(language, namespace, data, true, true);
    })
    .finally(() => pendingLoads.delete(key));
  pendingLoads.set(key, load);
  return load;
}

/**
 * Bảo đảm bản dịch của các không gian tên đã nạp xong trước khi vẽ trang dùng chúng: luôn có tiếng Việt (ngôn ngữ
 * dự phòng) và thêm ngôn ngữ đang dùng nếu khác tiếng Việt. Lỗi mạng thì ném lỗi như khi không tải được mã của trang.
 */
export async function loadNamespaces(namespaces: readonly LazyNamespace[]): Promise<void> {
  if (namespaces.length === 0) return;
  for (const namespace of namespaces) requestedNamespaces.add(namespace);
  const languages = targetLanguage === DEFAULT_LANGUAGE ? [DEFAULT_LANGUAGE] : [DEFAULT_LANGUAGE, targetLanguage];
  await Promise.all(languages.flatMap((language) => namespaces.map((namespace) => loadBundle(language, namespace))));
}

/**
 * Bảo đảm bản dịch của `language` đã nạp xong trước khi đổi sang ngôn ngữ đó: các tệp nạp sẵn và tệp của những trang
 * đã mở. Lỗi mạng khi tải khối dịch thì ném lỗi — người gọi quyết định giữ ngôn ngữ cũ hay báo lỗi.
 */
export async function loadLanguage(language: Language): Promise<void> {
  targetLanguage = language;
  const namespaces = [...EAGER_NAMESPACES, ...requestedNamespaces];
  try {
    await Promise.all(namespaces.map((namespace) => loadBundle(language, namespace)));
  } catch (error) {
    // Tải hỏng thì giao diện giữ ngôn ngữ cũ — trang mở sau đó không được cố tải ngôn ngữ vừa hỏng
    targetLanguage = currentLanguage();
    throw error;
  }
}

void i18next.use(initReactI18next).init({
  resources,
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  supportedLngs: ['vi', 'en'],
  ns: EAGER_NAMESPACES,
  defaultNS: 'common',
  // React tự thoát chuỗi khi hiển thị — không thoát hai lần. KHÔNG có chỗ nào chèn HTML thô.
  interpolation: { escapeValue: false },
  returnNull: false,
  initImmediate: false,
});

// `{{tenGoi, goi}}` trong câu tiếng Việt: thêm chữ "Gói" khi tên gói chưa có. Tiếng Anh giữ nguyên tên.
i18next.services.formatter?.add(PACKAGE_NAME_FORMAT, (value: unknown, lng: string | undefined) =>
  lng === 'vi' && typeof value === 'string' ? packageNameWithWord(value) : String(value),
);

// Giao diện đổi ngôn ngữ xong (kể cả khi lùi về tiếng Việt vì tải hỏng) thì ngôn ngữ hướng tới theo đúng ngôn ngữ thật
i18next.on('languageChanged', (language) => {
  if (isLanguage(language)) targetLanguage = language;
});

/** Thực thể i18next đã khởi tạo, dùng chung toàn ứng dụng. */
export const i18n = i18next;

/** Ngôn ngữ đang dùng — bộ chặn yêu cầu gửi giá trị này trong `Accept-Language` để máy chủ trả câu báo đúng ngôn ngữ. */
export function currentLanguage(): Language {
  const lng = i18next.resolvedLanguage ?? i18next.language;
  return isLanguage(lng) ? lng : DEFAULT_LANGUAGE;
}
