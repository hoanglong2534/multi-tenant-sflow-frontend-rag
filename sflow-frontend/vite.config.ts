/**
 * Cấu hình Vite: hai chế độ chạy (mock / http), loại mã mock và trang dev khỏi bản dựng, proxy `/api` khi phát triển,
 * tách gói thư viện.
 */
import { fileURLToPath, URL } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

type ApiMode = 'mock' | 'http';

/**
 * Đường dẫn import viết bằng `/`. Trên Windows bí danh `@` đổi thành đường dẫn tuyệt đối có `\` (C:\…\src/dev/…), nên
 * so khớp `/src/dev/` trên chuỗi gốc sẽ trượt — trang dev vẫn bị nạp, chỉ nhờ rung cây mới không vào gói.
 */
function toSlashes(source: string): string {
  return source.replace(/\\/g, '/');
}

/**
 * Bản dựng chế độ http thay mọi bộ điều hợp mock và dữ liệu mock bằng một mô-đun rỗng,
 * để tài khoản mock không bao giờ lọt vào bản dựng production.
 */
function excludeMocks(): Plugin {
  const EMPTY = '\0sflow-mock-excluded';
  return {
    name: 'sflow-exclude-mocks',
    enforce: 'pre',
    resolveId(source) {
      const path = toSlashes(source);
      if (/MockApi$/.test(path) || path.includes('/testing/mocks')) return EMPTY;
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
      const path = toSlashes(source);
      return path.startsWith('@/dev/') || path.includes('/src/dev/') ? EMPTY : null;
    },
    load(id) {
      return id === EMPTY ? 'export {};' : null;
    },
  };
}

/**
 * Máy chủ dev từ chối địa chỉ `/__open-in-editor`. Vite ≤ 6.4.3 mở trình soạn thảo qua gói `launch-editor` có lỗ hổng
 * chạy lệnh tuỳ ý trên Windows (GHSA-698v-4r3x-3vcv, GHSA-r825-w8mm-5pxw) — một trang web lạ chỉ cần gọi tới
 * localhost:5173 là chạm được. Ứng dụng không dùng tính năng này (chỉ là nút "mở tệp" trên lớp báo lỗi của Vite).
 * Đã nâng lên bản vá 6.4.5 — vẫn giữ, tính năng không dùng thì đóng.
 */
function blockOpenInEditor(): Plugin {
  return {
    name: 'sflow-block-open-in-editor',
    apply: 'serve',
    configureServer(server) {
      // Gắn thẳng (không trả hàm) để chạy trước các middleware có sẵn của Vite.
      server.middlewares.use('/__open-in-editor', (_request, response) => {
        response.statusCode = 403;
        response.end();
      });
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), ['VITE_']);
  // Mặc định: `npm run dev` chạy mock; `npm run dev:http` (mode `http`) và bản dựng gọi máy chủ thật.
  const isMockDevServer = command === 'serve' && mode !== 'http';
  const defaultMode: ApiMode = isMockDevServer ? 'mock' : 'http';
  const apiMode: ApiMode = (env.VITE_API_MODE as ApiMode) || defaultMode;
  if (apiMode !== 'mock' && apiMode !== 'http') {
    throw new Error(`VITE_API_MODE chỉ nhận "mock" hoặc "http", đang là "${apiMode}".`);
  }
  if (command === 'build' && mode === 'production' && apiMode === 'mock') {
    throw new Error('Bản dựng production không được chạy chế độ mock (VITE_API_MODE=mock).');
  }

  return {
    plugins: [
      react(),
      blockOpenInEditor(),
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
      // Chỉ dùng khi phát triển: cùng origin như Traefik ở cụm, nên KHÔNG cấu hình CORS.
      // Mọi /api đi tới MỘT địa chỉ — Traefik của cụm tự chia tiếp cho các service theo tiền tố đường dẫn.
      // /admin/grafana là Grafana của cụm (mục "Giám sát log hệ thống" ở thanh bên quản trị nền tảng) — cùng đích.
      // changeOrigin = true vì Cloudflare và luật Traefik khớp theo tên miền; giữ Host localhost:5173 thì bị từ chối.
      proxy: {
        '/api': { target: env.VITE_DEV_PROXY_TARGET || 'https://sflow.io.vn', changeOrigin: true },
        '/admin/grafana': { target: env.VITE_DEV_PROXY_TARGET || 'https://sflow.io.vn', changeOrigin: true },
      },
    },
    preview: { port: 4173, strictPort: true },
    build: {
      sourcemap: false,
      // Tách thư viện ra khỏi mã ứng dụng để trình duyệt giữ bộ đệm lâu giữa các lần phát hành.
      // antd KHÔNG gom thành một khối: gom thì mọi thành phần antd của mọi màn (bảng, lịch chọn ngày…) đều vào gói tải
      // đầu — đo 14/10/2026 khi thêm trang Nhật ký hoạt động: gói tải đầu 385 → 499 kB gzip. Để Rollup tự tách theo chỗ dùng.
      rollupOptions: {
        output: {
          manualChunks: {
            react: ['react', 'react-dom', 'react-router'],
            data: ['@tanstack/react-query', 'axios', 'zustand', 'i18next', 'react-i18next'],
          },
        },
      },
      // Khối chính chứa lõi antd và toàn bộ chữ dịch vi, en nên lớn dần theo số màn (~1067 kB, 338 kB gzip — 18/10/2026).
      // Ngưỡng đặt rộng để không phải nâng lại mỗi lần thêm màn; tách chữ dịch theo trang nếu cần gọn hơn
      chunkSizeWarningLimit: 1500,
    },
  };
});
