/**
 * Kiểm thử hiệu ứng hình: vẽ nét SVG (hình minh hoạ màn đăng nhập, dấu tích thành công, hình trạng thái rỗng, đường nối sơ đồ
 * quy trình, dòng thời gian của đơn) và hé lộ bằng khung cắt (hình minh hoạ, logo trong khối xem trước nhận diện).
 * Chạy ở cả hai project (thường và `*-reduced-motion`): giảm chuyển động thì không vẽ, không cắt, chỉ mờ dần.
 */
import type { Locator, Page } from '@playwright/test';

import { TENANTS, USERS } from '../fixtures/accounts';
import { login, prefersReducedMotion, tenantLogin, waitForMotionSettled } from '../fixtures/session';
import { expect, test } from '../fixtures/test';

/** Ghi lại tên mọi hoạt cảnh CSS bắt đầu trên trang — gắn trước khi trang tải. */
async function recordAnimations(page: Page) {
  await page.addInitScript(() => {
    const store = window as unknown as { __animations: string[] };
    store.__animations = [];
    document.addEventListener('animationstart', (event) => store.__animations.push(event.animationName), true);
  });
}

/** Số lần một hoạt cảnh CSS tên `name` đã bắt đầu từ lúc tải trang. */
const animationCount = (page: Page, name: string) =>
  page.evaluate(
    (animationName) => (window as unknown as { __animations: string[] }).__animations.filter((item) => item === animationName).length,
    name,
  );

/** Độ dời nét (`stroke-dashoffset`) của mọi đường vẽ nét bên trong — vẽ xong thì đều bằng 0. */
const dashOffsets = (locator: Locator) =>
  locator.evaluate((root) => Array.from(root.querySelectorAll('.sflow-draw')).map((path) => Number.parseFloat(getComputedStyle(path).strokeDashoffset)));

test('Màn đăng nhập doanh nghiệp: hình minh hoạ hé lộ dần và tự vẽ các đường nối, dấu tích theo màu chủ đạo của doanh nghiệp; vẽ xong không còn gì bám lại; sang trang quên mật khẩu không chạy lại (giảm chuyển động: chỉ mờ dần)', async ({
  page,
}) => {
  await recordAnimations(page);
  await page.goto(tenantLogin(TENANTS.hoanglong.code));
  const reveal = page.getByTestId('auth-illustration');
  const illustration = page.getByTestId('login-illustration');
  await expect(illustration).toBeVisible();
  await waitForMotionSettled(page);
  const reduced = await prefersReducedMotion(page);

  if (reduced) {
    expect(await animationCount(page, 'sflow-clip-in')).toBe(0);
    expect(await animationCount(page, 'sflow-draw')).toBe(0);
    expect(await animationCount(page, 'sflow-fade-in')).toBeGreaterThanOrEqual(1);
  } else {
    expect(await animationCount(page, 'sflow-clip-in')).toBe(1);
    expect(await animationCount(page, 'sflow-clip-drift')).toBe(1);
    expect(await animationCount(page, 'sflow-draw')).toBeGreaterThanOrEqual(9);
  }
  // Xong hoạt cảnh: lớp chạy đã gỡ, không còn khung cắt hay phép biến đổi nào, mọi nét đã vẽ đủ
  await expect(reveal).not.toHaveClass(/sflow-clip-reveal-play/);
  expect(await reveal.evaluate((element) => getComputedStyle(element).clipPath)).toBe('none');
  expect(await reveal.locator('.sflow-clip-reveal-inner').evaluate((element) => getComputedStyle(element).transform)).toBe('none');
  for (const offset of await dashOffsets(illustration)) expect(offset).toBe(0);

  // Đường nối tô theo màu chủ đạo của doanh nghiệp (Hoàng Long: xanh)
  const stroke = await illustration.locator('path.sflow-draw').first().evaluate((path) => getComputedStyle(path).stroke);
  expect(stroke).toBe('rgb(29, 78, 216)');

  const drawsBefore = await animationCount(page, 'sflow-draw');
  await page.getByRole('link', { name: 'Quên mật khẩu?' }).click();
  await expect(page.getByRole('button', { name: 'Gửi liên kết đặt lại' })).toBeVisible();
  await waitForMotionSettled(page);
  expect(await animationCount(page, 'sflow-draw')).toBe(drawsBefore);
  await expect(page.getByTestId('auth-illustration')).not.toHaveClass(/sflow-clip-reveal-play/);
});

test('Quên mật khẩu gửi thành công: biểu tượng hộp báo là dấu tích tự vẽ (vòng tròn rồi dấu tích), vẽ xong đủ nét (giảm chuyển động: không vẽ)', async ({ page }) => {
  await recordAnimations(page);
  await page.goto(`/t/${TENANTS.bcphong.code}/forgot-password`);
  // Chờ hình minh hoạ gắn và vẽ xong trước khi đếm — không thì nét của hình bị tính vào dấu tích
  await expect(page.getByTestId('login-illustration')).toBeVisible();
  await waitForMotionSettled(page);
  const drawsBefore = await animationCount(page, 'sflow-draw');
  await page.getByLabel('Địa chỉ thư điện tử').fill('admin@bcphong.vn');
  await page.getByRole('button', { name: 'Gửi liên kết đặt lại' }).click();

  const check = page.locator('.ant-alert-success').getByTestId('drawn-check');
  await expect(check).toBeVisible();
  await waitForMotionSettled(page);
  const reduced = await prefersReducedMotion(page);
  expect((await animationCount(page, 'sflow-draw')) - drawsBefore).toBe(reduced ? 0 : 2);
  expect(await dashOffsets(check)).toEqual([0, 0]);
});

test('Trang demo: dấu tích, hình trạng thái rỗng, sơ đồ quy trình thu nhỏ tự vẽ nét; "Phát lại" vẽ lại; khối hé lộ chạy lại khi bấm "Phát lại"', async ({ page }) => {
  await recordAnimations(page);
  await page.goto('/dev/motion');
  const draw = page.getByTestId('demo-draw');
  await draw.scrollIntoViewIfNeeded();
  await expect(draw.getByTestId('empty-image')).toBeVisible();
  await waitForMotionSettled(page);
  const reduced = await prefersReducedMotion(page);
  const firstRound = await animationCount(page, 'sflow-draw');
  if (!reduced) expect(firstRound).toBeGreaterThanOrEqual(10);

  await draw.getByRole('button', { name: 'Phát lại' }).click();
  await waitForMotionSettled(page);
  const secondRound = (await animationCount(page, 'sflow-draw')) - firstRound;
  expect(secondRound).toBe(reduced ? 0 : firstRound);
  for (const offset of await dashOffsets(draw)) expect(offset).toBe(0);

  const clip = page.getByTestId('demo-clip');
  await clip.scrollIntoViewIfNeeded();
  const clipsBefore = await animationCount(page, 'sflow-clip-in');
  await page.getByTestId('demo-clip').locator('xpath=..').getByRole('button', { name: 'Phát lại' }).click();
  await waitForMotionSettled(page);
  expect((await animationCount(page, 'sflow-clip-in')) - clipsBefore).toBe(reduced ? 0 : 1);
  await expect(page.getByTestId('demo-clip')).not.toHaveClass(/sflow-clip-reveal-play/);
});

test('Sơ đồ quy trình và dòng thời gian của đơn: đường nối của sơ đồ tự vẽ, đường dọc của dòng thời gian giãn dần từ trên xuống, vẽ xong đủ nét (giảm chuyển động: không vẽ)', async ({
  page,
}) => {
  await recordAnimations(page);
  await login(page, tenantLogin(TENANTS.bcphong.code), USERS.admin);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  const reduced = await prefersReducedMotion(page);

  await page.goto('/t/bcphong/workflows');
  const workflowRow = page.getByRole('row').filter({ hasText: 'QT_NGHIPHEP' });
  await expect(workflowRow).toBeVisible();
  await waitForMotionSettled(page);
  const drawsBefore = await animationCount(page, 'sflow-draw');
  await workflowRow.getByRole('button', { name: 'Sơ đồ' }).click();
  const steps = page.getByTestId('flow-step');
  await expect(steps.first()).toBeVisible();
  await waitForMotionSettled(page);
  const drawn = (await animationCount(page, 'sflow-draw')) - drawsBefore;
  expect(drawn).toBe(reduced ? 0 : await page.locator('path.sflow-draw').count());
  for (const offset of await dashOffsets(page.locator('main'))) expect(offset).toBe(0);

  await page.goto('/t/bcphong/tickets?tab=all');
  await page.getByTestId('ticket-row').first().getByRole('link').first().click();
  await expect(page.getByTestId('ticket-code')).toBeVisible();
  await page.getByRole('tab', { name: 'Tiến độ xử lý' }).click();
  const timeline = page.locator('.sflow-timeline-draw');
  await expect(timeline).toBeVisible();
  await waitForMotionSettled(page);
  // Mục cuối của antd Timeline ẩn đường dọc (không hiện thì không chạy hoạt cảnh) — chỉ đếm đường đang hiện
  const tails = await timeline.locator('.ant-timeline-item-tail').evaluateAll((items) => items.filter((item) => getComputedStyle(item).display !== 'none').length);
  expect(tails).toBeGreaterThanOrEqual(1);
  expect(await animationCount(page, 'sflow-tail-draw')).toBe(reduced ? 0 : tails);
  expect(await timeline.locator('.ant-timeline-item-tail').first().evaluate((tail) => getComputedStyle(tail).transform)).toBe('none');
});

test('Nhận diện doanh nghiệp: logo trong thẻ đăng nhập thu nhỏ hé lộ dần khi mở trang (giảm chuyển động: chỉ mờ dần), chạy xong gỡ lớp hiệu ứng', async ({ page }) => {
  await recordAnimations(page);
  await login(page, tenantLogin(TENANTS.bcphong.code), USERS.admin);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await page.goto('/t/bcphong/settings/branding');
  const reveal = page.getByTestId('preview-logo-reveal');
  await expect(reveal).toBeVisible();
  await waitForMotionSettled(page);
  const reduced = await prefersReducedMotion(page);
  expect(await animationCount(page, reduced ? 'sflow-fade-in' : 'sflow-clip-in')).toBeGreaterThanOrEqual(1);
  await expect(reveal).not.toHaveClass(/sflow-clip-reveal-play/);
});
