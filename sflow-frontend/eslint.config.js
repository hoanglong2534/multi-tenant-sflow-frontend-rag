// Luật ESLint của SFLOW. Ba nhóm luật ép bằng máy những gì 11 §1.3 và ADR-15 quy định bằng lời:
//   1. Hướng phụ thuộc một chiều: phần dùng chung → feature → tuyến (import/no-restricted-paths).
//   2. Bảo mật: cấm chèn HTML thô, cấm eval, cấm console (NFR-19, NFR-27).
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

const dependencyZones = [
  // Phần dùng chung không biết feature và tuyến
  ...SHARED.map((target) => ({
    target,
    from: './src/features',
    message: 'Phần dùng chung không được import feature (11 §1.3).',
  })),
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

      // Bảo mật phía trình duyệt (ADR-15, NFR-19, NFR-27)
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
      ],
      'no-restricted-properties': [
        'error',
        { property: 'innerHTML', message: 'Cấm chèn HTML thô (NFR-19).' },
        { property: 'outerHTML', message: 'Cấm chèn HTML thô (NFR-19).' },
        { object: 'document', property: 'write', message: 'Cấm chèn HTML thô (NFR-19).' },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [{ name: 'axios', message: 'Chỉ src/lib/api được dùng axios; gọi API qua cổng xxxApi của feature.' }],
          patterns: [
            { group: ['@/testing/*', '@/testing/**'], message: 'Chỉ bộ điều hợp mock (*MockApi.ts) được dùng dữ liệu mock.' },
          ],
        },
      ],

      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  // Lớp gọi API: được dùng axios
  {
    files: ['src/lib/api/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@/testing/*', '@/testing/**'], message: 'Chỉ bộ điều hợp mock (*MockApi.ts) được dùng dữ liệu mock.' },
          ],
        },
      ],
    },
  },
  // Bộ điều hợp mock và chính dữ liệu mock: được dùng testing/
  {
    files: ['src/**/*MockApi.ts', 'src/testing/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [{ name: 'axios', message: 'Bộ điều hợp mock không gọi mạng.' }] },
      ],
    },
  },
  // Trang và thành phần: không biết mình chạy mock hay thật (kế hoạch §3)
  {
    files: ['src/features/*/pages/**/*.tsx', 'src/features/*/components/**/*.tsx', 'src/components/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'axios', message: 'Trang không gọi HTTP trực tiếp.' },
            { name: '@/config/env', message: 'Trang không đọc biến môi trường chọn bộ điều hợp.' },
          ],
          patterns: [
            { group: ['@/testing/*', '@/testing/**'], message: 'Trang không import dữ liệu mock.' },
            { group: ['**/*HttpApi', '**/*MockApi'], message: 'Trang gọi qua hook của xxxQueries.ts, không gọi bộ điều hợp.' },
          ],
        },
      ],
    },
  },
  prettier,
);
