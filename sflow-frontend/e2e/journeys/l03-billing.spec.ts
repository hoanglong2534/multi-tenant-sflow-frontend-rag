/**
 * Lô L03 — Tài chính (MOD-03b: SCR-17, 18, 19, 20, 66, popup SCR-17-M1). Chạy trên dữ liệu mock với cổng thanh toán giả
 * `/dev/mock-gateway` (chỉ có khi chạy dev). Dữ liệu mẫu (testing/mocks/seed/invoices.ts): HD-202610-0001 của bcphong
 * chờ thanh toán (khoá 1) · HD-202610-0002 của tamkhoa đã huỷ — kỳ của tamkhoa lập lại được · HD-202610-0003 có một lần
 * gọi ngược sai chữ ký (khoá 3) · HD-202609-0001 của congphong thất bại, quá hạn · HD-202609-0002 của sapmo quá hạn.
 * Mỗi ca chạy trong ngữ cảnh trình duyệt mới nên dữ liệu luôn bắt đầu từ bản seed.
 */
import { expect, test, type Page } from '@playwright/test';

import { PLATFORM_ADMIN, TENANTS, USERS } from '../fixtures/accounts';
import { login, tenantLogin } from '../fixtures/session';

const msg = (page: Page, code: string) => page.locator(`[data-msg-code="${code}"]`);
const tableRows = (page: Page) => page.locator('.ant-table-tbody tr.ant-table-row');
const rowOf = (page: Page, text: string) => tableRows(page).filter({ hasText: text });
/** Khoảng ngày lập đủ rộng để thấy mọi hoá đơn mẫu (mặc định SCR-17 chỉ lọc tháng hiện tại). */
const ALL_INVOICES = '/admin/invoices?from=2025-01-01&to=2026-12-31';

async function loginPlatform(page: Page) {
  await login(page, '/login', PLATFORM_ADMIN);
  await expect(page).toHaveURL(/\/admin$/);
}

async function loginTenantAdmin(page: Page, code: string) {
  await login(page, tenantLogin(code), USERS.admin);
  await expect(page).toHaveURL(new RegExp(`/t/${code}$`));
}

async function logout(page: Page) {
  await page.getByRole('button', { name: 'Tài khoản' }).click();
  await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  await expect(page).toHaveURL(/\/login$/);
}

/** Chọn doanh nghiệp trong ô tìm có gợi ý của popup SCR-17-M1 — gõ mã để lọc vì danh sách thả xuống chỉ dựng vài mục đầu. */
async function pickTenantInDialog(page: Page, code: string) {
  await page.getByRole('dialog').locator('.ant-select').first().click();
  await page.keyboard.type(code);
  await page.locator('.ant-select-item-option').filter({ hasText: `(${code})` }).click();
}

/** Tenant Admin bcphong mở SCR-66 tab Hoá đơn, bấm *Thanh toán* HD-202610-0001 → SCR-19. Trả địa chỉ trang thanh toán. */
async function openPaymentPage(page: Page): Promise<string> {
  await loginTenantAdmin(page, TENANTS.bcphong.code);
  await page.goto('/t/bcphong/billing?tab=invoices');
  await rowOf(page, 'HD-202610-0001').getByRole('button', { name: 'Thanh toán' }).click();
  await expect(page).toHaveURL(/\/pay\/HD-202610-0001\?exp=\d+&sig=/);
  await expect(page.getByText('1.500.000 VND')).toBeVisible();
  return page.url();
}

/** Từ SCR-19 bấm *Tiến hành thanh toán* rồi chọn một kết quả ở cổng giả; chờ quay về SCR-20. */
async function payThroughGateway(page: Page, outcome: string) {
  await page.getByRole('button', { name: 'Tiến hành thanh toán' }).click();
  await expect(page).toHaveURL(/\/dev\/mock-gateway\?/);
  await page.getByRole('button', { name: outcome }).click();
  await expect(page).toHaveURL(/\/pay\/HD-202610-0001\/result\?/);
}

test('SCR-17-M1: lập hoá đơn cho kỳ chưa có → MSG-05, hiện ở SCR-17; tab khác lập trước cùng kỳ → MSG-67 (FR-05, BR-09)', async ({ page, context }) => {
  await loginPlatform(page);
  await page.goto(ALL_INVOICES);
  await page.getByRole('button', { name: 'Lập hoá đơn' }).first().click();
  await pickTenantInDialog(page, 'tamkhoa');
  await expect(page.getByRole('dialog')).toContainText('Kỳ 1 · Cơ bản');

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

test('SA gia hạn ở SCR-16 rồi lập hoá đơn từ dòng kỳ mới → Tenant Admin tự kéo thông báo INVOICE_CREATED, thấy ở SCR-66 (02 §5.8)', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/tenants/2/subscriptions');
  await page.getByRole('button', { name: 'Tạo kỳ mới' }).click();
  await expect(tableRows(page)).toHaveCount(2);
  await tableRows(page).first().getByRole('button', { name: 'Lập hoá đơn' }).click();
  const dialog = page.getByRole('dialog', { name: 'Lập hoá đơn cho kỳ hợp đồng' });
  await expect(dialog).toContainText('Công ty Cổ phần Hoàng Long (hoanglong)');
  await expect(dialog).toContainText('Kỳ 2 · Nâng cao');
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

test('SCR-66 → SCR-19 → cổng giả thành công → SCR-20 kèm hạn mới; SA thấy PAID ở SCR-18; mở lại SCR-19 → đã thanh toán trước đó (FR-06)', async ({ page }) => {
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

test('cổng giả thất bại → SCR-20 thất bại kèm mã 24 → *Thử lại* về SCR-19 và trả được (UC-A05 E5)', async ({ page }) => {
  await openPaymentPage(page);
  await payThroughGateway(page, 'Thất bại / khách huỷ');
  await expect(page.getByText('Giao dịch không thành công.', { exact: false })).toBeVisible();
  await expect(page.getByText('Mã kết quả do cổng thanh toán trả về: 24')).toBeVisible();

  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page).toHaveURL(/\/pay\/HD-202610-0001\?exp=/);
  await payThroughGateway(page, 'Thanh toán thành công');
  await expect(page.getByText(/Thanh toán thành công/)).toBeVisible();
});

test('cổng gọi ngược chậm → SCR-20 "đang đối soát" → tải lại sau khi cổng gọi → thành công (BR-10)', async ({ page }) => {
  await openPaymentPage(page);
  await payThroughGateway(page, 'Thành công, gọi ngược chậm');
  await expect(page.getByText(/Chúng tôi đang xác nhận giao dịch với ngân hàng/)).toBeVisible();
  await expect(async () => {
    await page.getByRole('button', { name: 'Tải lại trang' }).click();
    await expect(page.getByText(/Thanh toán thành công/)).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
});

test('gọi ngược sai chữ ký → hoá đơn không đổi, SCR-18 cảnh báo nghi vấn → đánh dấu đã thu cần ghi chú → đã thanh toán (FR-06, UC-A05 E1, E4)', async ({ page }) => {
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

test('SCR-19: sửa chữ ký → MSG-32 (không nêu hoá đơn có tồn tại); SA huỷ hoá đơn → mở lại liên kết → MSG-68', async ({ page }) => {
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

test('SCR-17: quá hạn lên đầu, lọc trạng thái, gửi lại thư → MSG-04, thẻ Thất bại lọc đúng', async ({ page }) => {
  await loginPlatform(page);
  await page.goto(ALL_INVOICES);
  await expect(tableRows(page).first()).toContainText('HD-202609-0002');
  await expect(tableRows(page).first()).toContainText('Quá hạn');

  await rowOf(page, 'HD-202610-0001').getByRole('button', { name: 'Gửi lại thư thanh toán hoá đơn HD-202610-0001' }).click();
  await expect(msg(page, 'MSG-04')).toContainText('quantri@bcphong.vn');

  await page.getByRole('button', { name: /^Thất bại/ }).click();
  await expect(page).toHaveURL(/status=FAILED/);
  await expect(tableRows(page)).toHaveCount(1);
  await expect(tableRows(page).first()).toContainText('HD-202609-0001');
});

test('SCR-66: chỉ Tenant Admin mở được, chỉ thấy hoá đơn của mình, tải được PDF; quản lý → MSG-30', async ({ page }) => {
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

test('SCR-15 tab Hoá đơn có dữ liệu; SCR-16 dòng chưa có hoá đơn mở SCR-17-M1 đã điền sẵn kỳ', async ({ page }) => {
  await loginPlatform(page);
  await page.goto('/admin/tenants/1');
  await page.getByRole('tab', { name: 'Hoá đơn' }).click();
  await expect(page.getByRole('tabpanel')).toContainText('HD-202610-0001');
  await expect(page.getByRole('tabpanel')).toContainText('HD-202508-0001');

  await page.goto('/admin/tenants/4/subscriptions');
  await tableRows(page).first().getByRole('button', { name: 'Lập hoá đơn' }).click();
  const dialog = page.getByRole('dialog', { name: 'Lập hoá đơn cho kỳ hợp đồng' });
  await expect(dialog).toContainText('Công ty TNHH Tạm Khoá (tamkhoa)');
  await expect(dialog).toContainText('Kỳ 1 · Cơ bản');
  await expect(dialog.getByLabel('Số tiền')).toHaveValue('1.500.000');
});
