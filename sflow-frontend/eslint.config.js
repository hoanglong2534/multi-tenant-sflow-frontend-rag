// Luật ESLint của SFLOW. Ba nhóm luật ép bằng máy những quy ước của tài liệu cấu trúc dự án:
//   1. Hướng phụ thuộc một chiều: phần dùng chung → feature → tuyến (import/no-restricted-paths).
//   2. Bảo mật: cấm chèn HTML thô, cấm eval, cấm console (không lộ chi tiết kỹ thuật).
//   3. Chống đường tắt: chỉ lib/api được dùng axios; trang không biết mình chạy mock hay thật.
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import importPlugin from 'eslint-plugin-import';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const FEATURES = [
  'tenancy',
  'common',
  'platform',
  'auth',
  'organization',
  'form-template',
  'workflow',
  'ticket',
  'notification',
  'report',
  'assistant',
];
const SHARED = [
  './src/components',
  './src/hooks',
  './src/lib',
  './src/utils',
  './src/types',
  './src/config',
  './src/locales',
  './src/testing',
];

// Chuyển màn chỉ đi một đường (để có hiệu ứng chuyển màn): useAppNavigate() hoặc <TransitionLink>. Ba chỗ được dùng thẳng React Router
// liệt kê ở NAVIGATION_OWNERS; <Navigate> (chuyển hướng khai báo) vẫn dùng được ở mọi nơi.
const ROUTER_NAVIGATION_RULE = {
  name: 'react-router',
  importNames: ['useNavigate', 'Link', 'NavLink'],
  message:
    'Chuyển màn qua useAppNavigate() (src/hooks/useAppNavigate.ts) hoặc <TransitionLink> (src/components/motion) — để có hiệu ứng HU-01 và cùng một nhịp.',
};
// Thư viện Motion chỉ được dùng trong src/components/motion (bọc bằng MotionScope) và lib/motion/core/features.ts —
// để nó không vào gói tải đầu. Màn và feature dùng thành phần dựng sẵn ở components/motion.
const MOTION_LIBRARY_MESSAGE =
  'Chỉ src/components/motion được dùng thư viện Motion — màn và feature dùng thành phần dựng sẵn ở đó (Reveal, CountUp, AnimatedList…).';
const MOTION_LIBRARY_RULES = ['motion/react', 'motion', 'framer-motion'].map((name) => ({ name, message: MOTION_LIBRARY_MESSAGE }));
// Trong components/motion: dùng `m.div` qua LazyMotion, không dùng `motion.div` (kéo cả thư viện vào gói)
const MOTION_COMPONENT_RULE = {
  name: 'motion/react',
  importNames: ['motion'],
  message: 'Dùng `m` (m.div, m.span…) thay cho `motion` — tính năng hoạt cảnh tải lười qua LazyMotion (MotionScope).',
};
const NAVIGATION_OWNERS = ['src/hooks/useAppNavigate.ts', 'src/components/motion/TransitionLink.tsx', 'src/routes/**/*.{ts,tsx}'];
const AXIOS_RULE = { name: 'axios', message: 'Chỉ src/lib/api được dùng axios; gọi API qua cổng xxxApi của feature.' };
const TESTING_PATTERN = {
  group: ['@/testing/*', '@/testing/**'],
  message: 'Chỉ bộ điều hợp mock (*MockApi.ts) được dùng dữ liệu mock.',
};
const PAGE_PATHS = [
  { name: 'axios', message: 'Trang không gọi HTTP trực tiếp.' },
  { name: '@/config/env', message: 'Trang không đọc biến môi trường chọn bộ điều hợp.' },
];
const PAGE_PATTERNS = [
  { group: ['@/testing/*', '@/testing/**'], message: 'Trang không import dữ liệu mock.' },
  { group: ['**/*HttpApi', '**/*MockApi'], message: 'Trang gọi qua hook của xxxQueries.ts, không gọi bộ điều hợp.' },
];

const dependencyZones = [
  // Trang demo chuyển động (src/dev) chỉ có khi dev — không phần nào của sản phẩm được import nó
  ...[...SHARED, './src/features'].map((target) => ({
    target,
    from: './src/dev',
    message: 'src/dev chỉ có khi dev (trang demo) — sản phẩm không được import nó.',
  })),
  // Phần dùng chung không biết feature và tuyến
  ...SHARED.filter((target) => target !== './src/testing').map((target) => ({
    target,
    from: './src/features',
    message: 'Phần dùng chung không được import feature (11 §1.3).',
  })),
  // Ngoại lệ: mọi bộ điều hợp mock (*MockApi.ts) nằm ở testing/mocks, nên được đọc giao diện cổng (api/) và kiểu (types/)
  // của feature mà nó giả lập — nhưng không đụng trang, thành phần, hook của feature.
  {
    target: './src/testing',
    from: './src/features',
    except: FEATURES.flatMap((feature) => [`./${feature}/api`, `./${feature}/types`]),
    message: 'testing/mocks chỉ được đọc api/ và types/ của feature (giao diện cổng và kiểu dữ liệu).',
  },
  ...SHARED.map((target) => ({
    target,
    from: './src/routes',
    message: 'Phần dùng chung không được import tuyến (11 §1.3).',
  })),
  // Cấm import chéo giữa feature
  ...FEATURES.map((feature) => ({
    target: `./src/features/${feature}`,
    from: './src/features',
    except: [`./${feature}`],
    message: 'Cấm import chéo giữa feature — thứ dùng chung chuyển xuống src/components, hooks, lib (11 §1.3).',
  })),
  {
    target: './src/features',
    from: './src/routes',
    message: 'Feature không import tuyến; dựng liên kết bằng pathOf() ở src/config/screens.ts.',
  },
  // Tuyến chỉ được import trang của feature
  {
    target: './src/routes',
    from: './src/features',
    except: FEATURES.map((feature) => `./${feature}/pages`),
    message: 'Tuyến chỉ import pages/ của feature (11 §1.3).',
  },
  // main.tsx, App.tsx không biết feature
  {
    target: ['./src/main.tsx', './src/App.tsx'],
    from: './src/features',
    message: 'main.tsx và App.tsx chỉ ghép phần dùng chung và tuyến (11 §1.3).',
  },
];

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'playwright-report', 'test-results'] },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { ecmaVersion: 2022, globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, import: importPlugin },
    settings: {
      'import/resolver': { typescript: { project: './tsconfig.app.json' } },
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'import/no-restricted-paths': ['error', { zones: dependencyZones }],
      'import/no-cycle': 'error',

      // Bảo mật phía trình duyệt: không chèn HTML thô, không lộ chi tiết kỹ thuật
      'no-console': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: 'Cấm chèn HTML thô (NFR-19). Dùng <Trans components> cho chữ có định dạng.',
        },
        {
          // Bản dịch tiếng Anh nạp lười: đổi thẳng qua i18next thì giao diện hiện khoá dịch thay vì chữ
          selector: "CallExpression[callee.property.name='changeLanguage']",
          message: 'Đổi ngôn ngữ qua applyLanguage / changeLanguage ở lib/i18n/languageSync.ts — hàm đó nạp bản dịch trước.',
        },
      ],
      'no-restricted-properties': [
        'error',
        { property: 'innerHTML', message: 'Cấm chèn HTML thô (NFR-19).' },
        { property: 'outerHTML', message: 'Cấm chèn HTML thô (NFR-19).' },
        { object: 'document', property: 'write', message: 'Cấm chèn HTML thô (NFR-19).' },
      ],
      'no-restricted-imports': ['error', { paths: [AXIOS_RULE, ROUTER_NAVIGATION_RULE, ...MOTION_LIBRARY_RULES], patterns: [TESTING_PATTERN] }],

      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  // Lớp gọi API: được dùng axios
  {
    files: ['src/lib/api/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { paths: [ROUTER_NAVIGATION_RULE, ...MOTION_LIBRARY_RULES], patterns: [TESTING_PATTERN] }],
    },
  },
  // Bộ điều hợp mock và chính dữ liệu mock: được dùng testing/
  {
    files: ['src/testing/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [{ name: 'axios', message: 'Bộ điều hợp mock không gọi mạng.' }, ROUTER_NAVIGATION_RULE, ...MOTION_LIBRARY_RULES] },
      ],
    },
  },
  // Trang và thành phần: không biết mình chạy mock hay thật
  {
    files: ['src/features/*/pages/**/*.tsx', 'src/features/*/components/**/*.tsx', 'src/components/**/*.tsx'],
    rules: {
      'no-restricted-imports': ['error', { paths: [...PAGE_PATHS, ROUTER_NAVIGATION_RULE, ...MOTION_LIBRARY_RULES], patterns: PAGE_PATTERNS }],
    },
  },
  // Ba chỗ sở hữu việc chuyển màn: được dùng thẳng useNavigate/Link của React Router
  {
    files: NAVIGATION_OWNERS,
    ignores: ['src/components/**'],
    rules: {
      'no-restricted-imports': ['error', { paths: [AXIOS_RULE, ...MOTION_LIBRARY_RULES], patterns: [TESTING_PATTERN] }],
    },
  },
  // Thành phần chuyển động dùng chung: được dùng thư viện Motion, nhưng chỉ qua `m`
  {
    files: ['src/components/motion/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [...PAGE_PATHS, ROUTER_NAVIGATION_RULE, MOTION_COMPONENT_RULE], patterns: PAGE_PATTERNS },
      ],
    },
  },
  // Trang cổng thanh toán giả (chỉ khi dev): giả lập VNPay nên được gọi thẳng hành vi cổng ở testing/mocks
  {
    files: ['src/dev/payment-gateway/**/*.tsx'],
    rules: {
      'no-restricted-imports': ['error', { paths: [AXIOS_RULE, ROUTER_NAVIGATION_RULE, ...MOTION_LIBRARY_RULES] }],
    },
  },
  // Bộ tính năng tải lười của Motion
  {
    files: ['src/lib/motion/core/features.ts'],
    rules: {
      'no-restricted-imports': ['error', { paths: [AXIOS_RULE, ROUTER_NAVIGATION_RULE], patterns: [TESTING_PATTERN] }],
    },
  },
  {
    files: ['src/components/motion/TransitionLink.tsx'],
    rules: {
      'no-restricted-imports': ['error', { paths: [...PAGE_PATHS, MOTION_COMPONENT_RULE], patterns: PAGE_PATTERNS }],
    },
  },
  prettier,
);
