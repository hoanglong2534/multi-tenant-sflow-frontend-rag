/// <reference types="vite/client" />

/** Chế độ dữ liệu do vite.config.ts chốt lúc dựng — chỉ src/config/env.ts được đọc. */
declare const __SFLOW_API_MODE__: 'mock' | 'http';

interface ImportMetaEnv {
  readonly VITE_API_MODE?: 'mock' | 'http' | '';
  readonly VITE_MOCK_LATENCY_MS?: string;
  readonly VITE_MOCK_TOKEN_TTL_MIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
