/**
 * Kiểm thử Gói dịch vụ và vòng đời doanh nghiệp (danh sách, tạo/sửa gói, khởi tạo, chi tiết, hợp đồng và các popup). Chạy trên dữ liệu mock.
 * Dữ liệu mẫu (testing/mocks/seed/master.ts): 3 gói đang bán Gói Tiêu chuẩn · Gói Chuyên nghiệp · Doanh nghiệp + gói ngừng bán DUNGTHU;
 * 10 tenant — id 2 hoanglong (Gói Chuyên nghiệp), id 3 congphong (Doanh nghiệp, 640 đơn tháng này), id 6 chamdut (chấm dứt 10 ngày trước),
 * id 8 matketnoi (không kết nối được), id 9 minhkhang (khởi tạo lỗi), id 10 dachamdut (chấm dứt 100 ngày trước).
 * Mỗi ca chạy trong ngữ cảnh trình duyệt mới nên dữ liệu mock luôn bắt đầu từ bản seed.
 */
import type { Page } from '@playwright/test';
import { readSheet } from 'read-excel-file/node';

import { MOCK_PASSWORD, PLATFORM_ADMIN, TENANTS, USERS } from '../fixtures/accounts';
import { login, tenantLogin, waitForMotionSettled } from '../fixtures/session';
import { expect, test } from '../fixtures/test';
import { logout } from '../fixtures/ui';

/** Mục trong danh sách thả xuống của antd Select — bản a11y của antd chỉ dựng vài `role=option` đầu, nên chọn theo `title` */
const selectOption = (page: Page, label: string) => page.locator(`.ant-select-item-option[title="${label}"]`);
const msg = (page: Page, code: string) => page.locator(`[data-msg-code="${code}"]`);
const tableRows = (page: Page) => page.locator('.ant-table-tbody tr.ant-table-row');
const rowOf = (page: Page, text: string) => tableRows(page).filter({ hasText: text });

async function loginPlatform(page: Page) {
  await login(page, '/login', PLATFORM_ADMIN);
  await expect(page).toHaveURL(/\/admin$/);
}

/** Điền bước 1 của trang Khởi tạo doanh nghiệp và sang bước 2 (mã được kiểm khi rời ô). */
async function fillProvisionInfo(page: Page, code: string, name: string) {
  await page.goto('/admin/tenants/new');
  await page.getByLabel('Mã doanh nghiệp').fill(code);
  await page.getByLabel('Tên doanh nghiệp').click();
  await page.getByLabel('Tên doanh nghiệp').fill(name);
  await page.getByLabel('Thư điện tử quản trị').fill(`admin@${code}.vn`);
}

/** Bước 2 của trang Khởi tạo doanh nghiệp: chọn gói, điền quản trị đầu tiên, tích điều khoản, xác nhận. */
async function confirmProvision(page: Page, packageName: string) {
  await page.getByRole('radio', { name: new RegExp(packageName) }).click();
  await page.getByLabel('Họ tên quản trị đầu tiên').fill('Lê Thành Đạt');
  await page.getByText('Doanh nghiệp đã đồng ý điều khoản').click();
  await page.getByRole('button', { name: 'Xác nhận khởi tạo' }).click();
}

test('tạo gói mới → hiện ở danh sách gói và chọn được khi khởi tạo doanh nghiệp; mã trùng → báo "giá trị đã tồn tại"', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/packages/new');
  await page.getByLabel('Mã gói').fill('standard');
  await page.getByLabel('Tên gói').fill('Gói trùng mã');
  await page.getByRole('button', { name: 'Lưu gói' }).click();
  // Lỗi gắn dưới ô mã (useServerFieldErrors) là chữ thường của câu "giá trị đã tồn tại", không phải khối MessageText
  await expect(page.getByText('Giá trị STANDARD đã tồn tại. Vui lòng nhập giá trị khác.')).toBeVisible();

  await page.getByLabel('Mã gói').fill('KHOINGHIEP');
  await page.getByLabel('Tên gói').fill('Khởi nghiệp');
  await page.getByRole('button', { name: 'Lưu gói' }).click();
  await expect(page).toHaveURL(/\/admin\/packages$/);
  await expect(rowOf(page, 'KHOINGHIEP')).toContainText('Khởi nghiệp');

  await fillProvisionInfo(page, 'thanhdat', 'Công ty TNHH Thành Đạt');
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await expect(page.getByRole('radio', { name: /Khởi nghiệp/ })).toBeVisible();
});

test('gói còn hợp đồng không có nút Xoá; ngừng bán qua popup xác nhận → không chọn được khi khởi tạo doanh nghiệp; bán lại → "Đã lưu thay đổi"', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/packages');
  const basic = rowOf(page, 'STANDARD');
  await expect(basic).toBeVisible();
  await expect(basic.getByRole('button', { name: /Xoá Gói/ })).toHaveCount(0);

  await basic.getByRole('button', { name: 'Ngừng bán' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ngừng bán gói dịch vụ' });
  await expect(dialog).toContainText('doanh nghiệp');
  await dialog.getByRole('button', { name: 'Ngừng bán' }).click();
  await expect(rowOf(page, 'STANDARD')).toHaveCount(0);

  await fillProvisionInfo(page, 'thanhdat', 'Công ty TNHH Thành Đạt');
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await expect(page.getByRole('radio', { name: /Gói Chuyên nghiệp/ })).toBeVisible();
  await expect(page.getByRole('radio', { name: /Gói Tiêu chuẩn/ })).toHaveCount(0);

  await page.goto('/admin/packages?sale=inactive');
  // Gói ngừng bán chưa từng có hợp đồng thì xoá được
  await expect(rowOf(page, 'DUNGTHU').getByRole('button', { name: /Xoá Gói/ })).toBeVisible();
  await rowOf(page, 'STANDARD').getByRole('button', { name: 'Bán lại' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
});

test('giảm hạn mức gói đang dùng → danh sách doanh nghiệp sẽ vượt, phải tích xác nhận mới lưu được; trần CPU, RAM của cụm CSDL nạp đúng', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/packages/2/edit');
  await expect(page.getByLabel('Tên gói')).toHaveValue('Gói Chuyên nghiệp');
  await expect(page.getByLabel('CPU (millicore)')).toHaveValue('500');
  await expect(page.getByLabel('RAM')).toHaveValue('512');
  await page.getByLabel('Số người dùng tối đa').fill('1');
  await page.getByRole('button', { name: 'Lưu gói' }).click();

  await expect(page.getByText(/doanh nghiệp đang dùng gói sẽ vượt hạn mức mới/)).toBeVisible();
  await expect(page.getByText(/\(hoanglong\)/)).toBeVisible();
  const save = page.getByRole('button', { name: 'Lưu gói' });
  await expect(save).toBeDisabled();

  await page.getByText('Tôi đã xem danh sách và vẫn muốn giảm hạn mức').click();
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page).toHaveURL(/\/admin\/packages$/);
});

test('khởi tạo doanh nghiệp mới: hiện vòng chờ và thanh tiến độ, chạy tới 100 % → quản trị đầu tiên đăng nhập được và bị ép đổi mật khẩu', async ({ page }) => {
  await loginPlatform(page);
  await fillProvisionInfo(page, 'thanhdat', 'Công ty TNHH Thành Đạt');
  await expect(page.getByLabel('Mã hợp lệ và chưa dùng')).toBeVisible();
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await confirmProvision(page, 'Gói Chuyên nghiệp');

  const bar = page.getByRole('progressbar', { name: 'Tiến độ khởi tạo' });
  await expect(bar).toBeVisible();
  await expect(page.getByText('Bạn vui lòng chờ trong giây lát…')).toBeVisible();
  await expect(page.getByText(/Hệ thống đang khởi tạo Công ty TNHH Thành Đạt/)).toBeVisible();
  await expect(page.getByText('Doanh nghiệp đã sẵn sàng')).toBeVisible({ timeout: 15_000 });
  await expect(bar).toHaveAttribute('aria-valuenow', '100');
  await expect(page.getByTestId('provision-percent')).toHaveText('100%');
  await expect(page.getByText('Đã xong cả 6 bước')).toBeVisible();
  await expect(page.getByText('Bạn vui lòng chờ trong giây lát…')).toHaveCount(0);

  await logout(page);

  await login(page, tenantLogin('thanhdat'), 'admin');
  await expect(page).toHaveURL(/\/t\/thanhdat\/first-login\/change-password/);
});

test('mã trùng → báo trùng mã, không sang bước 2; mã "loi-…" hỏng ở bước nạp dữ liệu nền → báo khởi tạo thất bại → chạy lại → hoạt động', async ({ page }) => {
  // Hai lần chạy khởi tạo giả lập (mỗi lần vài giây qua sáu bước) — giới hạn 30 giây mặc định không đủ khi máy chậm
  test.slow();
  await loginPlatform(page);
  await fillProvisionInfo(page, TENANTS.hoanglong.code, 'Công ty trùng mã');
  await expect(msg(page, 'MSG-63')).toBeVisible();
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await expect(page.getByLabel('Mã doanh nghiệp')).toBeVisible();
  await expect(page.getByRole('radio', { name: /Gói Chuyên nghiệp/ })).toHaveCount(0);

  await fillProvisionInfo(page, 'loi-thu', 'Công ty TNHH Thử Lỗi');
  await expect(page.getByLabel('Mã hợp lệ và chưa dùng')).toBeVisible();
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await confirmProvision(page, 'Gói Tiêu chuẩn');

  await expect(msg(page, 'MSG-64')).toBeVisible({ timeout: 15_000 });
  await expect(msg(page, 'MSG-64')).toContainText('Nạp dữ liệu nền');
  await expect(page.getByText('Dừng ở bước 4/6: Nạp dữ liệu nền — 37 quyền, 3 vai trò')).toBeVisible();
  await page.getByRole('button', { name: 'Chạy lại khởi tạo' }).click();
  const retry = page.getByRole('dialog');
  await retry.getByRole('button', { name: 'Chạy lại từ bước lỗi' }).click();
  await expect(retry.getByText('Khởi tạo thành công')).toBeVisible({ timeout: 15_000 });
});

test('tạm khoá hoanglong → người dùng đăng nhập bị báo doanh nghiệp đang tạm khoá → mở khoá → đăng nhập lại được', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/tenants');
  await rowOf(page, TENANTS.hoanglong.code).getByRole('button', { name: 'Tạm khoá' }).click();
  const dialog = page.getByRole('dialog', { name: 'Tạm khoá doanh nghiệp' });
  await dialog.getByLabel('Lý do').fill('Chậm thanh toán hoá đơn quý 3');
  await dialog.getByRole('button', { name: 'Tạm khoá' }).click();
  await expect(rowOf(page, TENANTS.hoanglong.code)).toContainText('Tạm khoá');

  await logout(page);
  await login(page, tenantLogin(TENANTS.hoanglong.code), USERS.admin);
  await expect(msg(page, 'MSG-13')).toBeVisible();

  await loginPlatform(page);
  await page.goto('/admin/tenants');
  await rowOf(page, TENANTS.hoanglong.code).getByRole('button', { name: 'Mở khoá' }).click();
  await page.getByRole('dialog', { name: 'Mở khoá doanh nghiệp' }).getByRole('button', { name: 'Mở khoá' }).click();
  await expect(rowOf(page, TENANTS.hoanglong.code)).toContainText('Đang hoạt động');

  await logout(page);
  await login(page, tenantLogin(TENANTS.hoanglong.code), USERS.admin);
  await expect(page).toHaveURL(/\/t\/hoanglong$/);
});

test('chấm dứt phải gõ đúng mã; chưa đủ 90 ngày thì nút xoá dữ liệu khoá; đủ 90 ngày thì xoá qua hai bước', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/tenants/2');
  await page.getByRole('button', { name: 'Chấm dứt' }).click();
  const terminate = page.getByRole('dialog', { name: 'Chấm dứt doanh nghiệp' });
  await terminate.getByLabel('Lý do').fill('Doanh nghiệp không gia hạn hợp đồng');
  const confirmTerminate = terminate.getByRole('button', { name: 'Chấm dứt' });
  await terminate.getByLabel(/Gõ lại mã/).fill('hoanglon');
  await expect(confirmTerminate).toBeDisabled();
  await terminate.getByLabel(/Gõ lại mã/).fill(TENANTS.hoanglong.code);
  await confirmTerminate.click();
  await expect(terminate).toBeHidden();
  await expect(page.getByRole('main')).toContainText('Đã chấm dứt');

  await page.goto('/admin/tenants/6');
  await expect(page.getByRole('button', { name: 'Xoá dữ liệu' })).toBeDisabled();

  await page.goto('/admin/tenants/10');
  await page.getByRole('button', { name: 'Xoá dữ liệu' }).click();
  const deletion = page.getByRole('dialog', { name: 'Xoá dữ liệu doanh nghiệp' });
  await expect(deletion).toContainText('Sẽ mất:');
  await deletion.getByRole('button', { name: 'Tiếp tục' }).click();
  await deletion.getByLabel('Lý do').fill('Hết thời hạn lưu giữ 90 ngày');
  await deletion.getByLabel(/Gõ lại mã/).fill('dachamdut');
  await deletion.getByRole('button', { name: 'Xoá vĩnh viễn' }).click();
  await expect(msg(page, 'MSG-03')).toBeVisible();
});

test('Hợp đồng: gia hạn 2 chu kỳ thêm một kỳ, kỳ cũ giữ nguyên; đổi sang gói nhỏ hơn mức đang dùng → popup cảnh báo vượt hạn mức', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/tenants/3/subscriptions');
  await expect(tableRows(page).first()).toBeVisible();
  const before = await tableRows(page).count();

  await page.getByLabel('Số chu kỳ').click({ force: true });
  await selectOption(page, '2 chu kỳ (24 tháng)').click();
  await expect(page.getByLabel('Giá chốt')).toHaveValue('20.000.000');
  await page.getByRole('button', { name: 'Tạo kỳ mới' }).click();
  await expect(tableRows(page)).toHaveCount(before + 1);

  await page.getByText('Chuyển sang gói khác').click();
  await page.getByLabel('Gói mới').click({ force: true });
  await selectOption(page, 'Gói Tiêu chuẩn').click();
  const overLimit = page.getByRole('dialog', { name: /có hạn mức thấp hơn mức đang dùng/ });
  await expect(overLimit).toBeVisible();
  const confirm = overLimit.getByRole('button', { name: 'Vẫn đổi gói' });
  await expect(confirm).toBeDisabled();
  await overLimit.getByText('Tôi hiểu và vẫn muốn đổi gói').click();
  await confirm.click();
  await expect(page.getByText('Đã xác nhận đổi sang gói có hạn mức thấp hơn mức đang dùng.')).toBeVisible();
});

test('Hợp đồng: đã gia hạn trước một kỳ chưa tới rồi nâng gói giữa kỳ → kỳ mới chạy từ hôm nay tới hết kỳ đang chạy, giá là phần chênh lệch theo số ngày còn lại; kỳ gia hạn trước giữ nguyên gói đã mua', async ({ page }) => {
  // Hôm nay 15/12/2026: kỳ đang chạy của Hoàng Long (Gói Chuyên nghiệp) 01/09/2026 – 31/08/2027 dài 365 ngày, còn 260 ngày.
  // Nâng lên gói Doanh nghiệp: (10.000.000 − 3.500.000) × 260 ÷ 365 = 4.630.137 đồng.
  await page.clock.setFixedTime(new Date('2026-12-15T09:00:00'));
  await loginPlatform(page);
  await page.goto('/admin/tenants/2/subscriptions');
  await expect(tableRows(page)).toHaveCount(1);

  await page.getByRole('button', { name: 'Tạo kỳ mới' }).click();
  await expect(tableRows(page)).toHaveCount(2);
  const renewed = rowOf(page, '01/09/2027');
  await expect(renewed).toContainText('31/08/2028');

  await page.getByText('Chuyển sang gói khác').click();
  await page.getByLabel('Gói mới').click({ force: true });
  await selectOption(page, 'Doanh nghiệp').click();
  const newTermDates = page.locator('.ant-form-item-label').filter({ hasText: 'Từ ngày:' });
  await expect(newTermDates).toContainText('Từ ngày: 15/12/2026');
  await expect(newTermDates).toContainText('Đến ngày: 31/08/2027');
  await expect(page.getByText('Nâng gói giữa kỳ: kỳ mới chạy từ hôm nay tới hết kỳ hiện tại')).toBeVisible();
  await expect(page.getByLabel('Giá chốt')).toHaveValue('4.630.137');

  await page.getByRole('button', { name: 'Tạo kỳ mới' }).click();
  await expect(tableRows(page)).toHaveCount(3);
  const upgrade = rowOf(page, 'Doanh nghiệp');
  await expect(upgrade).toContainText('15/12/2026');
  await expect(upgrade).toContainText('31/08/2027');
  await expect(upgrade).toContainText('4.630.137');
  await expect(rowOf(page, '01/09/2026')).toContainText('Đã huỷ');
  await expect(renewed).toContainText('Gói Chuyên nghiệp');
  await expect(renewed).toContainText('Chờ hiệu lực');
});

test('Danh sách doanh nghiệp: thứ tự mặc định đưa doanh nghiệp khởi tạo lỗi lên đầu; các tab theo nhóm trạng thái có số đếm, đổi tab giữ ô tìm; địa chỉ cũ lọc "Khởi tạo lỗi" mở tab Cần xử lý', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/tenants');
  await expect(tableRows(page).first()).toContainText('minhkhang');
  await expect(page.getByRole('tab', { name: 'Tất cả (10)' })).toBeVisible();

  await page.getByRole('tab', { name: 'Cần xử lý (1)' }).click();
  await expect(page).toHaveURL(/tab=attention/);
  await expect(tableRows(page)).toHaveCount(1);
  await expect(tableRows(page).first()).toContainText('Khởi tạo lỗi');

  await page.getByRole('tab', { name: 'Đang hoạt động (6)' }).click();
  await page.getByLabel('Mã hoặc tên doanh nghiệp').fill('phong');
  await expect(tableRows(page)).toHaveCount(2);
  await page.getByRole('tab', { name: 'Đã chấm dứt (2)' }).click();
  await expect(page).toHaveURL(/tab=terminated/);
  await expect(page).toHaveURL(/q=phong/);
  await expect(page.getByText('Không có bản ghi nào khớp bộ lọc hiện tại.')).toBeVisible();

  // Liên kết từ bảng điều khiển vẫn dùng ?status= — mở đúng tab, kèm thẻ lọc trạng thái
  await page.goto('/admin/tenants?status=PROVISION_FAILED');
  await expect(page.getByRole('tab', { name: 'Cần xử lý (1)' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Trạng thái: Khởi tạo lỗi')).toBeVisible();
  await expect(tableRows(page)).toHaveCount(1);
});

test('Danh sách doanh nghiệp: chấm dứt từ menu của dòng; xoá dữ liệu doanh nghiệp chấm dứt chưa đủ 90 ngày thì báo ngày được xoá, đủ 90 ngày thì xoá qua hai bước', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/tenants');

  await page.getByRole('button', { name: `Thao tác khác với ${TENANTS.hoanglong.code}` }).click();
  await page.getByRole('menuitem', { name: 'Chấm dứt' }).click();
  const terminate = page.getByRole('dialog', { name: 'Chấm dứt doanh nghiệp' });
  await terminate.getByLabel('Lý do').fill('Doanh nghiệp không gia hạn hợp đồng');
  await terminate.getByLabel(/Gõ lại mã/).fill(TENANTS.hoanglong.code);
  await terminate.getByRole('button', { name: 'Chấm dứt' }).click();
  await expect(terminate).toBeHidden();
  await expect(rowOf(page, TENANTS.hoanglong.code)).toContainText('Đã chấm dứt');
  await expect(page.getByRole('tab', { name: 'Đã chấm dứt (3)' })).toBeVisible();

  await page.getByRole('button', { name: 'Thao tác khác với chamdut' }).click();
  await page.getByRole('menuitem', { name: 'Xoá dữ liệu' }).click();
  const notYet = page.getByRole('dialog', { name: 'Xoá dữ liệu', exact: true });
  await expect(notYet.locator('[data-msg-code="MSG-65"]')).toBeVisible();
  await notYet.getByRole('button', { name: 'Đóng' }).click();
  await expect(notYet).toBeHidden();

  await page.getByRole('button', { name: 'Thao tác khác với dachamdut' }).click();
  await page.getByRole('menuitem', { name: 'Xoá dữ liệu' }).click();
  const deletion = page.getByRole('dialog', { name: 'Xoá dữ liệu doanh nghiệp' });
  await expect(deletion).toContainText('Sẽ mất:');
  // Hộp chờ tải vừa đóng, popup xoá đang phóng to — Firefox bấm lúc đó dễ trúng lớp nền làm đóng popup
  await waitForMotionSettled(page);
  await deletion.getByRole('button', { name: 'Tiếp tục' }).click();
  await deletion.getByLabel('Lý do').fill('Hết thời hạn lưu giữ 90 ngày');
  await deletion.getByLabel(/Gõ lại mã/).fill('dachamdut');
  await deletion.getByRole('button', { name: 'Xoá vĩnh viễn' }).click();
  await expect(msg(page, 'MSG-03')).toBeVisible();
});

test('Danh sách doanh nghiệp: Xuất Excel lấy đúng các doanh nghiệp của tab đang mở, tên tệp theo ngày', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/tenants?tab=terminated');
  await expect(tableRows(page)).toHaveCount(2);

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Xuất Excel' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^doanh-nghiep-\d{4}-\d{2}-\d{2}\.xlsx$/);
  const [header, ...lines] = await readSheet(await download.path());
  expect(header).toEqual(['Mã', 'Tên doanh nghiệp', 'Gói', 'Người dùng', 'Ngày hiệu lực', 'Hết hạn', 'Trạng thái', 'Phiên bản cấu trúc', 'Lý do khởi tạo lỗi']);
  expect(lines.map((line) => line[0]).sort()).toEqual(['chamdut', 'dachamdut']);
  expect(lines.every((line) => line[6] === 'Đã chấm dứt')).toBe(true);
});

test('tab Kết nối dữ liệu: mật khẩu luôn che; kiểm tra doanh nghiệp mất kết nối → báo "không kết nối được", không lộ lỗi thô', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/tenants/8');
  await page.getByRole('tab', { name: 'Kết nối dữ liệu' }).click();
  const panel = page.getByRole('tabpanel');
  await expect(panel).toContainText('••••••••');
  await expect(panel).not.toContainText(MOCK_PASSWORD);

  await panel.getByRole('button', { name: 'Kiểm tra kết nối' }).click();
  await expect(msg(page, 'MSG-51')).toBeVisible();
  await expect(panel).not.toContainText(/Exception|ECONN|SQLSTATE|Communications link/i);
});
