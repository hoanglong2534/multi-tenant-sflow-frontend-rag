/**
 * Kiểm thử chuyển động tầng 1 (Nền): chuyển màn · màn chờ khởi động · thanh trên đổi nền theo cuộn.
 * Chạy ở cả hai project (thường và `*-reduced-motion`); ca nào phụ thuộc chế độ thì tự đọc chế độ đang chạy.
 * Điều cốt lõi được kiểm ở mọi ca: sau hoạt cảnh, nội dung luôn hiện đủ — không phần tử nào kẹt ở trạng thái ẩn.
 */
import { expect, test } from '@playwright/test';

import { TENANTS, USERS } from '../fixtures/accounts';
import { login, prefersReducedMotion, tenantLogin, waitForMotionSettled } from '../fixtures/session';

test('chuyển màn bằng menu: màn mới hiện đủ, focus nằm ở tiêu đề màn mới', async ({ page }) => {
  await login(page, tenantLogin(TENANTS.bcphong.code), USERS.admin);
  await expect(page).toHaveURL(/\/t\/bcphong$/);

  await page.getByRole('menuitem', { name: 'Tổ chức' }).click();
  await page.getByRole('menuitem', { name: 'Sơ đồ tổ chức' }).click();
  await expect(page).toHaveURL(/\/t\/bcphong\/org\/chart$/);
  await waitForMotionSettled(page);

  await expect(page.locator('.sflow-page')).toHaveCSS('opacity', '1');
  await expect(page.getByRole('heading', { name: 'Sơ đồ tổ chức' })).toBeFocused();
  // Thanh bên không bị gắn lại: mục đang chọn đổi theo màn mới
  await expect(page.locator('.ant-menu-item-selected')).toContainText('Sơ đồ tổ chức');

  // Tải lại trang KHÔNG phải chuyển màn: tiêu đề không được tự nhận focus (StrictMode chạy effect hai lần lúc gắn)
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sơ đồ tổ chức' })).toBeVisible();
  await waitForMotionSettled(page);
  await expect(page.getByRole('heading', { name: 'Sơ đồ tổ chức' })).not.toBeFocused();
});

test('mỗi lần chuyển màn chỉ có MỘT hiệu ứng vào — không trồi lên lần hai sau View Transition', async ({
  page,
}) => {
  await login(page, tenantLogin(TENANTS.congphong.code), USERS.admin);
  await expect(page).toHaveURL(/\/t\/congphong$/);
  // Chờ màn đích GẮN XONG rồi mới chờ hoạt cảnh lắng: địa chỉ đổi trước khi mã màn nạp xong — gắn bộ đếm sớm hơn
  // thì hoạt cảnh vào của chính màn bảng điều khiển bị đếm nhầm vào lần chuyển màn đang kiểm
  await expect(page.getByRole('heading', { name: /^Chào buổi/ })).toBeVisible();
  await waitForMotionSettled(page);
  await page.evaluate(() => {
    const counter = window as unknown as { __pageEnterStarts: number };
    counter.__pageEnterStarts = 0;
    document.addEventListener(
      'animationstart',
      (event) => {
        if ((event.target as Element).classList.contains('sflow-page')) counter.__pageEnterStarts += 1;
      },
      true,
    );
  });
  const viewTransitions = await page.evaluate(
    () =>
      typeof document.startViewTransition === 'function' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  await page.getByRole('menuitem', { name: 'Tổ chức' }).click();
  await page.getByRole('menuitem', { name: 'Danh mục chức danh' }).click();
  await expect(page).toHaveURL(/\/org\/positions$/);
  await waitForMotionSettled(page);

  const starts = await page.evaluate(
    () => (window as unknown as { __pageEnterStarts: number }).__pageEnterStarts,
  );
  // Có View Transitions: View Transition lo hết, hiệu ứng CSS dự phòng không được chạy. Không có: chạy đúng một lần.
  expect(starts).toBe(viewTransitions ? 0 : 1);
  await expect(page.locator('.sflow-page-enter')).toHaveCount(0);
});

test('nút Quay lại của trình duyệt: màn cũ hiện lại đủ (hiệu ứng CSS dự phòng)', async ({ page }) => {
  await login(page, tenantLogin(TENANTS.hoanglong.code), USERS.admin);
  await expect(page).toHaveURL(/\/t\/hoanglong$/);
  await page.getByRole('menuitem', { name: 'Tổ chức' }).click();
  await page.getByRole('menuitem', { name: 'Danh sách nhân viên' }).click();
  await expect(page).toHaveURL(/\/users$/);

  await page.goBack();
  await expect(page).toHaveURL(/\/t\/hoanglong$/);
  await waitForMotionSettled(page);
  await expect(page.locator('.sflow-page')).toHaveCSS('opacity', '1');
  await expect(page.locator('.sflow-page')).toHaveCSS('transform', 'none');
});

test('chuyển màn công khai bằng liên kết: đăng nhập → quên mật khẩu → quay lại', async ({ page }) => {
  await page.goto(tenantLogin(TENANTS.congphong.code));
  await page.getByRole('link', { name: 'Quên mật khẩu?' }).click();
  await expect(page).toHaveURL(/\/t\/congphong\/forgot-password$/);
  await waitForMotionSettled(page);
  await expect(page.locator('.sflow-page')).toHaveCSS('opacity', '1');

  await page.getByRole('link', { name: 'Quay lại đăng nhập' }).click();
  await expect(page).toHaveURL(/\/t\/congphong\/login$/);
  await waitForMotionSettled(page);
  await expect(page.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
});

test('cờ giảm chuyển động trên <html> khớp cài đặt của hệ điều hành', async ({ page }) => {
  await page.goto(tenantLogin(TENANTS.bcphong.code));
  const reduced = await prefersReducedMotion(page);
  await expect(page.locator('html')).toHaveAttribute('data-motion', reduced ? 'reduce' : 'full');
});

test('màn chờ khởi động: khởi động xong thì không còn; phát lại ở trang demo thì hiện rồi tự tắt', async ({
  page,
}) => {
  await page.goto(tenantLogin(TENANTS.bcphong.code));
  const splash = page.getByRole('progressbar', { name: 'Đang tải…' });
  await expect(splash).toHaveCount(0, { timeout: 5_000 });

  await page.goto('/dev/motion');
  await page.getByRole('button', { name: /Phát lại màn chờ/ }).click();
  await expect(splash).toBeVisible();
  await expect(splash).toHaveCount(0, { timeout: 5_000 });
});

test('thanh trên đổi sang nền kính mờ khi cuộn, trở lại nền đặc khi về đầu trang', async ({ page }) => {
  await page.goto('/dev/motion');
  const header = page.locator('header.sflow-topbar');
  const glassOpacity = () =>
    header.evaluate((element) => Number(getComputedStyle(element, '::after').opacity));

  expect(await glassOpacity()).toBeLessThan(0.1);
  await page.evaluate(() => window.scrollTo(0, 600));
  await expect.poll(glassOpacity).toBeGreaterThan(0.9);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(glassOpacity).toBeLessThan(0.1);
});

test('trang demo liệt kê đủ 11 hiệu ứng (không còn hiệu ứng số 11) và công tắc giả lập giảm chuyển động hoạt động', async ({
  page,
}) => {
  await page.goto('/dev/motion');
  // Hiệu ứng số 11 đã bỏ cùng trang duy nhất dùng nó; mã không cấp lại nên dãy ngắt ở đó
  const codes = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '12'];
  for (const code of codes) {
    await expect(page.getByText(`HU-${code}`, { exact: true })).toBeVisible();
  }
  await expect(page.getByText('HU-11', { exact: true })).toHaveCount(0);
  const html = page.locator('html');
  const reduced = await prefersReducedMotion(page);
  await page.getByRole('switch', { name: 'Giả lập giảm chuyển động' }).click();
  // Hệ điều hành đã bật giảm chuyển động thì công tắc đang bật sẵn: bấm là tắt giả lập, trở về theo hệ điều hành
  await expect(html).toHaveAttribute('data-motion', 'reduce');
  if (!reduced) {
    await page.getByRole('switch', { name: 'Giả lập giảm chuyển động' }).click();
    await expect(html).toHaveAttribute('data-motion', 'full');
  }
});
