import { fileURLToPath, URL } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

type ApiMode = 'mock' | 'http';

/**
 * Bản dựng chế độ http thay mọi bộ điều hợp mock và dữ liệu mock bằng một mô-đun rỗng,
 * để tài khoản mock không bao giờ lọt vào bản dựng production (NFR-15).
 */
function excludeMocks(): Plugin {
  const EMPTY = '\0sflow-mock-excluded';
  return {
    name: 'sflow-exclude-mocks',
    enforce: 'pre',
    resolveId(source) {
      if (/MockApi$/.test(source) || source.includes('/testing/mocks')) return EMPTY;
      return null;
    },
    load(id) {
      return id === EMPTY ? 'export {};' : null;
    },
  };
}

/**
 * Bản dựng thay mọi import `@/dev/*` (trang demo chuyển động) bằng mô-đun rỗng — lớp chặn thứ hai,
 * ngoài việc routes/index.tsx chỉ gắn tuyến demo dưới `import.meta.env.DEV`.
 */
function excludeDevOnly(): Plugin {
  const EMPTY = '\0sflow-dev-excluded';
  return {
    name: 'sflow-exclude-dev-only',
    enforce: 'pre',
    resolveId(source) {
      return source.startsWith('@/dev/') || source.includes('/src/dev/') ? EMPTY : null;
    },
    load(id) {
      return id === EMPTY ? 'export {};' : null;
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), ['VITE_']);
  // Mặc định: dev chạy mock vì backend chưa có; bản dựng chạy http.
  const apiMode: ApiMode = (env.VITE_API_MODE as ApiMode) || (command === 'serve' ? 'mock' : 'http');
  if (apiMode !== 'mock' && apiMode !== 'http') {
    throw new Error(`VITE_API_MODE chỉ nhận "mock" hoặc "http", đang là "${apiMode}".`);
  }
  if (command === 'build' && mode === 'production' && apiMode === 'mock') {
    throw new Error('Bản dựng production không được chạy chế độ mock (VITE_API_MODE=mock).');
  }

  return {
    plugins: [
      react(),
      command === 'build' && apiMode === 'http' ? excludeMocks() : null,
      command === 'build' ? excludeDevOnly() : null,
    ],
    define: {
      // Giá trị đã chốt ở trên — src/config/env.ts đọc lại đúng giá trị này, không tự đoán lần hai.
      __SFLOW_API_MODE__: JSON.stringify(apiMode),
    },
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      port: 5173,
      strictPort: true,
      // Chỉ dùng khi phát triển: cùng origin như Caddy ở production, nên KHÔNG cấu hình CORS (ADR-05).
      proxy: {
        '/api': { target: env.VITE_DEV_PROXY_TARGET || 'http://localhost:8080', changeOrigin: false },
      },
    },
    preview: { port: 4173, strictPort: true },
    build: {
      sourcemap: false,
      // Tách thư viện ra khỏi mã ứng dụng để trình duyệt giữ bộ đệm lâu giữa các lần phát hành
      rollupOptions: {
        output: {
          manualChunks: {
            react: ['react', 'react-dom', 'react-router-dom'],
            antd: ['antd', '@ant-design/icons'],
            data: ['@tanstack/react-query', 'axios', 'zustand', 'i18next', 'react-i18next'],
          },
        },
      },
      // antd 5 gộp sẵn mọi thành phần trong một gói ~900 kB — chấp nhận, đã tách khỏi mã ứng dụng
      chunkSizeWarningLimit: 1200,
    },
  };
});
