/**
 * Kiểm thử vi tương tác: thẻ nhấc lên khi rê chuột, mũi tên của nút Đăng nhập, gạch chân liên kết, vòng focus khi đi bằng
 * bàn phím, biểu tượng nút thanh trên lún khi nhấn, ô nhập sai rung một nhịp, biểu tượng hộp báo thành công bật nhẹ.
 * Chạy ở cả hai project (thường và `*-reduced-motion`): giảm chuyển động thì không có gì dịch chuyển, chỉ còn đổi độ mờ.
 */
import type { Locator, Page } from '@playwright/test';

import { TENANTS, USERS } from '../fixtures/accounts';
import { login, prefersReducedMotion, tenantLogin, waitForMotionSettled } from '../fixtures/session';
import { expect, test } from '../fixtures/test';

/**
 * Ghi lại tên mọi hoạt cảnh CSS bắt đầu trên trang, và đếm số lần ô nhập lỗi rung (hiệu ứng rung chạy bằng `Element.animate`
 * nên không phát sự kiện `animationstart`) — gắn trước khi trang tải.
 */
async function recordAnimations(page: Page) {
  await page.addInitScript(() => {
    const store = window as unknown as { __animations: string[]; __shakes: number };
    store.__animations = [];
    store.__shakes = 0;
    document.addEventListener('animationstart', (event) => store.__animations.push(event.animationName), true);
    const originalAnimate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      if (this.className.toString().includes('status-error')) store.__shakes += 1;
      return originalAnimate.apply(this, args);
    };
  });
}

/** Số lần một hoạt cảnh CSS tên `name` đã bắt đầu từ lúc tải trang. */
const animationCount = (page: Page, name: string) =>
  page.evaluate(
    (animationName) => (window as unknown as { __animations: string[] }).__animations.filter((item) => item === animationName).length,
    name,
  );

/** Số lần ô nhập lỗi đã rung từ lúc tải trang. */
const shakeCount = (page: Page) => page.evaluate(() => (window as unknown as { __shakes: number }).__shakes);

/** Đọc một thuộc tính CSS đã tính của phần tử hoặc của phần giả `::before` / `::after` của nó. */
function computedStyle(locator: Locator, property: string, pseudo?: '::before' | '::after') {
  return locator.evaluate(
    (element, args) => getComputedStyle(element, args.pseudo ?? null).getPropertyValue(args.property),
    { property, pseudo },
  );
}

/** Độ dịch dọc (px) đọc từ ma trận `transform`; `none` = 0. */
function translateYOf(transform: string): number {
  if (transform === 'none') return 0;
  return Number(transform.replace(/^matrix\(|\)$/g, '').split(',')[5]);
}

test('Thẻ bấm được ở trang demo: rê chuột thì nhấc lên và lớp màu chủ đạo nhạt hiện ra (giảm chuyển động thì không nhấc); đi bằng bàn phím tới thẻ thì có vòng focus màu chủ đạo', async ({
  page,
}) => {
  await page.goto('/dev/motion');
  const card = page.getByTestId('demo-lift-0');
  await card.scrollIntoViewIfNeeded();
  await waitForMotionSettled(page);
  const reduced = await prefersReducedMotion(page);

  await card.hover();
  await waitForMotionSettled(page);
  const lift = translateYOf(await computedStyle(card, 'transform'));
  expect(lift).toBe(reduced ? 0 : -2);
  expect(await computedStyle(card, 'opacity', '::before')).toBe('1');
  expect(await computedStyle(card, 'transform', '::before')).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);

  // Rời chuột khỏi thẻ, rồi đi bằng phím Tab từ thẻ trước tới thẻ thứ hai
  await page.mouse.move(0, 0);
  await card.focus();
  await page.keyboard.press('Tab');
  const second = page.getByTestId('demo-lift-1');
  await expect(second).toBeFocused();
  await waitForMotionSettled(page);
  expect(await computedStyle(second, 'outline-style')).toBe('solid');
  expect(await computedStyle(second, 'outline-width')).toBe('2px');
  const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sflow-accent').trim());
  const outlineColor = await computedStyle(second, 'outline-color');
  const accentRgb = await page.evaluate((color) => {
    const probe = document.createElement('span');
    probe.style.color = color;
    document.body.append(probe);
    const rgb = getComputedStyle(probe).color;
    probe.remove();
    return rgb;
  }, accent);
  expect(outlineColor).toBe(accentRgb);
});

test('Màn đăng nhập: nút "Đăng nhập" giữ nguyên tên, mũi tên dịch sang phải khi rê chuột; liên kết "Quên mật khẩu?" hiện gạch chân khi rê chuột; giảm chuyển động thì mũi tên đứng yên', async ({
  page,
}) => {
  await page.goto(tenantLogin(TENANTS.bcphong.code));
  await page.getByLabel('Tên đăng nhập').fill(USERS.admin);
  await page.getByLabel('Mật khẩu').fill('bat-ky');
  const submit = page.getByRole('button', { name: 'Đăng nhập', exact: true });
  await expect(submit).toBeEnabled();
  await waitForMotionSettled(page);
  const reduced = await prefersReducedMotion(page);

  await submit.hover();
  await waitForMotionSettled(page);
  const arrow = submit.locator('.sflow-btn-arrow');
  const arrowTransform = await computedStyle(arrow, 'transform');
  expect(arrowTransform).toBe(reduced ? 'none' : 'matrix(1, 0, 0, 1, 4, 0)');

  const forgot = page.getByRole('link', { name: 'Quên mật khẩu?' });
  expect(await computedStyle(forgot, 'opacity', '::after')).toBe(reduced ? '0' : '1');
  await forgot.hover();
  await waitForMotionSettled(page);
  expect(await computedStyle(forgot, 'opacity', '::after')).toBe('1');
  expect(await computedStyle(forgot, 'transform', '::after')).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
});

test('Quên mật khẩu: bỏ trống rồi gửi thì ô thư điện tử rung một lần (giảm chuyển động thì không rung); đang gõ thì không rung dù lỗi đổi; bấm gửi lại khi còn sai thì rung lại; gửi đúng thì biểu tượng hộp báo thành công bật nhẹ', async ({
  page,
}) => {
  await recordAnimations(page);
  await page.goto(`/t/${TENANTS.bcphong.code}/forgot-password`);
  const reduced = await prefersReducedMotion(page);
  const submit = page.getByRole('button', { name: 'Gửi liên kết đặt lại' });
  await waitForMotionSettled(page);

  await submit.click();
  await expect(page.locator('.ant-input-status-error')).toHaveCount(1);
  await waitForMotionSettled(page);
  expect(await shakeCount(page)).toBe(reduced ? 0 : 1);

  // Gõ từng phím vào ô đang lỗi: lỗi đổi từ "bắt buộc" sang "sai định dạng" nhưng ô đang được gõ nên không rung
  const email = page.getByLabel('Địa chỉ thư điện tử');
  await email.pressSequentially('khong-phai-thu', { delay: 20 });
  await expect(page.getByText('Địa chỉ thư điện tử chưa đúng định dạng.')).toBeVisible();
  await waitForMotionSettled(page);
  expect(await shakeCount(page)).toBe(reduced ? 0 : 1);

  // Bấm gửi lại khi vẫn sai: rung lại để báo lần gửi này cũng chưa được
  await submit.click();
  await expect(page.getByText('Địa chỉ thư điện tử chưa đúng định dạng.')).toBeVisible();
  await waitForMotionSettled(page);
  await expect.poll(() => shakeCount(page)).toBe(reduced ? 0 : 2);

  await email.fill('admin@bcphong.vn');
  await submit.click();
  const success = page.locator('.ant-alert-success');
  await expect(success).toBeVisible();
  await waitForMotionSettled(page);
  expect(await animationCount(page, reduced ? 'sflow-fade-in' : 'sflow-pop')).toBeGreaterThanOrEqual(1);
  const iconAnimation = await computedStyle(success.locator('.ant-alert-icon'), 'animation-name');
  expect(iconAnimation).toBe(reduced ? 'sflow-fade-in' : 'sflow-pop');
});

test('Bảng điều khiển doanh nghiệp: thẻ số mở danh sách đơn nhấc lên khi rê chuột; biểu tượng chuông lún nhẹ khi nhấn, khung nút đứng yên (giảm chuyển động thì không); lớp màu theo màu chủ đạo của doanh nghiệp', async ({
  page,
}) => {
  await login(page, tenantLogin(TENANTS.bcphong.code), USERS.admin);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await waitForMotionSettled(page);
  const reduced = await prefersReducedMotion(page);

  const card = page.getByTestId('card-my-running');
  await expect(card).toHaveClass(/sflow-lift/);
  await card.hover();
  await waitForMotionSettled(page);
  expect(translateYOf(await computedStyle(card, 'transform'))).toBe(reduced ? 0 : -2);

  const bell = page.locator('.sflow-press').first();
  await bell.hover();
  await page.mouse.down();
  await waitForMotionSettled(page);
  // Chỉ phần bên trong nút thu nhỏ, khung nút (vùng nhận cú bấm) đứng yên
  expect(await computedStyle(bell, 'transform')).toBe('none');
  expect(await computedStyle(bell.locator('> *').first(), 'transform')).toBe(reduced ? 'none' : 'matrix(0.92, 0, 0, 0.92, 0, 0)');
  await page.mouse.up();
  await page.keyboard.press('Escape');

  // Doanh nghiệp đặt màu chủ đạo xanh: màn đăng nhập của doanh nghiệp đó đổi màu lớp vi tương tác theo
  await page.goto(tenantLogin(TENANTS.hoanglong.code));
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sflow-accent').trim().toUpperCase()))
    .toBe('#1D4ED8');
});

test('Trang demo: bấm Kiểm tra khi bỏ trống sáu loại ô (chữ, chọn, mật khẩu, số có đơn vị, ngày, ghi chú có bộ đếm) thì mỗi ô rung đúng một lần, không rung chồng lớp bọc và ô bên trong', async ({
  page,
}) => {
  await recordAnimations(page);
  await page.goto('/dev/motion');
  const micro = page.getByTestId('demo-micro');
  await micro.scrollIntoViewIfNeeded();
  await waitForMotionSettled(page);

  await micro.getByRole('button', { name: 'Kiểm tra' }).click();
  await expect(micro.locator('.ant-form-item-explain-error')).toHaveCount(6);
  await waitForMotionSettled(page);
  expect(await shakeCount(page)).toBe((await prefersReducedMotion(page)) ? 0 : 6);
});
