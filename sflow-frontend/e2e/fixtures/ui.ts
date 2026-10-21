/**
 * Thao tác giao diện dùng chung của các hành trình e2e: đăng nhập theo vai, đăng xuất, tìm câu báo theo mã thông báo,
 * tìm dòng bảng. Vài spec cũ còn bản chép riêng — dọn khi chạm tới.
 */
import { expect, type Page } from '@playwright/test';

import { PLATFORM_ADMIN, USERS } from './accounts';
import { login, tenantLogin } from './session';

/** Phần tử hiện một câu báo theo mã thông báo, ví dụ `MSG-01` ("Đã lưu thay đổi"). */
export const msg = (page: Page, code: string) => page.locator(`[data-msg-code="${code}"]`);

/** Các dòng dữ liệu của bảng antd đang hiện. */
export const tableRows = (page: Page) => page.locator('.ant-table-tbody tr.ant-table-row');

/** Dòng bảng có chứa đoạn chữ. */
export const rowOf = (page: Page, text: string) => tableRows(page).filter({ hasText: text });

/** Đăng nhập phạm vi nền tảng bằng tài khoản System Admin mẫu (hoặc tài khoản khác). */
export async function loginPlatform(page: Page, username: string = PLATFORM_ADMIN, password?: string) {
  await login(page, '/login', username, password);
  await expect(page).toHaveURL(/\/admin$/);
}

/** Đăng nhập Tenant Admin của một tenant mẫu. */
export async function loginTenantAdmin(page: Page, code: string) {
  await login(page, tenantLogin(code), USERS.admin);
  await expect(page).toHaveURL(new RegExp(`/t/${code}$`));
}

/** Thời gian chờ một lần bấm "Đăng xuất" đưa về màn đăng nhập trước khi thử bấm lại, mili giây. */
const LOGOUT_ATTEMPT_TIMEOUT = 3_000;

/** Thời gian chờ mỗi lần thử bấm chọn một mục trong bảng thả xuống, mili giây. */
const PICK_ATTEMPT_TIMEOUT = 2_000;

/**
 * Đăng xuất qua menu tài khoản; chờ về màn đăng nhập. Bấm lúc menu còn đang hiện dần thì Firefox có lúc bỏ qua cú bấm —
 * khi đó mở lại menu và bấm lần nữa.
 */
export async function logout(page: Page) {
  await expect(async () => {
    const logoutItem = page.getByRole('menuitem', { name: 'Đăng xuất' });
    if (!(await logoutItem.isVisible())) {
      await page.getByRole('button', { name: 'Tài khoản', exact: true }).click();
    }
    await expect(logoutItem).toBeVisible();
    await logoutItem.click();
    await expect(page).toHaveURL(/\/login$/, { timeout: LOGOUT_ATTEMPT_TIMEOUT });
  }).toPass();
}

/**
 * Chọn một doanh nghiệp trong ô tìm có gợi ý (`TenantSelect`) — gõ mã để lọc vì danh sách thả xuống của antd chỉ dựng vài
 * mục đầu. Bấm lại tới khi bảng thả xuống đóng: Firefox đôi khi nuốt cú bấm khi bảng còn đang mở dần.
 * @param select ô chọn cần bấm.
 */
export async function pickTenant(page: Page, select: ReturnType<Page['locator']>, code: string) {
  await select.click();
  await page.keyboard.type(code);
  const option = page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option').filter({ hasText: `(${code})` });
  await expect(async () => {
    await option.click({ timeout: PICK_ATTEMPT_TIMEOUT });
    await expect(option).toBeHidden({ timeout: PICK_ATTEMPT_TIMEOUT });
  }).toPass();
}
