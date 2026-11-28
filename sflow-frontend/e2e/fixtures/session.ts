/**
 * Thao tác dùng chung của các hành trình e2e — đăng nhập, chờ hoạt cảnh lắng xuống.
 * Mọi spec import từ đây, không chép lại.
 */
import type { Page } from '@playwright/test';

import { MOCK_PASSWORD } from './accounts';

/** Mở trang đăng nhập `path`, điền tài khoản và chờ vào được trang trong. */
export async function login(page: Page, path: string, username: string, password = MOCK_PASSWORD) {
  await page.goto(path);
  await page.getByLabel('Tên đăng nhập').fill(username);
  await page.getByLabel('Mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
}

/** Đường dẫn trang đăng nhập của một doanh nghiệp. */
export const tenantLogin = (code: string) => `/t/${code}/login`;

/**
 * Chờ mọi hoạt cảnh THEO THỜI GIAN kết thúc, không còn View Transition nào dở dang và không còn ô số nào đang đếm
 * (`data-counting` — hiệu ứng đếm chạy bằng JS nên không nằm trong `getAnimations()`).
 * Bỏ qua hoạt cảnh gắn theo vị trí cuộn (thanh trên đổi nền; timeline không phải document.timeline) — loại đó luôn "running".
 * Bỏ qua cả hoạt cảnh lặp vô hạn (vòng quay đang tải của antd) — loại đó không bao giờ xong; antd đôi khi để sót vòng quay của
 * nút vừa hết tải khi một hộp xác nhận mở đè lên.
 */
export async function waitForMotionSettled(page: Page) {
  await page.waitForFunction(
    () =>
      !document.documentElement.hasAttribute('data-vt-active') &&
      document.querySelector('[data-counting]') === null &&
      document
        .getAnimations()
        .filter((animation) => animation.timeline === document.timeline)
        .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
        .every((animation) => animation.playState !== 'running'),
  );
}

/** Project Playwright đang chạy có bật giảm chuyển động không (playwright.config.ts `*-reduced-motion`) */
export function prefersReducedMotion(page: Page) {
  return page.evaluate(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}
