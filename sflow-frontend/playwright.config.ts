/**
 * Cấu hình Playwright — kiểm thử đầu–cuối. Chạy trên dữ liệu MOCK nên không cần backend.
 * Máy phát triển dùng Edge cài sẵn (không tải trình duyệt); CI thêm Chrome và Firefox. Project `*-phone` chỉ chạy ca giao diện
 * điện thoại ở e2e/mobile/, các project máy tính bỏ qua thư mục đó.
 */
import { defineConfig, devices } from '@playwright/test';

const PORT = 5173;
const isCI = Boolean(process.env.CI);

/** Ca kiểm giao diện điện thoại nằm riêng ở e2e/mobile/ — chỉ project điện thoại chạy, project máy tính bỏ qua. */
const MOBILE_SPECS = '**/mobile/**';
/** Điện thoại giả lập: khổ 390 × 844 (cỡ phổ biến), chạm bằng ngón tay; các ca tự đổi thêm sang 360 và 768 px. */
const PHONE = { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } };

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
  // `*-reduced-motion`: chạy lại toàn bộ ca với cài đặt giảm chuyển động của hệ điều hành —
  // nội dung phải hiện đủ, không phần tử nào kẹt ở trạng thái ẩn
  projects: isCI
    ? [
        { name: 'chrome', testIgnore: MOBILE_SPECS, use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
        { name: 'edge', testIgnore: MOBILE_SPECS, use: { ...devices['Desktop Edge'], channel: 'msedge' } },
        { name: 'firefox', testIgnore: MOBILE_SPECS, use: { ...devices['Desktop Firefox'] } },
        {
          name: 'chrome-reduced-motion',
          testIgnore: MOBILE_SPECS,
          use: { ...devices['Desktop Chrome'], channel: 'chrome', contextOptions: { reducedMotion: 'reduce' } },
        },
        { name: 'chrome-phone', testMatch: MOBILE_SPECS, use: { ...PHONE, channel: 'chrome' } },
      ]
    : [
        { name: 'edge', testIgnore: MOBILE_SPECS, use: { ...devices['Desktop Edge'], channel: 'msedge' } },
        {
          name: 'edge-reduced-motion',
          testIgnore: MOBILE_SPECS,
          use: { ...devices['Desktop Edge'], channel: 'msedge', contextOptions: { reducedMotion: 'reduce' } },
        },
        { name: 'edge-phone', testMatch: MOBILE_SPECS, use: { ...PHONE, channel: 'msedge' } },
        // Firefox trên máy phát triển: `npx playwright install firefox` một lần, rồi chạy với PW_FIREFOX=1.
        // Firefox đi đường dự phòng của hiệu ứng thanh trên khi cuộn (chưa có CSS scroll-driven) — Edge không kiểm được đường này.
        // `firefox-phone`: Firefox không giả lập được điện thoại (không có `isMobile`) — chỉ khổ hẹp 390 px và màn chạm.
        ...(process.env.PW_FIREFOX
          ? [
              { name: 'firefox', testIgnore: MOBILE_SPECS, use: { ...devices['Desktop Firefox'] } },
              { name: 'firefox-phone', testMatch: MOBILE_SPECS, use: { ...devices['Desktop Firefox'], viewport: PHONE.viewport, hasTouch: true } },
            ]
          : []),
      ],
});
