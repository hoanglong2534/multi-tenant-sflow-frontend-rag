/**
 * Hành trình khói của XÁC THỰC và CÔ LẬP PHÍA TRÌNH DUYỆT — chạy trên dữ liệu mock.
 * Câu báo hiển thị được kiểm qua thuộc tính `data-msg-code` (mã thông báo) của MessageText, không phụ thuộc câu chữ.
 */
import type { Page } from '@playwright/test';

import { MOCK_PASSWORD, PLATFORM_ADMIN, TENANTS, USERS } from '../fixtures/accounts';
import { login, tenantLogin } from '../fixtures/session';
import { expect, test } from '../fixtures/test';

/** Hình dạng đầu dò src/testing/mocks/debugProbe.ts — e2e không import mã ứng dụng */
interface DebugProbe {
  /** Trạng thái kho phiên: đã đăng nhập chưa, phạm vi, mã doanh nghiệp. */
  session(): { status: string; scope: string | null; tenantCode: string | null };
  /** Dữ liệu đang nằm trong bộ đệm truy vấn. */
  cachedData(): unknown[];
  /** Khoá của các truy vấn đang có trong bộ đệm. */
  queryKeys(): unknown[];
}

/** Đọc trạng thái phía trình duyệt qua đầu dò chỉ có ở chế độ mock */
async function probe(page: Page) {
  // Đầu dò được nạp lười sau mỗi lần tải trang — chờ nó gắn xong
  await page.waitForFunction(() => Boolean((window as unknown as { __sflowDebug?: unknown }).__sflowDebug));
  return page.evaluate(() => {
    const debug = (window as unknown as { __sflowDebug?: DebugProbe }).__sflowDebug;
    return {
      token: window.localStorage.getItem('sflow.token'),
      session: debug?.session(),
      cached: JSON.stringify(debug?.cachedData() ?? []),
      keys: debug?.queryKeys().length ?? -1,
    };
  });
}

test('đăng nhập đúng vào doanh nghiệp: vào bảng điều khiển, menu theo quyền', async ({ page }) => {
  await login(page, tenantLogin(TENANTS.bcphong.code), USERS.admin);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await expect(page.getByTestId('tenant-dashboard')).toBeVisible();
  // Gói Tiêu chuẩn không bật trợ lý ảo → không có nhóm menu đó
  await expect(page.getByRole('menuitem', { name: 'Tổ chức' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Tri thức và trợ lý ảo' })).toHaveCount(0);
});

test('đăng nhập sai báo "sai tên đăng nhập hoặc mật khẩu"; trạng thái doanh nghiệp chỉ báo sau khi mật khẩu đúng', async ({ page }) => {
  await login(page, tenantLogin(TENANTS.bcphong.code), USERS.admin, 'SaiMatKhau1');
  await expect(page.locator('[data-msg-code="MSG-10"]')).toBeVisible();
  await expect(page).toHaveURL(/\/t\/bcphong\/login/);

  await login(page, tenantLogin('tamkhoa'), USERS.admin, 'SaiMatKhau1');
  await expect(page.locator('[data-msg-code="MSG-10"]')).toBeVisible();
  await login(page, tenantLogin('tamkhoa'), USERS.admin);
  await expect(page.locator('[data-msg-code="MSG-13"]')).toBeVisible();
});

test('chặn tuyến khi thiếu quyền (báo không đủ quyền) và khi mô-đun ngoài gói (báo mô-đun ngoài gói)', async ({ page }) => {
  await login(page, tenantLogin(TENANTS.hoanglong.code), USERS.staff);
  await expect(page).toHaveURL(/\/t\/hoanglong$/);
  await page.goto('/t/hoanglong/roles');
  await expect(page).toHaveURL(/\/t\/hoanglong\/status\/forbidden/);
  await expect(page.locator('[data-msg-code="MSG-30"]')).toBeVisible();

  await login(page, tenantLogin(TENANTS.bcphong.code), USERS.admin);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await page.goto('/t/bcphong/assistant');
  await expect(page).toHaveURL(/\/t\/bcphong\/status\/module/);
  await expect(page.locator('[data-msg-code="MSG-31"]')).toBeVisible();
});

test('đăng xuất dọn sạch phiên; nút Quay lại không vào lại được', async ({ page }) => {
  await login(page, '/login', PLATFORM_ADMIN);
  await expect(page).toHaveURL(/\/admin$/);
  expect((await probe(page)).token).not.toBeNull();

  await page.getByRole('button', { name: 'Tài khoản' }).click();
  await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  await expect(page).toHaveURL(/\/login$/);

  // Đăng xuất tải lại trang: không còn mã, không còn phiên, bộ đệm truy vấn rỗng
  const after = await probe(page);
  expect(after.token).toBeNull();
  expect(after.session?.status).toBe('anonymous');
  expect(after.cached).not.toContain('sysadmin');

  // Lịch sử đã bị thay: Quay lại không đưa về trang cần đăng nhập
  await page.goBack();
  await expect(page).not.toHaveURL(/\/admin/);
});

test('đăng nhập tenant A rồi tenant B — bộ đệm không còn dữ liệu của A', async ({ page }) => {
  await login(page, tenantLogin(TENANTS.bcphong.code), USERS.admin);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  expect((await probe(page)).cached).toContain('"bcphong"');

  await login(page, tenantLogin(TENANTS.hoanglong.code), USERS.admin);
  await expect(page).toHaveURL(/\/t\/hoanglong$/);
  const state = await probe(page);
  expect(state.session?.tenantCode).toBe('hoanglong');
  expect(state.cached).toContain('"hoanglong"');
  expect(state.cached).not.toContain('bcphong');
  expect(state.cached).not.toContain('BC Phong');
});

test('lần đăng nhập đầu: đổi mật khẩu bắt buộc → thông báo xử lý dữ liệu cá nhân → bảng điều khiển', async ({ page }) => {
  await login(page, tenantLogin(TENANTS.congphong.code), USERS.firstLogin);
  await expect(page).toHaveURL(/\/t\/congphong\/first-login\/change-password/);
  // Đi đâu cũng bị đưa về trang đổi mật khẩu bắt buộc
  await page.goto('/t/congphong/tickets');
  await expect(page).toHaveURL(/first-login\/change-password/);

  await page.getByLabel('Mật khẩu hiện tại').fill(MOCK_PASSWORD);
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('MatKhauMoi123');
  await page.getByLabel('Xác nhận mật khẩu mới').fill('MatKhauMoi123');
  await page.getByRole('button', { name: 'Đổi mật khẩu' }).click();

  await expect(page).toHaveURL(/\/t\/congphong\/first-login\/privacy-notice/);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Xác nhận và tiếp tục' }).click();
  await expect(page).toHaveURL(/\/t\/congphong$/);

  await page.reload();
  await expect(page).toHaveURL(/\/t\/congphong$/);
});

test('mã doanh nghiệp không tồn tại → trang trạng thái báo "không tìm thấy"', async ({ page }) => {
  await page.goto(tenantLogin('khongco'));
  await expect(page).toHaveURL(/\/status\/not-found/);
  await expect(page.locator('[data-msg-code="MSG-32"]')).toBeVisible();
});

test('đăng nhập doanh nghiệp dùng được ở bề rộng 360 px, không cuộn ngang', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(tenantLogin(TENANTS.bcphong.code));
  await expect(page.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const box = await page.getByRole('button', { name: 'Đăng nhập' }).boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
});

test('đổi sang tiếng Anh ở thanh trên: trang đang mở đổi ngay, trang mở sau đó cũng tiếng Anh, tải lại trang vẫn tiếng Anh; đổi lại tiếng Việt được', async ({ page }) => {
  const openLanguageMenu = async (label: string) => {
    await page.locator('.ant-select').filter({ has: page.getByRole('combobox', { name: label }) }).click();
    return page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)');
  };

  await login(page, tenantLogin(TENANTS.bcphong.code), USERS.admin);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await page.goto('/t/bcphong/tickets');
  await expect(page.getByRole('button', { name: 'Tạo đơn mới' })).toBeVisible();

  // Trang đang mở: chữ của nhóm đơn từ (tải lười) đổi ngay
  await (await openLanguageMenu('Ngôn ngữ')).getByText('EN', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'New request' })).toBeVisible();

  // Trang chưa từng mở: bản dịch tiếng Anh của nhóm quy trình tải cùng lúc với trang
  await page.getByRole('menuitem', { name: 'Workflows' }).first().click();
  await page.getByRole('menuitem', { name: 'Workflows' }).last().click();
  await expect(page).toHaveURL(/\/t\/bcphong\/workflows$/);
  await expect(page.getByRole('button', { name: 'Create workflow' })).toBeVisible();

  // Tải lại: ngôn ngữ lấy từ hồ sơ, trang vẫn hiện tiếng Anh chứ không lùi về tiếng Việt
  await page.reload();
  await expect(page.getByRole('button', { name: 'Create workflow' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạo quy trình' })).toHaveCount(0);

  await (await openLanguageMenu('Language')).getByText('VI', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Tạo quy trình' })).toBeVisible();
});

test('đăng nhập từ đường dẫn có màn quay về: đi thẳng tới màn đó, không ghé qua bảng điều khiển rồi mới chuyển', async ({ page }) => {
  // Ghi mọi lần đổi địa chỉ trong trang — đổi tuyến không tải lại trang nên phải nghe ở lịch sử trình duyệt
  await page.addInitScript(() => {
    const visited: string[] = [];
    (window as unknown as { __visitedPaths: string[] }).__visitedPaths = visited;
    const record = (url: string | URL | null | undefined) => {
      if (url) visited.push(new URL(String(url), window.location.href).pathname);
    };
    const pushState = window.history.pushState.bind(window.history);
    const replaceState = window.history.replaceState.bind(window.history);
    window.history.pushState = (data, unused, url) => {
      record(url);
      pushState(data, unused, url);
    };
    window.history.replaceState = (data, unused, url) => {
      record(url);
      replaceState(data, unused, url);
    };
  });
  const returnTo = '/t/bcphong/tickets/compose/6';
  await login(page, `${tenantLogin(TENANTS.bcphong.code)}?returnTo=${encodeURIComponent(returnTo)}`, USERS.staff);
  await expect(page).toHaveURL(/\/t\/bcphong\/tickets\/compose\/6$/);
  await expect(page.getByLabel('Mục đích')).toBeVisible();
  const visited = await page.evaluate(() => (window as unknown as { __visitedPaths: string[] }).__visitedPaths);
  expect(visited).not.toContain('/t/bcphong');
});
