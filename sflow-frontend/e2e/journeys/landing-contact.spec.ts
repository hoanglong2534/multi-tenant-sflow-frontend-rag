/**
 * Kiểm thử trang giới thiệu công khai và màn Yêu cầu tư vấn của quản trị nền tảng, trên dữ liệu mock: bảng giá, nhập mã
 * doanh nghiệp để đăng nhập, gửi yêu cầu tư vấn, quản trị nền tảng ghi chú, đổi trạng thái và tạo doanh nghiệp từ yêu cầu.
 * Dữ liệu mẫu có bốn yêu cầu (Sao Mai mới, Hoa Sen đã liên hệ, Công Phong đã tạo doanh nghiệp, Minh Châu không tiếp tục) và
 * ba gói đang bán (gói dùng thử đã ngừng bán).
 */
import { expect, test, type Page } from '@playwright/test';

import { loginPlatform, logout, msg, rowOf } from '../fixtures/ui';

/** Nút trong form đăng ký tư vấn. */
const contactForm = (page: Page) => page.getByTestId('contact-form');

/** Điền đủ các ô bắt buộc của form đăng ký tư vấn. */
async function fillContact(page: Page, company: string) {
  await page.getByLabel('Tên công ty').fill(company);
  await page.getByLabel('Người liên hệ').fill('Phạm Văn Thử');
  await page.getByLabel('Thư điện tử').fill('thu@thunghiem.vn');
  await page.getByLabel('Số điện thoại').fill('0912 000 111');
}

test('Khách mở trang gốc chưa đăng nhập: thấy trang giới thiệu với bảng giá ba gói đang bán (không có gói đã ngừng bán); nhập mã doanh nghiệp sai dạng bị báo, đúng mã thì sang trang đăng nhập của doanh nghiệp đó', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('landing-page')).toBeVisible();
  const cards = page.getByTestId('pricing-card');
  await expect(cards).toHaveCount(3);
  await expect(cards.first()).toContainText('Cơ bản');
  await expect(page.getByText('Dùng thử 1 tháng')).toHaveCount(0);
  await expect(page.getByText('Giá chưa bao gồm thuế GTGT.')).toBeVisible();

  const login = page.getByTestId('landing-login');
  await login.getByLabel('Mã doanh nghiệp').fill('a!');
  await login.getByRole('button', { name: 'Tiếp tục đăng nhập' }).click();
  await expect(login.getByText('Mã gồm 3–30 ký tự: chữ thường, số, gạch nối.')).toBeVisible();
  await login.getByLabel('Mã doanh nghiệp').fill('HoangLong');
  await login.getByRole('button', { name: 'Tiếp tục đăng nhập' }).click();
  await expect(page).toHaveURL(/\/t\/hoanglong\/login$/);
});

test('Gửi yêu cầu tư vấn: bỏ trống bị báo dưới ô; bấm "Chọn gói này" ở bảng giá điền gói vào form; gửi xong hiện lời cảm ơn; quản trị nền tảng thấy yêu cầu mới ở đầu bảng kèm gói đã chọn', async ({
  page,
}) => {
  await page.goto('/');
  await contactForm(page).getByRole('button', { name: 'Gửi yêu cầu' }).click();
  await expect(page.getByText('Nhập tên công ty.')).toBeVisible();
  await expect(page.getByText('Nhập thư điện tử.')).toBeVisible();

  await page.getByTestId('pricing-card').filter({ hasText: 'Nâng cao' }).getByRole('button', { name: 'Chọn gói này' }).click();
  await expect(contactForm(page).locator('.ant-select-selection-item')).toHaveText('Nâng cao');
  await fillContact(page, 'Công ty TNHH Thử Nghiệm');
  await page.getByLabel('Số điện thoại').fill('12');
  await contactForm(page).getByRole('button', { name: 'Gửi yêu cầu' }).click();
  await expect(page.getByText('Số điện thoại gồm 9–15 chữ số, có thể có dấu cách, +, ., -, ngoặc.')).toBeVisible();
  await page.getByLabel('Số điện thoại').fill('0912 000 111');
  await contactForm(page).getByRole('button', { name: 'Gửi yêu cầu' }).click();
  await expect(page.getByTestId('contact-sent')).toContainText('Đã nhận yêu cầu của Công ty TNHH Thử Nghiệm');
  await expect(page.getByTestId('contact-sent')).toContainText('thu@thunghiem.vn');

  await loginPlatform(page);
  await page.goto('/admin/contact-requests');
  const first = page.locator('tbody tr').first();
  await expect(first).toContainText('Công ty TNHH Thử Nghiệm');
  await expect(first).toContainText('Nâng cao');
  await expect(first).toContainText('Mới');
});

test('Quản trị nền tảng xử lý yêu cầu: lọc theo trạng thái; ghi chú và chuyển "Đã liên hệ"; tạo doanh nghiệp từ yêu cầu thì trang khởi tạo điền sẵn thông tin; khởi tạo xong yêu cầu thành "Đã tạo doanh nghiệp" kèm mã doanh nghiệp', async ({
  page,
}) => {
  test.slow();
  await loginPlatform(page);
  // Mục nằm trong nhóm menu "Doanh nghiệp" đang gập — mở nhóm trước
  await page.getByRole('menuitem', { name: 'Doanh nghiệp' }).click();
  await page.getByRole('menuitem', { name: 'Yêu cầu tư vấn' }).click();
  await expect(page).toHaveURL(/\/admin\/contact-requests$/);
  await expect(page.locator('tbody tr')).toHaveCount(4);

  await page.getByRole('combobox', { name: 'Trạng thái' }).click();
  await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').getByText('Đã tạo doanh nghiệp', { exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(rowOf(page, 'Tập đoàn Công Phong')).toContainText('congphong');
  await page.getByRole('button', { name: 'Xoá bộ lọc' }).first().click();
  await expect(page.locator('tbody tr')).toHaveCount(4);

  const saoMai = rowOf(page, 'Sao Mai Logistics');
  await saoMai.getByRole('button', { name: /^Xem/ }).click();
  const drawer = page.getByRole('dialog', { name: /Yêu cầu tư vấn — Công ty TNHH Sao Mai Logistics/ });
  await expect(drawer).toContainText('tung.nguyen@saomai.vn');
  await drawer.locator('.ant-select').filter({ has: page.getByRole('combobox', { name: 'Trạng thái' }) }).click();
  await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').getByText('Đã liên hệ', { exact: true }).click();
  await drawer.getByLabel('Ghi chú nội bộ').fill('Đã gọi, hẹn demo thứ Năm.');
  await drawer.getByRole('button', { name: 'Lưu' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(drawer).toBeHidden();
  await expect(rowOf(page, 'Sao Mai Logistics')).toContainText('Đã liên hệ');

  await rowOf(page, 'Sao Mai Logistics').getByRole('button', { name: /^Xem/ }).click();
  await expect(drawer.getByLabel('Ghi chú nội bộ')).toHaveValue('Đã gọi, hẹn demo thứ Năm.');
  await drawer.getByTestId('contact-create-tenant').click();
  await expect(page).toHaveURL(/\/admin\/tenants\/new\?contactRequestId=1$/);
  await expect(page.getByTestId('provision-from-request')).toContainText('Công ty TNHH Sao Mai Logistics');
  await expect(page.getByLabel('Tên doanh nghiệp')).toHaveValue('Công ty TNHH Sao Mai Logistics');
  await expect(page.getByLabel('Thư điện tử quản trị')).toHaveValue('tung.nguyen@saomai.vn');

  await page.getByLabel('Mã doanh nghiệp').fill('saomai');
  await page.getByLabel('Tên doanh nghiệp').click();
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await expect(page.getByRole('radio', { name: /Nâng cao/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByLabel('Họ tên quản trị đầu tiên')).toHaveValue('Nguyễn Thanh Tùng');
  await page.getByText('Doanh nghiệp đã đồng ý điều khoản').click();
  await page.getByRole('button', { name: 'Xác nhận khởi tạo' }).click();
  await expect(page.getByText('Doanh nghiệp đã sẵn sàng')).toBeVisible({ timeout: 15_000 });

  await page.goto('/admin/contact-requests');
  await expect(rowOf(page, 'Sao Mai Logistics')).toContainText('Đã tạo doanh nghiệp');
  await expect(rowOf(page, 'Sao Mai Logistics')).toContainText('saomai');
  await logout(page);
});
