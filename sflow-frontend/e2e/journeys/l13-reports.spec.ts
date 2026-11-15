/**
 * Kiểm thử bảng điều khiển và báo cáo: bảng điều khiển nền tảng (thẻ số theo kỳ, cảnh báo luôn theo hiện tại, dòng cảnh báo
 * mở đúng trang), báo cáo doanh thu (chỉ tính hoá đơn đã thu, bảng chưa thu, khoảng quá dài, xuất tệp), báo cáo tăng trưởng
 * (bấm tháng mở danh sách doanh nghiệp đã lọc, chưa đủ dữ liệu), bảng điều khiển doanh nghiệp cộng dồn theo quyền, báo cáo
 * đơn (tổng khớp danh sách đơn cùng khoảng, bấm thanh thêm bộ lọc, dòng mẫu đơn mở danh sách đã lọc, phạm vi của trưởng
 * đơn vị) và báo cáo thời gian xử lý (bấm người xử lý, khoảng thời gian mở danh sách đã lọc; khoảng không có đơn kết thúc).
 * Số liệu nền tảng dùng khoảng ngày cố định của hoá đơn mẫu: đã thu 3.500.000 ₫ ngày 30/08/2026; chưa thu lập trong tháng
 * 9/2026 gồm 10.000.000 ₫ (thất bại) và 1.000.000 ₫ (chờ thanh toán). Số liệu đơn so chéo với trang Danh sách đơn nên không
 * phụ thuộc ngày chạy.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { USERS } from '../fixtures/accounts';
import { loginBcPhong } from '../fixtures/tickets';
import { loginPlatform, msg, tableRows } from '../fixtures/ui';

/**
 * Số nguyên cuối cùng trong chữ của một phần tử (bỏ dấu chấm ngăn nghìn) — lấy số cuối vì tên dòng có thể chứa số, ví dụ
 * "Dưới 1 ngày … 2".
 */
async function numberIn(locator: Locator): Promise<number> {
  // Ô số đang chạy hiệu ứng đếm thì chờ đếm xong, kẻo đọc phải số trung gian
  await expect(locator.locator('[data-counting]')).toHaveCount(0);
  const text = (await locator.innerText()).replace(/\./g, '');
  const matches = text.match(/\d+/g);
  if (!matches) throw new Error(`Không thấy số trong "${text}"`);
  return Number(matches[matches.length - 1]);
}

/** Giá trị lớn của một thẻ số. */
const cardValue = (page: Page, testId: string) => page.getByTestId(testId).locator('[data-stat-value]');

/** Bấm một nút nhanh của ô chọn khoảng thời gian (nút dạng radio của antd — ô radio thật bị ẩn, bấm nhãn). */
async function pickQuickRange(page: Page, label: string) {
  await page.locator('.ant-radio-button-wrapper').filter({ hasText: label }).click();
  await expect(page.locator('.ant-radio-button-wrapper-checked').filter({ hasText: label })).toBeVisible();
  // Trong lúc tải khoảng mới, khối báo cáo còn hiện số của khoảng cũ (mờ, `aria-busy`) — chờ số mới về rồi mới đọc
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}

/** Số trong nhãn một tab của trang Danh sách đơn, ví dụ "Toàn bộ đơn (24)". */
async function tabCount(page: Page, label: string): Promise<number> {
  const tab = page.getByRole('tab', { name: new RegExp(`^${label} \\(\\d+\\)$`) });
  await expect(tab).toBeVisible();
  return numberIn(tab);
}

test.describe('Bảng điều khiển và báo cáo nền tảng', () => {
  test('Bảng điều khiển nền tảng: đếm doanh nghiệp theo trạng thái; đổi kỳ thì doanh thu đổi còn cảnh báo giữ nguyên; dòng khởi tạo lỗi mở chi tiết doanh nghiệp', async ({ page }) => {
    await loginPlatform(page);
    await expect(page.getByTestId('card-tenants')).toContainText('10');
    const breakdown = page.getByTestId('status-breakdown');
    await expect(breakdown).toContainText('Khởi tạo lỗi: 1');
    await expect(breakdown).toContainText('Đã chấm dứt: 2');
    await expect(page.getByTestId('alert-provision')).toContainText('Công ty TNHH Minh Khang');

    await page.goto('/admin?month=2026-08');
    await expect(page.getByTestId('card-revenue')).toContainText('3.500.000');
    await expect(page.getByTestId('alert-provision')).toContainText('Công ty TNHH Minh Khang');
    await expect(page.getByTestId('alert-schema')).toContainText('Công ty TNHH Sắp Mở');

    await page.getByTestId('alert-provision').getByRole('link', { name: /Minh Khang/ }).click();
    await expect(page).toHaveURL(/\/admin\/tenants\/9$/);
  });

  test('Bảng điều khiển nền tảng: dòng phiên bản cấu trúc cũ mở trang nâng cấp đã chọn sẵn doanh nghiệp đó', async ({ page }) => {
    await loginPlatform(page);
    await page.getByTestId('alert-schema').getByRole('link', { name: /Sắp Mở/ }).click();
    await expect(page).toHaveURL(/\/admin\/schema-upgrades\?tenantId=7$/);
  });

  test('Báo cáo doanh thu: chỉ cộng hoá đơn đã thu; bảng chưa thu quá hạn lâu nhất trước, bấm dòng mở chi tiết hoá đơn; xuất tệp tải về', async ({ page }) => {
    await loginPlatform(page);
    await page.goto('/admin/reports/revenue?from=2026-08-01&to=2026-09-30');
    await expect(page.getByTestId('card-collected')).toContainText('3.500.000');
    await expect(page.getByTestId('card-paid-count')).toContainText('1');
    await expect(page.getByTestId('card-outstanding')).toContainText('11.000.000');
    await expect(page.getByTestId('card-overdue')).toContainText('2');
    const unpaid = page.getByTestId('unpaid-table');
    await expect(unpaid.locator('tr.ant-table-row')).toHaveCount(2);
    await expect(unpaid.locator('tr.ant-table-row').first()).toContainText('HD-202609-0001');

    const downloadEvent = page.waitForEvent('download');
    await page.getByRole('button', { name: /Xuất tệp$/ }).click();
    const download = await downloadEvent;
    expect(download.suggestedFilename()).toMatch(/^doanh-thu-2026-08-01-2026-09-30\.xlsx$/);
    // Chờ tệp tải xong — Edge đóng cả trình duyệt nếu ngữ cảnh đóng khi tệp còn đang tải
    expect(await download.path()).toBeTruthy();

    await unpaid.locator('tr.ant-table-row').first().click();
    await expect(page).toHaveURL(/\/admin\/invoices\/6$/);
  });

  test('Báo cáo doanh thu: khoảng dài quá 36 tháng thì báo lỗi dưới ô chọn ngày, không tải số liệu và khoá nút xuất', async ({ page }) => {
    await loginPlatform(page);
    await page.goto('/admin/reports/revenue?from=2020-01-01&to=2026-09-30');
    await expect(page.getByTestId('report-range-error')).toContainText('tối đa 36 tháng');
    await expect(page.getByTestId('revenue-report')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Xuất tệp$/ })).toBeDisabled();
  });

  test('Báo cáo tăng trưởng: bảng theo tháng; bấm một tháng mở danh sách doanh nghiệp tạo trong tháng đó; khoảng chưa có doanh nghiệp hoạt động báo chưa đủ dữ liệu', async ({ page }) => {
    await loginPlatform(page);
    await page.goto('/admin/reports/tenant-growth?from=2026-07&to=2026-10');
    const table = page.getByTestId('growth-table');
    await expect(table.locator('tr.ant-table-row')).toHaveCount(4);
    const august = table.locator('tr.ant-table-row').filter({ hasText: '08/2026' });
    await expect(august.locator('td').nth(1)).toHaveText('9');

    await august.getByRole('link', { name: '08/2026' }).click();
    await expect(page).toHaveURL(/\/admin\/tenants\?createdFrom=2026-08&createdTo=2026-08$/);
    await expect(page.getByText('Tạo trong: 08/2026 – 08/2026')).toBeVisible();
    await expect(tableRows(page)).toHaveCount(9);

    await page.goto('/admin/reports/tenant-growth?from=2025-01&to=2025-06');
    await expect(page.getByTestId('growth-not-enough')).toBeVisible();
  });
});

test.describe('Bảng điều khiển và báo cáo doanh nghiệp', () => {
  test('Quản trị doanh nghiệp: có khối toàn doanh nghiệp, cảnh báo cấu hình liệt kê đơn rơi về quản trị — bấm mở chi tiết đơn', async ({ page }) => {
    await loginBcPhong(page, USERS.admin);
    await expect(page.getByTestId('block-tenant')).toBeVisible();
    await expect(page.getByTestId('card-users')).toContainText('18/20');
    await expect(page.getByTestId('block-reports')).toBeVisible();
    const unresolved = page.getByTestId('config-unresolved');
    await expect(unresolved).toHaveCount(1);
    await unresolved.getByRole('link').click();
    await expect(page).toHaveURL(/\/t\/bcphong\/tickets\/\d+$/);
  });

  test('Nhân viên chỉ thấy khối của mình, không có mục báo cáo; gõ thẳng địa chỉ báo cáo đơn thì bị báo không có quyền', async ({ page }) => {
    await loginBcPhong(page, USERS.staff);
    await expect(page.getByTestId('card-assigned')).toBeVisible();
    await expect(page.getByTestId('card-my-running')).toBeVisible();
    await expect(page.getByTestId('block-tenant')).toHaveCount(0);
    await expect(page.getByTestId('block-config')).toHaveCount(0);
    await expect(page.getByTestId('block-department')).toHaveCount(0);
    await expect(page.getByTestId('block-reports')).toHaveCount(0);
    await expect(page.getByRole('menuitem', { name: /Báo cáo/ })).toHaveCount(0);

    await page.goto('/t/bcphong/reports/tickets');
    await expect(msg(page, 'MSG-30')).toBeVisible();
  });

  test('Trưởng phòng thấy khối đơn vị mình phụ trách; thẻ quá hạn mở danh sách đơn quá hạn của đơn vị đúng số đơn trên thẻ', async ({ page }) => {
    await loginBcPhong(page, USERS.manager);
    const block = page.getByTestId('block-department');
    await expect(page.getByText('Đơn vị tôi phụ trách — Phòng Kinh doanh')).toBeVisible();
    const overdue = await numberIn(cardValue(page, 'card-dept-overdue'));
    await block.getByTestId('card-dept-overdue').click();
    await expect(page).toHaveURL(/tab=department&departmentId=\d+&overdue=1/);
    await expect(tableRows(page)).toHaveCount(overdue);
  });

  test('Báo cáo đơn: tổng 12 tháng khớp số đơn ở tab Toàn bộ đơn; bấm một thanh đơn vị thì thêm bộ lọc và tổng thu về đúng thanh đó', async ({ page }) => {
    await loginBcPhong(page, USERS.admin);
    await page.goto('/t/bcphong/tickets?tab=all');
    const allTickets = await tabCount(page, 'Toàn bộ đơn');

    await page.goto('/t/bcphong/reports/tickets');
    await pickQuickRange(page, '12 tháng');
    await expect(page).toHaveURL(/from=/);
    // So bằng toHaveText (tự chờ) — đọc số một lần thì có thể trúng lúc khối còn hiện số của khoảng cũ hoặc đang đếm lên
    await expect(cardValue(page, 'card-total')).toHaveText(String(allTickets));

    const sales = page.getByTestId('by-department').getByRole('button', { name: /^Phòng Kinh doanh\b/ });
    const salesCount = await numberIn(sales);
    await sales.click();
    await expect(page.getByText('Đơn vị: Phòng Kinh doanh')).toBeVisible();
    await expect(cardValue(page, 'card-total')).toHaveText(String(salesCount));
  });

  test('Báo cáo đơn: bấm một mẫu đơn mở danh sách đơn đã lọc đúng mẫu đơn và khoảng ngày, số dòng bằng tổng của mẫu đơn', async ({ page }) => {
    await loginBcPhong(page, USERS.admin);
    await page.goto('/t/bcphong/reports/tickets');
    await pickQuickRange(page, '12 tháng');
    const row = page.getByTestId('form-table').locator('tr.ant-table-row').filter({ hasText: 'Đề nghị tạm ứng' });
    const formTotal = await numberIn(row.locator('td').nth(2));
    await row.getByRole('link', { name: 'Đề nghị tạm ứng' }).click();
    await expect(page).toHaveURL(/\/t\/bcphong\/tickets\?tab=all&from=.*&formId=\d+/);
    await expect(tableRows(page)).toHaveCount(formTotal);
  });

  test('Báo cáo đơn của trưởng phòng chỉ gồm đơn vị mình phụ trách', async ({ page }) => {
    await loginBcPhong(page, USERS.manager);
    await page.goto('/t/bcphong/reports/tickets');
    await pickQuickRange(page, '12 tháng');
    const bars = page.getByTestId('by-department').getByTestId('bar-row');
    await expect(bars).toHaveCount(1);
    await expect(bars).toContainText('Phòng Kinh doanh');
  });

  test('Báo cáo thời gian xử lý: bấm tên người xử lý và một khoảng thời gian mở danh sách đơn đã lọc; khoảng không có đơn kết thúc thì báo chưa có đơn', async ({ page }) => {
    await loginBcPhong(page, USERS.admin);
    await page.goto('/t/bcphong/reports/processing-time');
    await pickQuickRange(page, '12 tháng');
    const firstAssignee = page.getByTestId('assignee-table').locator('tr.ant-table-row').first().getByRole('link');
    const name = await firstAssignee.innerText();
    await firstAssignee.click();
    await expect(page).toHaveURL(/handledBy=\d+/);
    await expect(page.getByText(`Người xử lý: ${name}`)).toBeVisible();
    await expect(tableRows(page).first()).toBeVisible();

    await page.goBack();
    const fastBucket = page.getByTestId('distribution').getByRole('button', { name: /^Dưới 1 ngày\b/ });
    const fastCount = await numberIn(fastBucket);
    await fastBucket.click();
    await expect(page).toHaveURL(/duration=UNDER_1D/);
    await expect(page.getByText('Thời gian xử lý: Dưới 1 ngày')).toBeVisible();
    await expect(tableRows(page)).toHaveCount(fastCount);

    await page.goto('/t/bcphong/reports/processing-time?from=2025-01-01&to=2025-01-31');
    await expect(page.getByTestId('processing-empty')).toBeVisible();
  });
});
