/**
 * Kiểm thử Thông báo (chuông, Trung tâm thông báo) và Nhật ký hoạt động của doanh nghiệp. Chạy trên dữ liệu mock.
 * Dữ liệu mẫu (testing/mocks/seed): `nhanvien` của bcphong có 6 thông báo chưa đọc, hai cái mới nhất là một việc được giao
 * (đơn của mình đã được duyệt, mở được) và một uỷ quyền trỏ màn mà Nhân viên không có quyền mở (→ "không còn truy cập được"); `admin` của bcphong có 8 chưa đọc
 * trên tổng 23; `admin` của hoanglong có hơn 99 chưa đọc.
 */
import { readFileSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

import { MOCK_PASSWORD, PLATFORM_ADMIN, TENANTS, USERS } from '../fixtures/accounts';
import { login, tenantLogin, waitForMotionSettled } from '../fixtures/session';

const bell = (page: Page) => page.getByRole('button', { name: /^Thông báo/ });
const bellPanel = (page: Page) => page.getByRole('list', { name: 'Thông báo' });
/** Mục trong danh sách thả xuống của antd Select — bản a11y của antd chỉ dựng vài `role=option` đầu, nên chọn theo `title` */
const selectOption = (page: Page, label: string) => page.locator(`.ant-select-item-option[title="${label}"]`);

async function loginTenant(page: Page, code: string, user: string) {
  await login(page, tenantLogin(code), user);
  await expect(page).toHaveURL(new RegExp(`/t/${code}$`));
}

test('chuông hiện số chưa đọc; nhấp một thông báo → đánh dấu đã đọc, số giảm 1, mở đúng đơn', async ({ page }) => {
  await loginTenant(page, TENANTS.bcphong.code, USERS.staff);
  await expect(bell(page)).toHaveAccessibleName('Thông báo — 6 chưa đọc');

  await bell(page).click();
  const approved = bellPanel(page).getByRole('button', { name: /đã được duyệt/ }).first();
  await expect(approved).toBeVisible();
  await approved.click();

  await expect(page).toHaveURL(/\/t\/bcphong\/tickets\/\d+$/);
  await expect(bell(page)).toHaveAccessibleName('Thông báo — 5 chưa đọc');
});

test('thông báo trỏ tới nội dung không còn quyền xem → báo "không còn truy cập được", vẫn được đánh dấu đã đọc', async ({ page }) => {
  await loginTenant(page, TENANTS.bcphong.code, USERS.staff);
  await bell(page).click();
  await bellPanel(page).getByRole('button', { name: /uỷ quyền phê duyệt cho bạn/ }).first().click();

  await expect(page).toHaveURL(/\/t\/bcphong\/status\/gone$/);
  await expect(page.locator('[data-msg-code="MSG-33"]')).toBeVisible();
  await expect(bell(page)).toHaveAccessibleName('Thông báo — 5 chưa đọc');

  await page.getByRole('button', { name: 'Về danh sách thông báo' }).click();
  await expect(page).toHaveURL(/\/t\/bcphong\/notifications$/);
});

test('"Đánh dấu tất cả đã đọc" ở bảng thả xuống đưa chuông về 0', async ({ page }) => {
  await loginTenant(page, TENANTS.congphong.code, USERS.manager);
  await expect(bell(page)).toHaveAccessibleName(/chưa đọc$/);
  await bell(page).click();
  await page.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }).click();

  await expect(bell(page)).toHaveAccessibleName('Thông báo');
  await expect(page.locator('.ant-badge-count')).toHaveCount(0);
  await expect(bellPanel(page).locator('[data-unread="true"]')).toHaveCount(0);
});

test('quá 99 thông báo chưa đọc thì chuông hiện 99+', async ({ page }) => {
  await loginTenant(page, TENANTS.hoanglong.code, USERS.admin);
  await expect(bell(page)).toHaveAccessibleName('Thông báo — 99+ chưa đọc');
  await expect(page.locator('.ant-badge-count')).toHaveText('99+');
});

test('Trung tâm thông báo: lọc theo trạng thái đọc và loại, chip "Đang lọc", rỗng do bộ lọc, phân trang 20 dòng', async ({ page }) => {
  await loginTenant(page, TENANTS.bcphong.code, USERS.admin);
  await bell(page).click();
  await page.getByRole('button', { name: /Xem tất cả thông báo/ }).click();
  await expect(page).toHaveURL(/\/t\/bcphong\/notifications$/);
  await waitForMotionSettled(page);
  await expect(page.getByRole('heading', { name: 'Trung tâm thông báo' })).toBeVisible();

  const list = page.getByRole('list', { name: 'Trung tâm thông báo' });
  await expect(list.getByRole('listitem')).toHaveCount(20);
  await expect(page.getByText('Tổng 23 thông báo')).toBeVisible();
  await page.locator('.ant-pagination-item-2').click();
  await expect(page).toHaveURL(/page=2/);
  await expect(list.getByRole('listitem')).toHaveCount(3);

  await page.getByText('Chưa đọc', { exact: true }).click();
  await expect(page).toHaveURL(/read=unread/);
  await expect(list.locator('[data-unread="true"]')).toHaveCount(8);
  await expect(list.locator('[data-unread="false"]')).toHaveCount(0);

  // Đánh dấu đã đọc một dòng bằng nút cạnh dòng → biến khỏi bộ lọc "Chưa đọc", chuông giảm
  await list.getByRole('listitem').first().hover();
  await list.getByRole('button', { name: 'Đánh dấu đã đọc' }).first().click();
  await expect(list.locator('[data-unread="true"]')).toHaveCount(7);
  await expect(bell(page)).toHaveAccessibleName('Thông báo — 7 chưa đọc');

  await page.getByLabel('Loại thông báo').click();
  await selectOption(page, 'Đơn bị từ chối').click();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/type=TICKET_REJECTED/);
  await expect(page.getByText('Không có thông báo nào khớp bộ lọc.')).toBeVisible();
  await expect(page.getByText('Đang lọc:')).toBeVisible();

  await page.getByRole('button', { name: 'Xoá bộ lọc' }).first().click();
  await expect(page).not.toHaveURL(/type=|read=/);
  await expect(list.getByRole('listitem')).toHaveCount(20);
});

test('Nhật ký hoạt động: dòng LOGIN vừa ghi ở đầu, lọc theo loại thao tác, mở rộng xem trước → sau, xuất tệp đúng bộ lọc', async ({ page }) => {
  await loginTenant(page, TENANTS.congphong.code, USERS.admin);
  await page.getByRole('menuitem', { name: 'Hệ thống' }).click();
  await page.getByRole('menuitem', { name: 'Nhật ký hoạt động tenant' }).click();
  await expect(page).toHaveURL(/\/t\/congphong\/audit-logs$/);
  await waitForMotionSettled(page);

  const firstRow = page.locator('.ant-table-tbody tr.ant-table-row').first();
  await expect(firstRow).toContainText('Trịnh Hoàng Nam');
  await expect(firstRow).toContainText('Đăng nhập');
  // Không có nút Sửa / Xoá ở bất kỳ đâu — nhật ký chỉ ghi thêm
  await expect(page.getByRole('button', { name: /^(Sửa|Xoá)$/ })).toHaveCount(0);

  await page.getByLabel('Loại thao tác').click();
  await selectOption(page, 'Tạo tài khoản').click();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/action=USER_CREATE/);
  const rows = page.locator('.ant-table-tbody tr.ant-table-row');
  await expect(rows.first()).toContainText('Tạo tài khoản');
  expect(await rows.filter({ hasNotText: 'Tạo tài khoản' }).count()).toBe(0);

  await page.locator('button.ant-table-row-expand-icon-collapsed').first().click();
  await expect(page.getByText(/^Tạo tài khoản \S+ · vai trò /)).toBeVisible();

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Xuất tệp' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^nhat-ky-tenant-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.csv$/);
  // Chờ tải xong rồi mới đóng trang (Edge đóng cả trình duyệt nếu ngữ cảnh đóng khi tệp còn đang tải) — và tệp đúng bộ lọc
  const lines = readFileSync(await download.path(), 'utf8').trim().split(/\r?\n/).slice(1);
  expect(lines.length).toBeGreaterThan(0);
  expect(lines.every((line) => line.includes('Tạo tài khoản'))).toBe(true);
});

test('Nhật ký hoạt động: lọc theo người thực hiện bằng ô tìm người có gợi ý, chip hiện tên người', async ({ page }) => {
  await loginTenant(page, TENANTS.congphong.code, USERS.admin);
  // Khoảng 11 tháng tính tới hôm nay — đủ rộng để người này có nhiều dòng, vẫn trong trần 12 tháng
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  await page.goto(`/t/congphong/audit-logs?from=${day(-330)}&to=${day(0)}`);
  await expect(page.locator('.ant-table-tbody tr.ant-table-row').first()).toBeVisible();

  await page.getByLabel('Người thực hiện').click();
  await page.getByLabel('Người thực hiện').fill('Hà Văn');
  await selectOption(page, 'Hà Văn Phúc (nv03)').click();
  await expect(page).toHaveURL(/actor=\d+/);
  await expect(page.getByText('Người thực hiện: Hà Văn Phúc')).toBeVisible();
  const rows = page.locator('.ant-table-tbody tr.ant-table-row');
  await expect(rows.first()).toContainText('Hà Văn Phúc');
  expect(await rows.filter({ hasNotText: 'Hà Văn Phúc' }).count()).toBe(0);
});

test('Nhật ký hoạt động: chọn khoảng quá 12 tháng thì bị chặn, không tra cứu, không xuất tệp', async ({ page }) => {
  await loginTenant(page, TENANTS.bcphong.code, USERS.admin);
  await page.goto('/t/bcphong/audit-logs?from=2025-01-01&to=2026-10-01');
  await expect(page.getByText(/khoảng tối đa 12 tháng/)).toBeVisible();
  await expect(page.locator('.ant-table')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Xuất tệp' })).toBeDisabled();
});

test('đăng xuất ghi LOGOUT, đăng nhập lại ghi LOGIN — cả hai hiện ở trang Nhật ký hoạt động', async ({ page }) => {
  await loginTenant(page, TENANTS.hoanglong.code, USERS.admin);
  await page.getByRole('button', { name: 'Tài khoản' }).click();
  await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  await expect(page).toHaveURL(/\/t\/hoanglong\/login/);

  // Đăng xuất chuyển trang CỨNG (location.replace) — điền ngay trên trang đăng nhập đó, không goto chen ngang
  await page.getByLabel('Tên đăng nhập').fill(USERS.admin);
  await page.getByLabel('Mật khẩu').fill(MOCK_PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).toHaveURL(/\/t\/hoanglong$/);
  await page.goto('/t/hoanglong/audit-logs');
  const rows = page.locator('.ant-table-tbody tr.ant-table-row');
  await expect(rows.nth(0)).toContainText('Đăng nhập');
  await expect(rows.nth(1)).toContainText('Đăng xuất');
  await expect(rows.nth(1)).toContainText('Võ Thanh Tâm');
});

for (const user of [USERS.manager, USERS.staff]) {
  test(`${user} không có quyền xem nhật ký: không thấy mục menu; gõ thẳng địa chỉ trang Nhật ký thì bị báo "Bạn không có quyền truy cập chức năng này"`, async ({ page }) => {
    await loginTenant(page, TENANTS.bcphong.code, user);
    // Mở nhóm Hệ thống nếu vai trò còn mục khác trong nhóm — mục nhật ký vẫn không được có
    const systemGroup = page.getByRole('menuitem', { name: 'Hệ thống' });
    if (await systemGroup.count()) await systemGroup.click();
    await expect(page.getByRole('menuitem', { name: 'Nhật ký hoạt động tenant' })).toHaveCount(0);
    await page.goto('/t/bcphong/audit-logs');
    await expect(page).toHaveURL(/\/t\/bcphong\/status\/forbidden$/);
    await expect(page.locator('[data-msg-code="MSG-30"]')).toBeVisible();
  });
}

test('cô lập: doanh nghiệp B không thấy thông báo hay nhật ký của doanh nghiệp A', async ({ page }) => {
  await loginTenant(page, TENANTS.hoanglong.code, USERS.admin);
  await page.goto('/t/hoanglong/notifications?read=read');
  const list = page.getByRole('list', { name: 'Trung tâm thông báo' });
  await expect(list).toContainText('Hoàng Long');
  await expect(list).not.toContainText('BC Phong');

  await page.goto('/t/hoanglong/audit-logs');
  const table = page.locator('.ant-table-tbody');
  await expect(table).toContainText('Võ Thanh Tâm');
  // Người của bcphong (Nguyễn Thị Hương) và congphong (Trịnh Hoàng Nam) không bao giờ xuất hiện
  await expect(table).not.toContainText('Nguyễn Thị Hương');
  await expect(table).not.toContainText('Trịnh Hoàng Nam');
});

test('quản trị viên nền tảng: chuông không có số (không có trạng thái đọc), bảng thả xuống và Trung tâm thông báo hiện cảnh báo nền tảng', async ({ page }) => {
  await login(page, '/login', PLATFORM_ADMIN);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(bell(page)).toHaveAccessibleName('Thông báo');
  await expect(page.locator('.ant-badge-count')).toHaveCount(0);

  await bell(page).click();
  const panel = page.getByRole('list', { name: 'Cảnh báo nền tảng' });
  await expect(panel.getByRole('listitem')).toHaveCount(4);

  // Bảng thả xuống còn đang hiện dần thì Firefox có lúc bỏ qua cú bấm — bấm lại tới khi chuyển trang
  await expect(async () => {
    await page.getByRole('button', { name: /Xem tất cả thông báo/ }).click({ timeout: 2_000 });
    await expect(page).toHaveURL(/\/admin\/notifications$/, { timeout: 2_000 });
  }).toPass();
  const list = page.getByRole('list', { name: 'Cảnh báo nền tảng' });
  await expect(list.getByRole('listitem')).toHaveCount(4);
  await page.getByText('30 ngày gần nhất').click();
  await expect(list.getByRole('listitem')).toHaveCount(6);

  // Nhấp cảnh báo → mở màn đích của cây quản trị (trang Sao lưu, chọn sẵn đúng doanh nghiệp)
  await list.getByRole('button', { name: /Sao lưu vùng dữ liệu congphong/ }).click();
  await expect(page).toHaveURL(/\/admin\/backups\?tenantId=3$/);
});
