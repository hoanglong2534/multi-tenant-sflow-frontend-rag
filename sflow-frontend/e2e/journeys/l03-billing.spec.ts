/**
 * Kiểm thử Hoá đơn và thanh toán (danh sách, chi tiết, lập hoá đơn, trang thanh toán, kết quả, hoá đơn của doanh nghiệp).
 * Chạy trên dữ liệu mock với cổng thanh toán giả
 * `/dev/mock-gateway` (chỉ có khi chạy dev). Dữ liệu mẫu (testing/mocks/seed/invoices.ts): HD-202610-0001 của bcphong
 * chờ thanh toán (khoá 1) · HD-202610-0002 của tamkhoa đã huỷ — kỳ của tamkhoa lập lại được · HD-202610-0003 đang xử lý đã
 * quá thời hạn giao dịch, có một lần gọi ngược sai chữ ký (khoá 3) · HD-202609-0001 của congphong thất bại, quá hạn ·
 * HD-202609-0002 của sapmo quá hạn.
 * Mỗi ca chạy trong ngữ cảnh trình duyệt mới nên dữ liệu luôn bắt đầu từ bản seed.
 */
import type { Page } from '@playwright/test';

import { PLATFORM_ADMIN, TENANTS, USERS } from '../fixtures/accounts';
import { login, tenantLogin } from '../fixtures/session';
import { expect, test } from '../fixtures/test';
import { logout } from '../fixtures/ui';

const msg = (page: Page, code: string) => page.locator(`[data-msg-code="${code}"]`);
const tableRows = (page: Page) => page.locator('.ant-table-tbody tr.ant-table-row');
const rowOf = (page: Page, text: string) => tableRows(page).filter({ hasText: text });
/** Khoảng ngày lập đủ rộng để thấy mọi hoá đơn mẫu (mặc định danh sách hoá đơn chỉ lọc tháng hiện tại). */
const ALL_INVOICES = '/admin/invoices?from=2025-01-01&to=2026-12-31';

async function loginPlatform(page: Page) {
  await login(page, '/login', PLATFORM_ADMIN);
  await expect(page).toHaveURL(/\/admin$/);
}

async function loginTenantAdmin(page: Page, code: string) {
  await login(page, tenantLogin(code), USERS.admin);
  await expect(page).toHaveURL(new RegExp(`/t/${code}$`));
}

/** Chọn doanh nghiệp trong ô tìm có gợi ý của popup lập hoá đơn — gõ mã để lọc vì danh sách thả xuống chỉ dựng vài mục đầu. */
async function pickTenantInDialog(page: Page, code: string) {
  await page.getByRole('dialog').locator('.ant-select').first().click();
  await page.keyboard.type(code);
  await page.locator('.ant-select-item-option').filter({ hasText: `(${code})` }).click();
}

/** Quản trị doanh nghiệp bcphong mở trang hoá đơn của doanh nghiệp, bấm *Thanh toán* HD-202610-0001. Trả địa chỉ trang thanh toán. */
async function openPaymentPage(page: Page): Promise<string> {
  await loginTenantAdmin(page, TENANTS.bcphong.code);
  await page.goto('/t/bcphong/billing?tab=invoices');
  await rowOf(page, 'HD-202610-0001').getByRole('button', { name: 'Thanh toán' }).click();
  await expect(page).toHaveURL(/\/pay\/HD-202610-0001\?exp=\d+&sig=/);
  await expect(page.getByText('1.000.000 VND')).toBeVisible();
  return page.url();
}

/** Từ trang thanh toán bấm *Tiến hành thanh toán* rồi chọn một kết quả ở cổng giả; chờ quay về trang kết quả. */
async function payThroughGateway(page: Page, outcome: string) {
  await page.getByRole('button', { name: 'Tiến hành thanh toán' }).click();
  await expect(page).toHaveURL(/\/dev\/mock-gateway\?/);
  await page.getByRole('button', { name: outcome }).click();
  await expect(page).toHaveURL(/\/pay\/HD-202610-0001\/result\?/);
}

test('lập hoá đơn cho kỳ chưa có → báo đã lập, hiện ở danh sách hoá đơn; tab khác lập trước cùng kỳ → báo kỳ đã có hoá đơn', async ({ page, context }) => {
  // Hai thẻ trình duyệt, mỗi thẻ nạp cả ứng dụng rồi tải lại trang — trên Firefox chạy sát giới hạn 30 giây
  test.slow();
  await loginPlatform(page);
  await page.goto(ALL_INVOICES);
  await page.getByRole('button', { name: 'Lập hoá đơn' }).first().click();
  await pickTenantInDialog(page, 'tamkhoa');
  await expect(page.getByRole('dialog')).toContainText('Kỳ 1 · Gói Tiêu chuẩn');

  // Một tab khác (cùng phiên, cùng dữ liệu) lập hoá đơn cho đúng kỳ đó trước
  const other = await context.newPage();
  await other.goto(ALL_INVOICES);
  await other.getByRole('button', { name: 'Lập hoá đơn' }).first().click();
  await pickTenantInDialog(other, 'tamkhoa');
  await other.getByRole('dialog').getByRole('button', { name: 'Lập hoá đơn' }).click();
  await expect(msg(other, 'MSG-05')).toBeVisible();
  await expect(msg(other, 'MSG-05')).toContainText('quantri@tamkhoa.vn');
  await other.close();

  await page.getByRole('dialog').getByRole('button', { name: 'Lập hoá đơn' }).click();
  await expect(page.getByRole('dialog').locator('[data-msg-code="MSG-67"]')).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('link', { name: /Xem hoá đơn HD-/ })).toBeVisible();

  await page.reload();
  await expect(rowOf(page, 'Công ty TNHH Tạm Khoá').filter({ hasText: 'Chờ thanh toán' })).toHaveCount(1);
});

test('quản trị nền tảng gia hạn rồi lập hoá đơn từ dòng kỳ mới → quản trị doanh nghiệp tự kéo thông báo hoá đơn mới, thấy ở trang hoá đơn của doanh nghiệp', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/tenants/2/subscriptions');
  await page.getByRole('button', { name: 'Tạo kỳ mới' }).click();
  await expect(tableRows(page)).toHaveCount(2);
  await tableRows(page).first().getByRole('button', { name: 'Lập hoá đơn' }).click();
  const dialog = page.getByRole('dialog', { name: 'Lập hoá đơn cho kỳ hợp đồng' });
  await expect(dialog).toContainText('Công ty Cổ phần Hoàng Long (hoanglong)');
  await expect(dialog).toContainText('Kỳ 2 · Gói Chuyên nghiệp');
  await dialog.getByRole('button', { name: 'Lập hoá đơn' }).click();
  await expect(msg(page, 'MSG-05')).toBeVisible();
  // Chờ popup đóng hẳn — lớp mờ đang tắt dần có thể nuốt cú bấm menu tài khoản (gặp trên Firefox)
  await expect(dialog).toBeHidden();
  const invoiceNo = (await tableRows(page).first().getByRole('button', { name: /^HD-/ }).textContent())?.trim() ?? '';
  expect(invoiceNo).toMatch(/^HD-\d{6}-\d{4}$/);
  await logout(page);

  await loginTenantAdmin(page, TENANTS.hoanglong.code);
  await page.getByRole('button', { name: /^Thông báo/ }).click();
  await expect(page.getByRole('list', { name: 'Thông báo' })).toContainText(`Hoá đơn ${invoiceNo}`);
  await page.goto('/t/hoanglong/billing?tab=invoices');
  await expect(rowOf(page, invoiceNo)).toContainText('Chờ thanh toán');
  await expect(page.getByRole('tab', { name: 'Hoá đơn (1 chưa thanh toán)' })).toBeVisible();
});

test('trang hoá đơn doanh nghiệp → trang thanh toán → cổng giả thành công → trang kết quả kèm hạn mới; quản trị nền tảng thấy PAID; mở lại trang thanh toán → đã thanh toán trước đó', async ({ page }) => {
  const payUrl = await openPaymentPage(page);
  await payThroughGateway(page, 'Thanh toán thành công');
  await expect(page.getByText('Thanh toán thành công. Dịch vụ của doanh nghiệp đã được gia hạn tới 31/08/2027.')).toBeVisible();

  await page.goto(payUrl);
  await expect(page).toHaveURL(/\/pay\/HD-202610-0001\/result\?exp=/);
  await expect(page.getByText('Hoá đơn này đã được thanh toán trước đó.')).toBeVisible();

  await loginPlatform(page);
  await page.goto('/admin/invoices/1');
  await expect(page.getByRole('main')).toContainText('Đã thanh toán');
  await expect(rowOf(page, 'SF')).toContainText('Thành công');
});

test('cổng giả thất bại → trang kết quả thất bại kèm mã 24 → *Thử lại* về trang thanh toán và trả được', async ({ page }) => {
  await openPaymentPage(page);
  await payThroughGateway(page, 'Thất bại / khách huỷ');
  await expect(page.getByText('Giao dịch không thành công.', { exact: false })).toBeVisible();
  await expect(page.getByText('Mã kết quả do cổng thanh toán trả về: 24')).toBeVisible();

  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page).toHaveURL(/\/pay\/HD-202610-0001\?exp=/);
  await payThroughGateway(page, 'Thanh toán thành công');
  await expect(page.getByText(/Thanh toán thành công/)).toBeVisible();
});

test('cổng gọi ngược chậm → trang kết quả "đang đối soát" → tải lại sau khi cổng gọi → thành công', async ({ page }) => {
  await openPaymentPage(page);
  await payThroughGateway(page, 'Thành công, gọi ngược chậm');
  await expect(page.getByText(/Chúng tôi đang xác nhận giao dịch với ngân hàng/)).toBeVisible();
  await expect(async () => {
    await page.getByRole('button', { name: 'Tải lại trang' }).click();
    await expect(page.getByText(/Thanh toán thành công/)).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
});

test('gọi ngược sai chữ ký → hoá đơn không đổi, chi tiết hoá đơn cảnh báo nghi vấn → đánh dấu đã thu cần ghi chú → đã thanh toán', async ({ page }) => {
  await openPaymentPage(page);
  await payThroughGateway(page, 'Gọi ngược sai chữ ký');
  await expect(page.getByText(/Chúng tôi đang xác nhận giao dịch với ngân hàng/)).toBeVisible();

  await loginPlatform(page);
  await page.goto('/admin/invoices/1');
  await expect(page.getByText('Có 1 lần gọi ngược không hợp lệ cho hoá đơn này. Trạng thái hoá đơn không bị thay đổi.')).toBeVisible();
  await expect(page.getByRole('main')).toContainText('Đang xử lý');

  await page.getByRole('button', { name: 'Đánh dấu đã thu' }).click();
  const dialog = page.getByRole('dialog', { name: 'Đánh dấu đã thu thủ công' });
  await dialog.getByRole('button', { name: 'Đánh dấu đã thu' }).click();
  await expect(dialog.getByText('Nhập lý do.')).toBeVisible();
  await dialog.getByLabel('Ghi chú đối soát').fill('Đã đối soát sao kê ngân hàng NCB ngày 14/10');
  await dialog.getByRole('button', { name: 'Đánh dấu đã thu' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('main')).toContainText('Đã thanh toán');
});

test('khách bỏ dở ở cổng thanh toán (bấm Quay lại) → trang thanh toán báo giờ được thanh toán lại, nút khoá; trang Hợp đồng và hoá đơn khoá nút Thanh toán; qua 15 phút → nhãn "Chờ thanh toán lại", trả lại được', async ({ page }) => {
  // Đồng hồ giả để tua nhanh 15 phút chờ kết quả giao dịch; thời gian vẫn trôi bình thường cho tới lúc tua
  await page.clock.install();
  await openPaymentPage(page);
  await page.getByRole('button', { name: 'Tiến hành thanh toán' }).click();
  await expect(page).toHaveURL(/\/dev\/mock-gateway\?/);
  await page.goBack();
  await expect(page).toHaveURL(/\/pay\/HD-202610-0001\?exp=/);
  await expect(page.getByText(/Có thể thanh toán lại từ \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tiến hành thanh toán' })).toBeDisabled();

  await page.goto('/t/bcphong/billing?tab=invoices');
  const row = rowOf(page, 'HD-202610-0001');
  await expect(row).toContainText('Đang xử lý');
  await expect(row.getByRole('button', { name: 'Thanh toán' })).toBeDisabled();

  await page.clock.fastForward('16:00');
  await page.reload();
  await expect(row).toContainText('Chờ thanh toán lại');
  await row.getByRole('button', { name: 'Thanh toán' }).click();
  await expect(page).toHaveURL(/\/pay\/HD-202610-0001\?exp=/);
  await expect(page.getByRole('button', { name: 'Tiến hành thanh toán' })).toBeEnabled();
});

test('hoá đơn đang xử lý đã quá thời hạn giao dịch (khách bỏ dở ở cổng) → hiện "Chờ thanh toán lại"; quản trị nền tảng huỷ được', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/invoices/3');
  await expect(page.getByRole('main')).toContainText('Chờ thanh toán lại');
  await page.getByRole('button', { name: 'Huỷ hoá đơn' }).click();
  const dialog = page.getByRole('dialog', { name: 'Huỷ hoá đơn' });
  await dialog.getByLabel('Lý do').fill('Khách bỏ dở ở cổng thanh toán, lập lại hoá đơn mới');
  await dialog.getByRole('button', { name: 'Huỷ hoá đơn' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('main')).toContainText('Đã huỷ');
});

test('trang thanh toán: sửa chữ ký → báo "không tìm thấy" (không nêu hoá đơn có tồn tại); huỷ hoá đơn → mở lại liên kết → báo hoá đơn đã huỷ', async ({ page }) => {
  const payUrl = await openPaymentPage(page);
  await page.goto(payUrl.replace(/sig=[^&]+/, 'sig=00000000'));
  await expect(msg(page, 'MSG-32')).toBeVisible();
  await expect(page.getByText('HD-202610-0001')).toHaveCount(0);

  await loginPlatform(page);
  await page.goto(ALL_INVOICES);
  await rowOf(page, 'HD-202610-0001').getByRole('button', { name: 'Huỷ hoá đơn HD-202610-0001' }).click();
  const dialog = page.getByRole('dialog', { name: 'Huỷ hoá đơn' });
  await dialog.getByLabel('Lý do').fill('Doanh nghiệp đề nghị lập lại theo giá mới');
  await dialog.getByRole('button', { name: 'Huỷ hoá đơn' }).click();
  await expect(rowOf(page, 'HD-202610-0001')).toContainText('Đã huỷ');

  await page.goto(payUrl);
  await expect(msg(page, 'MSG-68')).toBeVisible();
});

test('Danh sách hoá đơn: quá hạn lên đầu, lọc trạng thái, gửi lại thư → báo đã gửi, thẻ Thất bại lọc đúng', async ({ page }) => {
  await loginPlatform(page);
  await page.goto(ALL_INVOICES);
  // Hoá đơn mẫu có ngày cố định nên hoá đơn nào quá hạn tuỳ ngày chạy — chỉ kiểm dòng đầu là hoá đơn quá hạn
  await expect(tableRows(page).first()).toContainText('Quá hạn');
  await expect(rowOf(page, 'HD-202609-0002')).toContainText('Quá hạn');

  await rowOf(page, 'HD-202610-0001').getByRole('button', { name: 'Gửi lại thư thanh toán hoá đơn HD-202610-0001' }).click();
  await expect(msg(page, 'MSG-04')).toContainText('quantri@bcphong.vn');

  await page.getByRole('button', { name: /^Thất bại/ }).click();
  await expect(page).toHaveURL(/status=FAILED/);
  await expect(tableRows(page)).toHaveCount(1);
  await expect(tableRows(page).first()).toContainText('HD-202609-0001');
});

test('Danh sách hoá đơn: bấm ngày đầu rồi ngày cuối trên lịch chọn khoảng → ô giữ đúng khoảng vừa chọn, bảng chỉ còn hoá đơn lập trong khoảng đó', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/invoices?from=2026-09-01&to=2026-10-31');
  await expect(rowOf(page, 'HD-202609-0002')).toBeVisible();

  const inputs = page.locator('.ant-picker-range input');
  await inputs.first().click();
  const calendar = page.locator('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden)');
  await expect(calendar).toBeVisible();
  const day = (iso: string) => calendar.locator(`td.ant-picker-cell-in-view[title="${iso}"]`);
  await day('2026-10-01').click();
  // Chọn xong ngày đầu, lịch phải giữ ngày đó và chờ chọn ngày cuối — không quay về khoảng cũ
  await expect(inputs.first()).toHaveValue('01/10/2026');
  await day('2026-10-31').click();

  await expect(page).toHaveURL(/from=2026-10-01&to=2026-10-31/);
  await expect(inputs.first()).toHaveValue('01/10/2026');
  await expect(inputs.last()).toHaveValue('31/10/2026');
  await expect(rowOf(page, 'HD-202610-0001')).toBeVisible();
  await expect(rowOf(page, 'HD-202609-0002')).toHaveCount(0);
});

test('Hợp đồng và hoá đơn của doanh nghiệp: chỉ quản trị doanh nghiệp mở được, chỉ thấy hoá đơn của mình, tải được PDF; quản lý → báo không đủ quyền', async ({ page }) => {
  await loginTenantAdmin(page, TENANTS.bcphong.code);
  await page.goto('/t/bcphong/billing?tab=invoices');
  await expect(tableRows(page)).toHaveCount(2);
  await expect(page.getByText('HD-202608-0001')).toHaveCount(0);

  const downloadPromise = page.waitForEvent('download');
  await rowOf(page, 'HD-202508-0001').getByRole('button', { name: 'Tải hoá đơn PDF' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('HD-202508-0001.pdf');
  // Edge đóng cả trình duyệt nếu ngữ cảnh đóng khi tệp còn đang tải — chờ tải xong
  await download.path();

  await logout(page);
  await login(page, tenantLogin(TENANTS.bcphong.code), USERS.manager);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await page.goto('/t/bcphong/billing');
  await expect(msg(page, 'MSG-30')).toBeVisible();
});

test('tab Hoá đơn của chi tiết doanh nghiệp có dữ liệu; dòng kỳ chưa có hoá đơn ở trang hợp đồng mở popup lập hoá đơn đã điền sẵn kỳ', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/tenants/1');
  await page.getByRole('tab', { name: 'Hoá đơn' }).click();
  await expect(page.getByRole('tabpanel')).toContainText('HD-202610-0001');
  await expect(page.getByRole('tabpanel')).toContainText('HD-202508-0001');

  await page.goto('/admin/tenants/4/subscriptions');
  await tableRows(page).first().getByRole('button', { name: 'Lập hoá đơn' }).click();
  const dialog = page.getByRole('dialog', { name: 'Lập hoá đơn cho kỳ hợp đồng' });
  await expect(dialog).toContainText('Công ty TNHH Tạm Khoá (tamkhoa)');
  await expect(dialog).toContainText('Kỳ 1 · Gói Tiêu chuẩn');
  await expect(dialog.getByLabel('Số tiền')).toHaveValue('1.000.000');
});
