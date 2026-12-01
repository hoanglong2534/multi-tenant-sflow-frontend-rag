/**
 * Kiểm thử giao diện điện thoại của khung ứng dụng và các màn chung: màn đăng nhập, menu ngăn kéo, chuông, ô tìm mã đơn,
 * Trung tâm thông báo (bộ lọc trong ngăn kéo), hồ sơ, đổi mật khẩu, thông báo quyền riêng tư, trang trạng thái; và dải báo
 * "màn này dành cho máy tính" ở màn không dùng cho điện thoại. Chạy ở project `edge-phone` (390 px), từng ca tự đổi sang
 * 360 và 768 px.
 */
import type { Page } from '@playwright/test';

import { MOCK_PASSWORD, TENANTS, USERS } from '../fixtures/accounts';
import { atPhoneWidths, expectNoHorizontalScroll, expectTouchTarget } from '../fixtures/responsive';
import { login, tenantLogin } from '../fixtures/session';
import { expect, test } from '../fixtures/test';
import { msg } from '../fixtures/ui';

const bell = (page: Page) => page.getByRole('button', { name: /^Thông báo/ });
const openDrawer = (page: Page) => page.locator('.ant-drawer-content-wrapper:visible');
const desktopNotice = (page: Page) => page.getByTestId('desktop-only-notice');

/** Đăng nhập khu doanh nghiệp bằng chạm rồi chờ về bảng điều khiển. */
async function tapLogin(page: Page, code: string, user: string) {
  await page.goto(tenantLogin(code));
  await page.getByLabel('Tên đăng nhập').fill(user);
  await page.getByLabel('Mật khẩu').fill(MOCK_PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập' }).tap();
  await expect(page).toHaveURL(new RegExp(`/t/${code}$`));
}

test('Màn đăng nhập doanh nghiệp, đăng nhập nền tảng, quên mật khẩu không cuộn ngang ở 360, 390, 768 px; nút Đăng nhập đủ lớn để chạm; đăng nhập bằng chạm được', async ({
  page,
}) => {
  for (const path of [tenantLogin(TENANTS.bcphong.code), '/login', `/t/${TENANTS.bcphong.code}/forgot-password`]) {
    await page.goto(path);
    await atPhoneWidths(page, async () => {
      await expect(page.getByRole('textbox').first()).toBeVisible();
      await expectNoHorizontalScroll(page);
    });
  }
  await page.goto(tenantLogin(TENANTS.bcphong.code));
  await expectTouchTarget(page.getByRole('button', { name: 'Đăng nhập' }));
  await tapLogin(page, TENANTS.bcphong.code, USERS.manager);
});

test('Khung trên điện thoại: menu mở thành ngăn kéo, chọn mục thì sang trang và ngăn kéo đóng; chuông mở ngăn kéo toàn bề rộng; nút trên thanh trên đủ lớn để chạm', async ({
  page,
}) => {
  await tapLogin(page, TENANTS.bcphong.code, USERS.manager);
  const menuButton = page.getByRole('button', { name: 'Mở menu' });
  await expectTouchTarget(menuButton, { iconOnly: true });
  await expectTouchTarget(bell(page), { iconOnly: true });

  await menuButton.tap();
  await expect(openDrawer(page)).toBeVisible();
  await openDrawer(page).getByText('Đơn từ', { exact: true }).tap();
  await openDrawer(page).getByText('Danh sách đơn', { exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'Danh sách đơn' })).toBeVisible();
  await expect(openDrawer(page)).toBeHidden();

  await page.goto('/t/bcphong/profile');
  await bell(page).tap();
  const panel = openDrawer(page);
  await expect(panel).toBeVisible();
  const panelBox = await panel.boundingBox();
  expect(panelBox?.width).toBeCloseTo(390, 0);
  await expect(panel.getByRole('list', { name: 'Thông báo' })).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test('Ô tìm mã đơn trên điện thoại: bấm kính lúp mở ô tìm; gõ mã không có thì báo không tìm thấy; gõ đúng mã thì mở chi tiết đơn và ô tìm đóng', async ({
  page,
}) => {
  await tapLogin(page, TENANTS.bcphong.code, USERS.admin);
  // Lấy một mã đơn thật của dữ liệu mẫu từ danh sách toàn bộ đơn
  await page.goto('/t/bcphong/tickets?tab=all');
  const code = ((await page.getByTestId('ticket-row').first().getByRole('link').first().textContent()) ?? '').trim();
  expect(code).not.toBe('');

  const searchButton = page.getByRole('button', { name: 'Tìm đơn theo mã' });
  await expectTouchTarget(searchButton, { iconOnly: true });
  await searchButton.tap();
  const input = openDrawer(page).getByRole('textbox', { name: 'Tìm theo mã đơn…' });
  await expect(input).toBeFocused();
  await expect(openDrawer(page).getByText('Ctrl K')).toHaveCount(0);

  await input.fill('KHONGCO-000000-0000');
  await input.press('Enter');
  await expect(msg(page, 'MSG-32')).toBeVisible();

  await input.fill(code);
  await input.press('Enter');
  await expect(page.getByTestId('ticket-code')).toHaveText(code);
  await expect(openDrawer(page)).toHaveCount(0);
});

test('Trung tâm thông báo trên điện thoại: không cuộn ngang ở ba bề rộng; bộ lọc nằm trong ngăn kéo — chọn "Chưa đọc" rồi xem kết quả thì hiện chip đang lọc, xoá bộ lọc thì hết chip', async ({
  page,
}) => {
  await tapLogin(page, TENANTS.bcphong.code, USERS.staff);
  await page.goto('/t/bcphong/notifications');
  await expect(page.getByRole('heading', { name: 'Trung tâm thông báo' })).toBeVisible();
  await atPhoneWidths(page, async () => {
    await expect(page.getByRole('listitem').first()).toBeVisible();
    await expectNoHorizontalScroll(page);
  });

  // Ô lọc không nằm sẵn trên trang mà ở trong ngăn kéo
  await expect(page.getByRole('radio', { name: 'Chưa đọc' })).toBeHidden();
  const filterButton = page.getByTestId('filter-drawer-open');
  await expectTouchTarget(filterButton);
  await filterButton.tap();
  await openDrawer(page).getByText('Chưa đọc', { exact: true }).tap();
  await openDrawer(page).getByRole('button', { name: 'Xem kết quả' }).tap();
  await expect(openDrawer(page)).toBeHidden();
  await expect(page.getByLabel('Đang lọc')).toBeVisible();

  await page.getByLabel('Đang lọc').getByRole('button', { name: 'Xoá bộ lọc' }).tap();
  await expect(page.getByLabel('Đang lọc')).toHaveCount(0);
});

test('Hồ sơ cá nhân, đổi mật khẩu và trang báo không có quyền không cuộn ngang ở ba bề rộng; nút chính đủ lớn để chạm', async ({ page }) => {
  await tapLogin(page, TENANTS.bcphong.code, USERS.staff);
  const pages: { path: string; button: string }[] = [
    { path: '/t/bcphong/profile', button: 'Đổi mật khẩu' },
    { path: '/t/bcphong/change-password', button: 'Đổi mật khẩu' },
    // Nhân viên không có quyền xem danh sách nhân viên → trang trạng thái
    { path: '/t/bcphong/users', button: 'Quay lại' },
  ];
  for (const { path, button } of pages) {
    await page.goto(path);
    const target = page.getByRole('button', { name: button, exact: true }).last();
    await expect(target).toBeVisible();
    await atPhoneWidths(page, async () => {
      await expect(target).toBeVisible();
      await expectNoHorizontalScroll(page);
    });
    await expectTouchTarget(target);
  }
});

test('Thông báo xử lý dữ liệu cá nhân ở lần đăng nhập đầu dùng được trên điện thoại: không cuộn ngang, đánh dấu và xác nhận bằng chạm', async ({
  page,
}) => {
  await login(page, tenantLogin(TENANTS.bcphong.code), USERS.privacyPending);
  await expect(page).toHaveURL(/first-login\/privacy-notice/);
  await atPhoneWidths(page, async () => {
    await expectNoHorizontalScroll(page);
  });
  await page.getByRole('checkbox').tap();
  const confirm = page.getByRole('button', { name: 'Xác nhận và tiếp tục' });
  await expectTouchTarget(confirm);
  await confirm.tap();
  await expect(page).toHaveURL(/\/t\/bcphong$/);
});

test('Màn chỉ dành cho máy tính hẹp hơn 1280 px có dải báo khuyên dùng máy tính, nội dung vẫn hiện; đóng thì không hiện lại ở màn khác; màn dùng cho điện thoại không có dải; từ 1280 px không có dải', async ({
  page,
}) => {
  await tapLogin(page, TENANTS.bcphong.code, USERS.admin);
  await page.goto('/t/bcphong/org/positions');
  await expect(desktopNotice(page)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Danh mục chức danh' })).toBeVisible();

  // Màn dùng được trên điện thoại: không có dải
  await page.goto('/t/bcphong/tickets?tab=all');
  await expect(page.getByRole('heading', { name: 'Danh sách đơn' })).toBeVisible();
  await expect(desktopNotice(page)).toHaveCount(0);

  // Kéo cửa sổ: 1279 px còn dải, 1280 px hết dải
  await page.goto('/t/bcphong/org/positions');
  await page.setViewportSize({ width: 1279, height: 800 });
  await expect(desktopNotice(page)).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(desktopNotice(page)).toHaveCount(0);

  // Đóng dải rồi sang màn máy tính khác bằng menu: không hiện lại trong phiên
  await page.setViewportSize({ width: 390, height: 844 });
  await desktopNotice(page).getByRole('button', { name: /close|Đóng/i }).tap();
  await expect(desktopNotice(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Mở menu' }).tap();
  await openDrawer(page).getByText('Danh sách vai trò').tap();
  await expect(page.getByRole('heading', { name: 'Danh sách vai trò' })).toBeVisible();
  await expect(desktopNotice(page)).toHaveCount(0);
});
