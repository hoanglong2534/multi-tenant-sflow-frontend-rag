/**
 * Playwright — kiểm thử đầu–cuối (03 §3.6). Chạy trên dữ liệu MOCK nên không cần backend.
 * Máy phát triển dùng Edge cài sẵn (không tải trình duyệt); CI thêm Chrome và Firefox (NFR-32).
 */
import { defineConfig, devices } from '@playwright/test';

const PORT = 5173;
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: false,
  workers: 1,
  retries: isCI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'vi-VN',
    trace: 'retain-on-failure',
    // Quay video cần ffmpeg của Playwright — chỉ bật ở CI để máy phát triển không phải tải thêm
    video: isCI ? 'retain-on-failure' : 'off',
  },
  webServer: {
    command: 'npm run dev',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !isCI,
    timeout: 120_000,
    env: { VITE_API_MODE: 'mock', VITE_MOCK_LATENCY_MS: '30' },
  },
  projects: isCI
    ? [
        { name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
        { name: 'edge', use: { ...devices['Desktop Edge'], channel: 'msedge' } },
        { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
      ]
    : [{ name: 'edge', use: { ...devices['Desktop Edge'], channel: 'msedge' } }],
});
