/**
 * Hàm hỗ trợ dùng chung cho các bộ kiểm thử đơn từ: đăng nhập người của BC Phong, mở chi tiết một đơn mẫu, chọn mục trong ô
 * chọn antd (cả ô chọn đơn vị dạng cây), sửa thẳng dữ liệu mock của trình duyệt (giả một người khác vừa thao tác ở nơi
 * khác), đọc mã đơn mẫu.
 */
import { expect, type Locator, type Page } from '@playwright/test';

import { login, tenantLogin } from './session';

/** Danh sách thả xuống đang mở — danh sách của ô chọn trước vẫn nằm ẩn trong trang nên phải chọn đúng cái đang hiện. */
export const openDropdown = (page: Page) => page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)');

/** Ô chọn antd bọc ô có mã phần tử cho trước. */
export const selectById = (page: Page, id: string) => page.locator('.ant-select').filter({ has: page.locator(`#${id}`) });

/**
 * Chờ ngắn tới khi ô chọn có mục `text` trong phần đã chọn — gọi trong vòng thử lại của các hàm chọn. Không kiểm chữ của cả ô:
 * ô chọn nhiều giá trị chép chữ đang gõ để lọc ra một thẻ ẩn (để đo bề rộng ô gõ), nên chữ vừa gõ trông như đã chọn dù cú bấm
 * chọn bị nuốt.
 */
export async function expectPicked(select: Locator, text: string) {
  await expect(select.locator('.ant-select-selection-item').filter({ hasText: text }).first()).toBeVisible({ timeout: 1_000 });
}

/** Bấm một mục trong ô chọn (mở ô nếu chưa mở). */
export async function pickInSelect(page: Page, select: Locator, optionText: string) {
  await expect(async () => {
    if ((await openDropdown(page).count()) === 0) await select.click();
    await openDropdown(page).locator('.ant-select-item-option').filter({ hasText: optionText }).first().click({ timeout: 2_000 });
    await expectPicked(select, optionText);
  }).toPass();
}

/**
 * Chọn một người trong ô chọn người có tìm kiếm — gõ họ tên để lọc vì danh sách thả xuống của antd chỉ dựng vài mục đầu.
 */
export async function pickPerson(page: Page, select: Locator, fullName: string) {
  await expect(async () => {
    await select.click();
    await select.locator('input').fill(fullName);
    await openDropdown(page).locator('.ant-select-item-option').filter({ hasText: fullName }).first().click({ timeout: 2_000 });
    await expectPicked(select, fullName);
  }).toPass();
}

/**
 * Chọn một đơn vị trong ô chọn đơn vị dạng cây — gõ mã đơn vị để lọc rồi bấm dòng có `(mã)`. Firefox có lúc nuốt cú bấm khi
 * danh sách còn đang hiện dần — ô chưa nhận đơn vị thì bấm lại.
 */
export async function pickDepartment(page: Page, select: Locator, code: string) {
  const label = `(${code})`;
  // Chờ danh sách của ô chọn trước đóng hẳn — lúc đang mờ dần nó vẫn được tính là đang mở
  await expect(openDropdown(page)).toHaveCount(0);
  await expect(async () => {
    if ((await openDropdown(page).count()) === 0) {
      await select.click();
      await page.keyboard.type(code);
    }
    await openDropdown(page).locator('.ant-select-tree-node-content-wrapper').filter({ hasText: label }).first().click({ timeout: 2_000 });
    await expectPicked(select, label);
  }).toPass();
}

/** Đăng nhập một người của BC Phong và chờ về trang chủ. */
export async function loginBcPhong(page: Page, username: string) {
  await login(page, tenantLogin('bcphong'), username);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
}

/**
 * Chờ đầu dò gỡ lỗi của mock gắn xong lên trang. Đầu dò nạp lười sau khi trang mở, nên đọc ngay sau `goto` có thể chưa có.
 */
async function waitForDebugProbe(page: Page) {
  await page.waitForFunction(() => '__sflowDebug' in window);
}

/**
 * Sửa thẳng dữ liệu mock của trình duyệt (như một người khác vừa thao tác ở nơi khác) rồi ghi xuống bộ nhớ trình duyệt để
 * lần đọc sau thấy ngay. `script` nhận `tenant` (vùng dữ liệu BC Phong) và `master` (dữ liệu nền tảng).
 */
export async function mutateMockDb(page: Page, script: string) {
  await waitForDebugProbe(page);
  await page.evaluate((body) => {
    const probe = (window as unknown as { __sflowDebug: { db(): { master: unknown; tenantDbs: Record<string, unknown> } } }).__sflowDebug;
    const db = probe.db();
    new Function('tenant', 'master', body)(db.tenantDbs.bcphong, db.master);
    window.localStorage.setItem('sflow.mock.db', JSON.stringify(db));
  }, script);
}

/** Đọc mã một đơn mẫu từ dữ liệu mock. */
export async function ticketCodeOf(page: Page, ticketId: number): Promise<string> {
  await waitForDebugProbe(page);
  return page.evaluate((id) => {
    const probe = (window as unknown as { __sflowDebug: { db(): { tenantDbs: Record<string, { tickets: { id: number; ticketCode: string }[] }> } } }).__sflowDebug;
    return probe.db().tenantDbs.bcphong?.tickets.find((ticket) => ticket.id === id)?.ticketCode ?? '';
  }, ticketId);
}

/** Mở chi tiết một đơn và chờ đầu trang hiện. */
export async function openTicket(page: Page, ticketId: number) {
  await page.goto(`/t/bcphong/tickets/${ticketId}`);
  await expect(page.getByTestId('ticket-subtitle')).toBeVisible();
}
