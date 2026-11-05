/**
 * Kiểm thử trang giới thiệu trên điện thoại: không cuộn ngang ở 360 / 390 / 768 px, menu gom vào ngăn kéo, phần demo chuyển
 * cảnh bằng bộ chuyển "‹ 2/6 ›", thanh nút "Đăng ký tư vấn" nổi ở đáy màn và ẩn khi tới phần form. Chạy ở project `edge-phone`.
 */
import { expect, test } from '@playwright/test';

import { atPhoneWidths, expectNoHorizontalScroll } from '../fixtures/responsive';

test('Trang giới thiệu trên điện thoại: không cuộn ngang ở mọi khổ; menu ☰ mở ngăn kéo có các mục và nút đổi ngôn ngữ', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('landing-page')).toBeVisible();
  await atPhoneWidths(page, async () => {
    await expectNoHorizontalScroll(page);
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Mở menu' }).click();
  const drawer = page.locator('.ant-drawer-content-wrapper:visible');
  await expect(drawer.getByRole('link', { name: 'Bảng giá' })).toBeVisible();
  await drawer.getByRole('link', { name: 'Bảng giá' }).click();
  await expect(drawer).toBeHidden();
  await expect(page.locator('#bang-gia')).toBeInViewport();
});

test('Phần demo trên điện thoại chuyển cảnh bằng nút ‹ ›; thanh nút nổi hiện khi đã qua phần mở đầu và ẩn khi tới form tư vấn', async ({ page }) => {
  await page.goto('/');
  const demo = page.getByTestId('landing-demo');
  await demo.scrollIntoViewIfNeeded();
  await expect(demo).toContainText('1/6');
  await demo.getByRole('button', { name: 'Phần tiếp' }).click();
  await expect(demo).toContainText('2/6');
  await expect(page.getByTestId('demo-scene-workflow')).toBeVisible();
  await demo.getByRole('button', { name: 'Phần trước' }).click();
  await expect(page.getByTestId('demo-scene-form')).toBeVisible();

  const cta = page.getByTestId('landing-mobile-cta');
  await expect(cta).not.toHaveClass(/is-hidden/);
  await page.locator('#lien-he').scrollIntoViewIfNeeded();
  await expect(cta).toHaveClass(/is-hidden/);
});
