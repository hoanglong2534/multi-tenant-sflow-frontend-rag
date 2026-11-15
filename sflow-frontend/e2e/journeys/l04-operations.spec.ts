/**
 * Kiểm thử Vận hành nền tảng (giám sát, nâng cấp cấu trúc, sao lưu và phục hồi, nhật ký nền tảng, tài khoản quản trị) và
 * Kiểm chứng cô lập dữ liệu. Chạy trên dữ liệu mock. Dữ liệu mẫu (testing/mocks/seed/master.ts, operations.ts): `hethan`
 * vượt số đơn tháng (230/200) · `hoanglong` dùng 92 % lượt trợ lý · bốn doanh nghiệp còn V3 hoặc V2 (`matketnoi` không kết
 * nối được nên nâng cấp V4 luôn lỗi) · bcphong có 8 bản sao hằng ngày, bản cũ nhất đã bị dọn · hai doanh nghiệp demo cùng
 * có đơn vị `KD` và tài khoản `admin`.
 * Mỗi ca chạy trong ngữ cảnh trình duyệt mới nên dữ liệu luôn bắt đầu từ bản seed.
 */
import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { TENANTS, USERS } from '../fixtures/accounts';
import { login, tenantLogin } from '../fixtures/session';
import { loginPlatform, loginTenantAdmin, logout, msg, pickTenant, rowOf, tableRows } from '../fixtures/ui';

/** Nâng cấp bốn tenant nối tiếp nhau mất khoảng 8–9 giây ở mock, cộng chu kỳ hỏi 2 giây. */
const UPGRADE_RUN_TIMEOUT = 25_000;

test('Giám sát tài nguyên: lọc Đã vượt, đề xuất nâng gói mở trang hợp đồng điền sẵn gói, nhấp tên mở tab Mức sử dụng', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/monitoring');
  await expect(page.getByTestId('usage-summary')).toContainText('Đã vượt: 1 doanh nghiệp');
  await expect(page.getByTestId('usage-summary')).toContainText('Sắp chạm (≥ 90%): 2');
  // Mặc định tenant nguy cấp nhất lên đầu
  await expect(tableRows(page).first()).toContainText('Công ty TNHH Hết Hạn');

  await page.getByText('Đã vượt', { exact: true }).click();
  await expect(tableRows(page)).toHaveCount(1);
  await expect(rowOf(page, 'hethan').locator('[data-usage-level="over"]')).toHaveCount(1);

  await rowOf(page, 'hethan').getByRole('button', { name: 'Đề xuất nâng gói' }).click();
  await expect(page).toHaveURL(/\/admin\/tenants\/5\/subscriptions\?packageId=2$/);
  await expect(page.getByLabel('Chuyển sang gói khác')).toBeChecked();
  await expect(page.locator('.ant-select-selection-item').filter({ hasText: 'Gói Chuyên nghiệp' })).toBeVisible();

  // Sắp chạm: Hoàng Long và BC Phong (18/20 người)
  await page.goto('/admin/monitoring?level=NEAR');
  await expect(tableRows(page)).toHaveCount(2);
  await rowOf(page, 'hoanglong').getByRole('link', { name: 'Công ty Cổ phần Hoàng Long' }).click();
  await expect(page).toHaveURL(/\/admin\/tenants\/2\?tab=usage$/);
  await expect(page.getByRole('tab', { name: 'Mức sử dụng' })).toHaveAttribute('aria-selected', 'true');

  // Kỳ chưa có số liệu → câu rỗng riêng kèm nút về tháng hiện tại
  await page.goto('/admin/monitoring?month=2025-01');
  await expect(page.getByText('Chưa có số liệu cho kỳ 2025-01.')).toBeVisible();
  await page.getByRole('button', { name: 'Về tháng hiện tại' }).click();
  await expect(tableRows(page).first()).toBeVisible();
});

test('Nâng cấp cấu trúc: nâng cấp bốn doanh nghiệp — nơi lỗi giữ bản cũ, nơi khác vẫn lên V4; chạy lại thêm dòng mới', async ({ page }) => {
  test.setTimeout(60_000);
  await loginPlatform(page);
  await page.goto('/admin/schema-upgrades');
  await expect(page.getByTestId('upgrade-summary')).toHaveText('Tổng 10 doanh nghiệp · 5 đã ở V4 · 4 cần nâng cấp');
  // Lần chạy ba ngày trước đã lỗi ở matketnoi
  await expect(rowOf(page, 'matketnoi')).toContainText('Lỗi ở bước V4__add_sla_hours.sql');

  await page.getByRole('button', { name: 'Chọn tất cả cần nâng cấp' }).click();
  await page.getByRole('button', { name: 'Chạy nâng cấp (4)' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Công ty TNHH Mất Kết Nối');
  await dialog.getByRole('button', { name: 'Chạy nâng cấp (4)' }).click();

  // Mỗi dòng một chỉ báo riêng; khi xong: ba dòng thành công, matketnoi lỗi và giữ V3
  await expect(rowOf(page, 'sapmo')).toContainText('✓ V2 → V4', { timeout: UPGRADE_RUN_TIMEOUT });
  await expect(rowOf(page, 'matketnoi')).toContainText('Lỗi ở bước V4__add_sla_hours.sql', { timeout: UPGRADE_RUN_TIMEOUT });
  await expect(page.getByTestId('upgrade-summary')).toHaveText('Tổng 10 doanh nghiệp · 8 đã ở V4 · 1 cần nâng cấp', {
    timeout: UPGRADE_RUN_TIMEOUT,
  });
  await expect(tableRows(page)).toHaveCount(1);
  await rowOf(page, 'matketnoi').getByText('Xem chi tiết lỗi').click();
  await expect(rowOf(page, 'matketnoi')).toContainText('Doanh nghiệp giữ nguyên phiên bản V3.');

  // Chạy lại riêng tenant lỗi — thêm một lần chạy mới, vẫn lỗi vì vùng dữ liệu vẫn không kết nối được
  await rowOf(page, 'matketnoi').getByRole('button', { name: 'Chạy lại' }).click();
  await expect(rowOf(page, 'matketnoi')).toContainText('Đang chạy');
  await expect(rowOf(page, 'matketnoi')).toContainText('Lỗi ở bước V4__add_sla_hours.sql', { timeout: UPGRADE_RUN_TIMEOUT });

  // Nhật ký nền tảng ghi một dòng SCHEMA_UPGRADE cho mỗi lần chạy
  await page.goto('/admin/audit-logs?action=SCHEMA_UPGRADE');
  await expect(tableRows(page)).toHaveCount(3);
});

test('Sao lưu: sao lưu ngay tải tệp về, lịch sử thêm bản Thủ công, nhật ký nền tảng ghi BACKUP', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/backups?tenantId=1');
  await expect(tableRows(page)).toHaveCount(7);
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Sao lưu ngay' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^bcphong_\d{8}T\d{4}Z\.sql$/);
  await download.path();
  await expect(tableRows(page).first()).toContainText('Thủ công');
  await expect(tableRows(page).first()).toContainText('Quản trị nền tảng');

  await page.goto('/admin/audit-logs?action=BACKUP');
  await expect(tableRows(page)).toHaveCount(1);
  await expect(tableRows(page).first()).toContainText('Công ty TNHH BC Phong');
});

test('Phục hồi: tệp của bcphong vào đích hoanglong → báo tệp khác doanh nghiệp; đúng đích thì phải gõ khít mã và tích xác nhận', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/backups?tenantId=1');
  const downloading = page.waitForEvent('download');
  await rowOf(page, 'Hằng ngày').first().getByRole('button', { name: 'Tải lại' }).click();
  const download = await downloading;
  // Tệp tạm của Playwright không mang đuôi `.sql` — tải lên lại bằng đúng tên tệp gốc
  const backupFile = { name: download.suggestedFilename(), mimeType: 'application/sql', buffer: readFileSync(await download.path()) };

  const fileInput = page.locator('input[type="file"]');
  await pickTenant(page, page.locator('#restore-tenant').locator('xpath=ancestor::div[contains(@class,"ant-select")][1]'), 'hoanglong');
  await fileInput.setInputFiles(backupFile);
  await expect(msg(page, 'MSG-55')).toContainText('bcphong');
  await expect(msg(page, 'MSG-55')).toContainText('hoanglong');
  await expect(page.getByRole('button', { name: 'Phục hồi' })).toBeDisabled();

  await pickTenant(page, page.locator('#restore-tenant').locator('xpath=ancestor::div[contains(@class,"ant-select")][1]'), 'bcphong');
  await expect(page.getByText('Thông tin đọc được từ tệp')).toBeVisible();
  await page.getByRole('button', { name: 'Phục hồi' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('GHI ĐÈ TOÀN BỘ');
  await expect(dialog.getByRole('cell', { name: 'Người dùng' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Tiếp tục' }).click();
  const confirm = dialog.getByRole('button', { name: 'Phục hồi' });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(/Gõ lại chính xác mã doanh nghiệp/).fill('bcphon');
  await dialog.getByRole('checkbox').check();
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(/Gõ lại chính xác mã doanh nghiệp/).fill('bcphong');
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  // Trước khi ghi đè, hệ thống tự sao lưu hiện trạng
  await expect(tableRows(page).first()).toContainText('Trước khi phục hồi');
});

test('Sao lưu: không kết nối được CSDL → báo lỗi kết nối; tải lại bản đã dọn → báo tệp đã dọn; tệp sai đuôi → báo sai định dạng', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/backups?tenantId=8');
  await page.getByRole('button', { name: 'Sao lưu ngay' }).click();
  await expect(msg(page, 'MSG-51')).toBeVisible();

  await page.goto('/admin/backups?tenantId=1');
  await page.locator('.ant-pagination-item-2').click();
  await expect(rowOf(page, 'Đã dọn tệp')).toHaveCount(1);
  await rowOf(page, 'Đã dọn tệp').getByRole('button', { name: 'Tải lại' }).click();
  await expect(msg(page, 'MSG-56')).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles({ name: 'anh.png', mimeType: 'image/png', buffer: Buffer.from('png') });
  await expect(msg(page, 'MSG-54')).toBeVisible();
});

test('Nhật ký nền tảng: lọc theo loại và doanh nghiệp, mở rộng dòng thấy trước → sau, không có nút sửa/xoá', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/audit-logs');
  // Đăng nhập vừa rồi đã ghi một dòng LOGIN
  await expect(tableRows(page).first()).toContainText('Đăng nhập');
  await expect(page.getByRole('button', { name: /^(Sửa|Xoá)$/ })).toHaveCount(0);

  await page.goto('/admin/audit-logs?action=TENANT_SUSPEND');
  await expect(tableRows(page)).toHaveCount(1);
  await tableRows(page).first().locator('.ant-table-row-expand-icon').click();
  await expect(page.getByText('ACTIVE → SUSPENDED · Lý do: Chậm thanh toán hai kỳ liên tiếp')).toBeVisible();

  await page.goto('/admin/audit-logs');
  await pickTenant(page, page.locator('#platform-audit-tenant').locator('xpath=ancestor::div[contains(@class,"ant-select")][1]'), 'hoanglong');
  await expect(page).toHaveURL(/tenant=2/);
  await expect(tableRows(page).first()).toContainText('Cảnh báo an ninh');
  await expect(tableRows(page)).toHaveCount(1);
});

test('Tài khoản quản trị: tạo tài khoản mới đăng nhập được; khoá thì không đăng nhập được nữa; không tự khoá mình; đặt lại mật khẩu → báo đã đặt lại', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/accounts');
  await expect(rowOf(page, 'sysadmin').getByRole('button', { name: 'Khoá' })).toBeDisabled();

  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  const drawer = page.locator('.ant-drawer');
  await drawer.getByLabel('Tên đăng nhập').fill('sysadmin');
  await drawer.getByLabel('Họ và tên').fill('Quản trị trùng tên');
  await drawer.getByLabel('Địa chỉ thư điện tử').fill('trung@sflow.local');
  await drawer.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(drawer.getByText('Giá trị sysadmin đã tồn tại')).toBeVisible();

  await drawer.getByLabel('Tên đăng nhập').fill('sa.moi');
  await drawer.getByLabel('Mật khẩu ban đầu').fill('Matkhau2026');
  await drawer.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(rowOf(page, 'sa.moi')).toContainText('Đang hoạt động');
  // Chờ ngăn kéo đóng hẳn — lớp mờ đang tắt dần nuốt cú bấm kế tiếp (thấy trên Firefox)
  await expect(drawer.locator('.ant-drawer-content')).toBeHidden();

  await logout(page);
  await loginPlatform(page, 'sa.moi', 'Matkhau2026');
  await logout(page);

  await loginPlatform(page);
  await page.goto('/admin/accounts');
  await rowOf(page, 'sa.moi').getByRole('button', { name: 'Khoá' }).click();
  const lockDialog = page.getByRole('dialog', { name: /Khoá tài khoản sa\.moi/ });
  await expect(lockDialog).toBeVisible();
  await lockDialog.getByRole('button', { name: 'Khoá' }).click();
  await expect(lockDialog).toBeHidden();
  await expect(rowOf(page, 'sa.moi')).toContainText('Đã khoá');

  await rowOf(page, 'sa.doimatkhau').getByRole('button', { name: 'Đặt lại mật khẩu' }).click();
  const resetDialog = page.getByRole('dialog', { name: /Đặt lại mật khẩu cho sa\.doimatkhau/ });
  await expect(resetDialog).toBeVisible();
  await resetDialog.getByRole('button', { name: 'Đặt lại mật khẩu' }).click();
  await expect(resetDialog).toBeHidden();
  await expect(msg(page, 'MSG-02')).toContainText('sa.new@sflow.local');

  await logout(page);
  await login(page, '/login', 'sa.moi', 'Matkhau2026');
  await expect(msg(page, 'MSG-12')).toBeVisible();
});

test('Kiểm chứng cô lập (doanh nghiệp): CSDL KHỚP, định danh của doanh nghiệp khác không tìm thấy, mã giả trên địa chỉ bị bỏ qua', async ({ page }) => {
  await loginTenantAdmin(page, TENANTS.bcphong.code);
  await page.goto('/t/bcphong/isolation-check');
  await expect(page.getByTestId('connected-db')).toHaveText('tenant_bcphong');
  await expect(page.getByTestId('isolation-verdict')).toHaveText('✓ KHỚP');

  await page.getByLabel('Định danh').fill('5821');
  await page.getByRole('button', { name: 'Thử', exact: true }).click();
  await expect(page.getByTestId('probe-result')).toContainText('tenant_bcphong');
  await expect(page.getByText('KHÔNG TÌM THẤY', { exact: true })).toBeVisible();

  await page.locator('.ant-select').filter({ has: page.locator('#probe-type') }).click();
  await page.locator('.ant-select-item-option[title="Người dùng"]').click();
  await page.getByLabel('Định danh').fill('1');
  await page.getByRole('button', { name: 'Thử', exact: true }).click();
  await expect(page.getByText('Định danh này thuộc chính doanh nghiệp của bạn')).toBeVisible();

  await page.getByLabel('Mã doanh nghiệp trên địa chỉ').fill('bcphong');
  await expect(page.getByText('Nhập mã khác mã doanh nghiệp của phiên.')).toBeVisible();
  await page.getByLabel('Mã doanh nghiệp trên địa chỉ').fill('hoanglong');
  await page.getByRole('button', { name: 'Gọi lại' }).click();
  await expect(page.getByTestId('path-result')).toContainText('hoanglong');
  await expect(page.getByTestId('path-result')).toContainText('Hệ thống vẫn phục vụ dữ liệu của bcphong');

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Xuất biên bản kiểm chứng' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^bien-ban-co-lap-bcphong-\d{8}-\d{4}\.pdf$/);
  await download.path();
});

test('Kiểm chứng cô lập (nền tảng): mã KD và tài khoản admin cùng tồn tại ở nhiều doanh nghiệp; người không phải quản trị doanh nghiệp → báo không đủ quyền', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/isolation-check');
  await expect(page.getByText('Bể kết nối doanh nghiệp đang mở')).toBeVisible();
  await page.getByLabel('Tên đăng nhập').fill('admin');
  await page.getByRole('button', { name: 'Đối chiếu' }).click();
  const result = page.getByTestId('collision-result');
  await expect(result).toContainText('bcphong');
  await expect(result).toContainText('hoanglong');
  await expect(result).toContainText('Hai bên cùng tồn tại, không xung đột');
  await logout(page);

  await login(page, tenantLogin(TENANTS.bcphong.code), USERS.manager);
  // Chờ đăng nhập xong rồi mới đổi trang — `goto` chen ngang lúc đang đăng nhập thì bị đưa về màn đăng nhập
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await page.goto('/t/bcphong/isolation-check');
  await expect(msg(page, 'MSG-30')).toBeVisible();
  await logout(page);

  // Doanh nghiệp vừa có người đăng nhập → bể kết nối của nó hiện ở khối ①, kèm trạng thái, tên và dung lượng CSDL
  await loginPlatform(page);
  await page.goto('/admin/isolation-check');
  const poolRow = page.getByRole('row').filter({ hasText: 'bcphong' });
  await expect(poolRow).toContainText('Đang hoạt động');
  await expect(poolRow).toContainText('tenant_bcphong');
  await expect(poolRow).toContainText(/\d+(,\d)? MB/);
});

test('chuông quản trị nền tảng: cảnh báo tính từ nguồn thật — sao lưu lỗi thêm cảnh báo mới, bấm mở trang Sao lưu chọn sẵn doanh nghiệp', async ({ page }) => {
  await loginPlatform(page);
  const bell = page.getByRole('button', { name: /^Thông báo/ });
  await bell.click();
  const panel = page.getByRole('list', { name: 'Cảnh báo nền tảng' });
  await expect(panel.getByRole('listitem')).toHaveCount(4);
  await page.keyboard.press('Escape');

  await page.goto('/admin/backups?tenantId=8');
  await page.getByRole('button', { name: 'Sao lưu ngay' }).click();
  await expect(msg(page, 'MSG-51')).toBeVisible();

  await page.reload();
  await bell.click();
  await expect(panel.getByRole('listitem')).toHaveCount(5);
  await panel.getByRole('button', { name: /Sao lưu vùng dữ liệu matketnoi/ }).click();
  await expect(page).toHaveURL(/\/admin\/backups\?tenantId=8$/);
});
