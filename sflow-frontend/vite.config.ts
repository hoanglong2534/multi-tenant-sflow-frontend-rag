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
      // Chỉ dùng khi phát triển: cùng origin như Traefik ở cụm, nên KHÔNG cấu hình CORS.
      // Mọi /api đi tới MỘT địa chỉ — Traefik của cụm tự chia tiếp cho 8 service theo tiền tố đường dẫn.
      // changeOrigin = true vì Cloudflare và luật Traefik khớp theo tên miền; giữ Host localhost:5173 thì bị từ chối.
      proxy: {
        '/api': { target: env.VITE_DEV_PROXY_TARGET || 'https://sflow.io.vn', changeOrigin: true },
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
            react: ['react', 'react-dom', 'react-router-dom'],
            data: ['@tanstack/react-query', 'axios', 'zustand', 'i18next', 'react-i18next'],
          },
        },
      },
      // Khối chính chứa phần lõi antd dùng ở khung trang và màn đăng nhập — chấp nhận. Lớn dần theo số thành phần antd
      // các trang dùng (mã của chúng nằm sẵn trong khối chính, chỉ không bị lược bỏ khi có trang dùng): ~830 kB lúc đầu,
      // ~910 kB (282 kB gzip) khi có các trang tổ chức dùng cây, ô chọn dạng cây — đo 16/10/2026. Chữ dịch vi, en cũng nằm ở
      // khối chính: ~936 kB sau các trang nhân viên, vai trò; ~971 kB (309 kB gzip) khi thêm các trang quy trình — đo 17/10/2026;
      // ~1007 kB (321 kB gzip) khi thêm các trang mẫu đơn (riêng chữ dịch mẫu đơn vi + en ~41 kB) — đo 17/10/2026
      chunkSizeWarningLimit: 1050,
    },
  };
});
