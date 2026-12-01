/**
 * Kiểm thử các chỗ dễ gây khó hiểu khi soạn mẫu đơn: nút Xuất bản trên phiên bản không còn xuất bản được, phiên bản cũ chỉ
 * xem, nút Lưu khi chưa đổi gì, thay đổi thuộc tính trường chưa bấm Áp dụng, liên kết rời trang khi còn thay đổi chưa lưu,
 * nút Khôi phục khi đã có bản nháp và dòng nhắc mẫu đơn đã thu hồi đang bị ẩn. Chạy trên dữ liệu mock: BC Phong có đủ mẫu
 * đơn (nghỉ phép khoá 3 là v3, hỗ trợ kỹ thuật khoá 7 đang dùng v1, Đề nghị đi công tác đã thu hồi); Công Phong chưa có
 * lĩnh vực, quy trình hay mẫu đơn nào — đóng vai quản trị mới bắt đầu.
 */
import type { Page } from '@playwright/test';

import { expect, test } from '../fixtures/test';
import { loginTenantAdmin, msg, rowOf, tableRows } from '../fixtures/ui';

/** Dòng của một phiên bản ở bảng lịch sử — khớp đúng ô số phiên bản (nút "So sánh với v1" cũng chứa chữ v1). */
const versionRow = (page: Page, version: string) => tableRows(page).filter({ has: page.getByRole('cell', { name: version, exact: true }) });

/** Bước trên thanh bốn bước soạn mẫu đơn. */
const editorStep = (page: Page, name: string) => page.locator('.ant-steps-item').filter({ hasText: name });

/** Thẻ bọc nút bị khoá — rê chuột vào thẻ này mới hiện chú giải lý do. */
const disabledWrapper = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).locator('xpath=ancestor::span[@data-disabled-reason]');

test('Mẫu đơn đang dùng chưa sửa gì: nút Lưu khoá kèm lý do; bấm bước Xuất bản thì hộp giải thích phải sửa rồi lưu thành bản nháp, không hiện danh sách "đạt hết"', async ({
  page,
}) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/forms/7');
  await expect(page.getByRole('button', { name: 'Lưu', exact: true })).toBeDisabled();
  await expect(async () => {
    await page.mouse.move(0, 0);
    await disabledWrapper(page, 'Lưu').hover();
    await expect(page.getByRole('tooltip')).toHaveText('Chưa có thay đổi nào để lưu.', { timeout: 1_500 });
  }).toPass();

  await editorStep(page, 'Xuất bản').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('publish-blocked')).toContainText('Phiên bản v1 đang được dùng nên không có gì mới để xuất bản');
  await expect(dialog.getByTestId('publish-check-passed')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Xuất bản' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Đã hiểu' }).click();

  await page.getByLabel('Tên mẫu đơn').fill('Yêu cầu hỗ trợ CNTT');
  await expect(page.getByRole('button', { name: 'Lưu', exact: true })).toBeEnabled();
});

test('Phiên bản cũ chỉ xem thật: trang thông tin chung khoá mọi ô, không có nút Lưu; bước Xuất bản chỉ đường sang bản mới nhất', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/forms/3/versions');
  await versionRow(page, 'v1').getByRole('button', { name: 'Xem trước' }).click();
  await expect(page).toHaveURL(/\/forms\/\d+\/preview$/);
  const oldVersionUrl = page.url().replace(/\/preview$/, '');
  await page.goto(oldVersionUrl);

  await expect(page.getByTestId('old-version-banner')).toContainText('chỉ xem, không sửa được');
  await expect(page.getByLabel('Tên mẫu đơn')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Lưu', exact: true })).toHaveCount(0);

  await editorStep(page, 'Xuất bản').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('publish-blocked')).toContainText('Đây là phiên bản cũ v1 nên không xuất bản lại được');
  await dialog.getByRole('link', { name: 'Mở phiên bản mới nhất' }).click();
  await expect(page).toHaveURL(/\/forms\/3$/);
  await expect(page.getByText('v3 · NGHIPHEP')).toBeVisible();
});

test('Sửa nhãn trường mà chưa bấm Áp dụng: trình dựng tính là có thay đổi chưa lưu; bấm Lưu thì nhãn mới được lưu vào bản nháp mới', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/forms/5/builder');
  await expect(page.getByRole('button', { name: 'Lưu', exact: true })).toBeDisabled();
  await page.getByTestId('field-card').filter({ hasText: 'Số lượng' }).click();
  await page.getByLabel('Nhãn hiển thị').fill('Số lượng cần cấp');
  await expect(page.getByTestId('unsaved-indicator')).toBeVisible();

  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(msg(page, 'MSG-01')).toContainText('Đã lưu thành bản nháp v2');
  await expect(page).toHaveURL(/\/forms\/10\/builder$/);
  await expect(page.getByTestId('field-card').filter({ hasText: 'Số lượng cần cấp' })).toHaveCount(1);
});

test('Quản trị mới tạo mẫu đơn: chưa có quy trình thì liên kết "Mở danh sách quy trình" vẫn hỏi lưu trước khi rời trang khi đã gõ dở', async ({ page }) => {
  await loginTenantAdmin(page, 'congphong');
  await page.goto('/t/congphong/forms/new');
  await page.getByLabel('Tên mẫu đơn').fill('Đề xuất mua sắm');
  await page.getByRole('button', { name: 'Mở danh sách quy trình' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page).toHaveURL(/\/forms\/new$/);
});

test('Lịch sử phiên bản khi đã có bản nháp: nút Khôi phục vẫn hiện nhưng khoá, rê chuột thấy lý do và cách gỡ', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/forms/3/versions');
  await versionRow(page, 'v1').getByRole('button', { name: 'Khôi phục' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Khôi phục' }).click();
  await expect(page).toHaveURL(/\/forms\/10\/builder$/);

  await page.goto('/t/bcphong/forms/3/versions');
  const blocked = versionRow(page, 'v2').getByTestId('restore-blocked');
  await expect(blocked).toBeDisabled();
  await expect(async () => {
    await page.mouse.move(0, 0);
    await blocked.locator('xpath=ancestor::span[@data-disabled-reason]').hover();
    await expect(page.getByRole('tooltip')).toContainText('Mẫu đơn đang có bản nháp v4', { timeout: 1_500 });
  }).toPass();
});

test('Danh sách mẫu đơn: dòng nhắc mẫu đơn đã thu hồi đang bị ẩn, bấm thì hiện; bản nháp có nút Xuất bản ngay trên dòng', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/forms');
  await expect(rowOf(page, 'Đăng ký làm thêm giờ').getByTestId('row-publish')).toBeVisible();
  await expect(rowOf(page, 'Đề nghị đi công tác')).toHaveCount(0);
  await expect(page.getByTestId('hidden-withdrawn')).toContainText('Có 1 mẫu đơn đã thu hồi đang được ẩn');
  await page.getByRole('button', { name: 'Hiện cả mẫu đơn đã thu hồi' }).click();
  await expect(rowOf(page, 'Đề nghị đi công tác')).toHaveCount(1);
  await expect(page.getByTestId('hidden-withdrawn')).toHaveCount(0);
});
