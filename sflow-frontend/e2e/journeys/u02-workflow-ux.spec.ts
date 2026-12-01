/**
 * Kiểm thử đường đi của quản trị khi dựng một quy trình có điều kiện: điều kiện của bước cần trường của mẫu đơn, mà mẫu đơn
 * chỉ gán được quy trình đã xuất bản — trang phải dẫn đường đủ bốn bước. Kèm các chỗ dễ khó hiểu ở trang bước và danh sách
 * quy trình: mô tả luôn hiện của các cách chọn người, nút khoá có lý do, dòng nhắc quy trình đã lưu trữ đang bị ẩn. Chạy trên
 * dữ liệu mock BC Phong: "Đề xuất mua sắm" là quy trình nháp chưa mẫu đơn nào dùng, bước 2 chưa chọn cách chọn người.
 */
import type { Page } from '@playwright/test';

import { expect, test } from '../fixtures/test';
import { loginTenantAdmin, msg, rowOf } from '../fixtures/ui';

/** Mở menu "thao tác khác" của một dòng quy trình rồi bấm một mục. */
async function rowAction(page: Page, workflowName: string, item: string) {
  await expect(async () => {
    await page.getByRole('button', { name: `Thao tác khác với ${workflowName}` }).click();
    await page.getByRole('menuitem', { name: item }).click({ timeout: 2_000 });
  }).toPass();
}

/** Sửa bước 2 của "Đề xuất mua sắm" cho đủ điều kiện rồi xuất bản quy trình từ trang các bước. */
async function publishPurchaseWorkflow(page: Page) {
  await page.goto('/t/bcphong/workflows');
  await rowAction(page, 'Đề xuất mua sắm', 'Xuất bản');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('link', { name: 'Sửa bước 2' }).click();
  await page.getByText('Chia đều', { exact: true }).click();
  await page.getByRole('button', { name: 'Lưu bước' }).click();
  await expect(page).toHaveURL(/\/workflows\/\d+$/);
  await page.getByRole('button', { name: 'Xuất bản' }).click();
  await expect(dialog.getByTestId('publish-check-valid')).toBeVisible();
  // Chưa mẫu đơn nào dùng quy trình: hộp nhắc việc kế tiếp sau khi xuất bản
  await expect(dialog.getByTestId('publish-next-hint')).toContainText('tạo mẫu đơn dùng quy trình này');
  await dialog.getByRole('button', { name: 'Xuất bản' }).click();
  await expect(page.getByText('Đang dùng', { exact: true })).toBeVisible();
}

test('Dựng quy trình có điều kiện từ đầu: xuất bản quy trình → hướng dẫn chỉ sang tạo mẫu đơn chọn sẵn quy trình → lưu, dựng trường → từ mẫu đơn quay lại thêm điều kiện cho bước', async ({
  page,
}) => {
  await loginTenantAdmin(page, 'bcphong');
  await publishPurchaseWorkflow(page);

  await page.getByRole('button', { name: 'Điều kiện áp dụng của bước Kế toán kiểm tra báo giá' }).click();
  const guide = page.getByTestId('condition-setup-guide');
  await expect(guide).toContainText('cần làm theo thứ tự 4 bước');
  await guide.getByRole('link', { name: 'Tạo mẫu đơn dùng quy trình này' }).click();
  await expect(page).toHaveURL(/\/forms\/new\?workflowId=\d+$/);
  await expect(page.locator('.ant-select').filter({ has: page.locator('#workflowId') })).toContainText('Đề xuất mua sắm');

  await page.getByLabel('Mã mẫu đơn').fill('MUASAM');
  await page.getByLabel('Tên mẫu đơn').fill('Đề nghị mua sắm');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page).toHaveURL(/\/forms\/\d+\/builder$/);
  await page.getByRole('button', { name: 'Thêm trường Số' }).click();
  await page.getByLabel('Nhãn hiển thị').fill('Số tiền');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  // Câu "Đã lưu" hiện trước khi trang nạp lại xong — chờ nút Lưu khoá lại (hết thay đổi chưa lưu) rồi mới rời trang
  await expect(page.getByRole('button', { name: 'Lưu', exact: true })).toBeDisabled();

  await page.locator('.ant-steps-item').filter({ hasText: 'Thông tin' }).click();
  await page.getByTestId('open-workflow-conditions').click();
  await expect(page).toHaveURL(/\/workflows\/\d+$/);
  await page.getByRole('button', { name: 'Điều kiện áp dụng của bước Kế toán kiểm tra báo giá' }).click();
  await expect(page.getByTestId('condition-setup-guide')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Thêm điều kiện' })).toBeEnabled();
});

test('Trang bước: bốn cách chọn người luôn có mô tả; cách tìm người luôn ra một người thì nhóm cách chọn bị khoá kèm lý do; thêm bước mới chưa lưu thì nút điều kiện khoá kèm lý do', async ({
  page,
}) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/workflows');
  await page.getByRole('link', { name: 'Đề xuất mua sắm', exact: true }).click();
  await page.getByRole('button', { name: 'Thêm bước', exact: true }).first().click();
  await expect(page).toHaveURL(/\/steps\/new$/);

  await expect(page.getByText('Lần lượt từng người trong nhóm nhận việc, xoay vòng.')).toBeVisible();
  await expect(page.getByText('Giao cho người đang có ít việc chưa xong nhất.')).toBeVisible();
  await page.getByText('Một người cụ thể', { exact: true }).click();
  await expect(page.getByTestId('rule-note')).toContainText('Không cần chọn');
  await expect(page.getByRole('radio', { name: /Chia đều/ })).toBeDisabled();

  const conditions = page.getByRole('button', { name: 'Cấu hình điều kiện áp dụng' });
  await expect(conditions).toBeDisabled();
  await expect(async () => {
    await page.mouse.move(0, 0);
    await conditions.locator('xpath=ancestor::span[@data-disabled-reason]').hover();
    await expect(page.getByRole('tooltip')).toHaveText('Lưu bước trước rồi mới thêm điều kiện áp dụng được.', { timeout: 1_500 });
  }).toPass();
});

test('Danh sách quy trình: dòng nhắc quy trình đã lưu trữ đang bị ẩn, bấm thì hiện', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/workflows');
  await expect(rowOf(page, 'Duyệt công tác (bản cũ)')).toHaveCount(0);
  await expect(page.getByTestId('hidden-archived')).toContainText('quy trình đã lưu trữ đang được ẩn');
  await page.getByRole('button', { name: 'Hiện cả quy trình đã lưu trữ' }).click();
  await expect(rowOf(page, 'Duyệt công tác (bản cũ)')).toHaveCount(1);
});
