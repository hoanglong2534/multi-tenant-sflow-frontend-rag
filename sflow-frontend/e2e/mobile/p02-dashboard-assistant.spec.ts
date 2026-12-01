/**
 * Kiểm thử giao diện điện thoại của bảng điều khiển doanh nghiệp, trợ lý ảo và thanh toán hoá đơn: bảng điều khiển xếp
 * khối dọc (thẻ số hai cột, danh sách việc đủ rộng để đọc), hỏi đáp (danh sách phiên trong ngăn kéo, ô nhập ở đáy màn,
 * popup nguồn phủ trọn màn), lịch sử hỏi đáp (thẻ phiên, cuộn tới cuối tự tải thêm), trang thanh toán và trang kết quả.
 * Chạy ở project `edge-phone` (390 px), từng ca tự đổi sang 360 và 768 px. Dữ liệu mock: BC Phong `quanly` có việc chờ xử lý
 * và phụ trách đơn vị; Hoàng Long `nhanvien` có 4 phiên hỏi đáp, lượt hỏi 460/500; hoá đơn BC Phong HD-202610-0001 chưa thu.
 */
import type { Page } from '@playwright/test';

import { TENANTS, USERS } from '../fixtures/accounts';
import { atPhoneWidths, expectFullScreenDialog, expectNoHorizontalScroll, expectTouchTarget } from '../fixtures/responsive';
import { login, tenantLogin } from '../fixtures/session';
import { expect, test } from '../fixtures/test';
import { loginBcPhong } from '../fixtures/tickets';
import { msg } from '../fixtures/ui';

/** Thời gian chờ một câu trả lời của trợ lý giả lập, mili giây. */
const ANSWER_TIMEOUT = 15_000;
/** Số phiên thêm vào dữ liệu mock để lịch sử dài hơn một lô 20 phiên. */
const EXTRA_SESSIONS = 22;

const openDrawer = (page: Page) => page.locator('.ant-drawer-content-wrapper:visible');
const historyCards = (page: Page) => page.getByTestId('history-session-card');

/** Đăng nhập một người của Hoàng Long (doanh nghiệp có trợ lý ảo) và chờ về trang chủ. */
async function loginHoangLong(page: Page, username: string = USERS.staff) {
  await login(page, tenantLogin('hoanglong'), username);
  await expect(page).toHaveURL(/\/t\/hoanglong$/);
}

/** Trang không cuộn dọc: nội dung cao không quá khung nhìn (trang hỏi đáp tự cuộn trong khung hội thoại). */
async function expectNoVerticalScroll(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight), { message: 'phần trang cao hơn khung nhìn' })
    .toBeLessThanOrEqual(1);
}

/** Thêm `count` phiên hỏi đáp trống cho `nhanvien` Hoàng Long, cập nhật cách nhau một giờ, rồi ghi vào bộ nhớ trình duyệt. */
async function addChatSessions(page: Page, count: number) {
  await page.evaluate((total) => {
    const probe = (window as unknown as { __sflowDebug: { db(): { tenantDbs: Record<string, { chatSessions: { id: number; userId: number; title: string | null; createdAt: string; updatedAt: string }[]; seq: { chatSession: number } }> } } }).__sflowDebug;
    const db = probe.db();
    const tenant = db.tenantDbs.hoanglong;
    const owner = tenant.chatSessions.find((chat) => chat.title === 'Nghỉ phép năm');
    if (!owner) throw new Error('Không thấy phiên mẫu "Nghỉ phép năm" của nhân viên Hoàng Long');
    for (let index = 1; index <= total; index += 1) {
      tenant.seq.chatSession += 1;
      const at = new Date(Date.now() - (index + 200) * 3_600_000).toISOString();
      tenant.chatSessions.push({ id: tenant.seq.chatSession, userId: owner.userId, title: `Phiên thử ${index}`, createdAt: at, updatedAt: at });
    }
    window.localStorage.setItem('sflow.mock.db', JSON.stringify(db));
  }, count);
}

test('Bảng điều khiển trên điện thoại: không cuộn ngang ở ba bề rộng; danh sách việc chờ trải hết bề ngang; thẻ số đủ lớn để chạm và mở danh sách đơn', async ({ page }) => {
  await loginBcPhong(page, USERS.manager);
  const assignedRow = page.getByTestId('assigned-row').first();
  await atPhoneWidths(page, async (width) => {
    await expect(assignedRow).toBeVisible();
    await expectNoHorizontalScroll(page);
    // Danh sách việc không bị ép cạnh khối "Đơn tôi gửi" thành cột hẹp: dòng việc gần bằng cả khung bảng điều khiển
    const rowWidth = (await assignedRow.boundingBox())?.width ?? 0;
    const boardWidth = (await page.getByTestId('tenant-dashboard').boundingBox())?.width ?? 0;
    expect(rowWidth, `dòng việc rộng ${rowWidth} px trong khung ${boardWidth} px ở màn ${width} px`).toBeGreaterThan(boardWidth * 0.75);
  });
  await expect(page.getByTestId('block-department')).toBeVisible();
  const assignedCard = page.getByTestId('card-assigned');
  await expectTouchTarget(assignedCard);
  await assignedCard.tap();
  await expect(page).toHaveURL(/\/tickets\?tab=assigned/);
});

test('Bảng điều khiển của quản trị doanh nghiệp: khối toàn doanh nghiệp xếp hai thẻ một hàng, cảnh báo cấu hình đọc được, không cuộn ngang', async ({ page }) => {
  await loginBcPhong(page, USERS.admin);
  await atPhoneWidths(page, async () => {
    await expect(page.getByTestId('block-tenant')).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
  await page.setViewportSize({ width: 360, height: 844 });
  const users = await page.getByTestId('card-users').boundingBox();
  const departments = await page.getByTestId('card-departments').boundingBox();
  expect(users && departments && Math.abs(users.y - departments.y) < 2, 'thẻ nhân viên và đơn vị nằm cùng một hàng').toBe(true);
  await expect(page.getByTestId('block-config')).toBeVisible();
});

test('Hỏi đáp trên điện thoại: trang vừa một màn, ô nhập ở đáy; danh sách phiên mở trong ngăn kéo, chạm một phiên thì ngăn kéo đóng và hiện hội thoại', async ({ page }) => {
  await loginHoangLong(page);
  await page.goto('/t/hoanglong/assistant');
  const input = page.getByTestId('chat-input');
  await expect(page.getByTestId('chat-quota')).toBeVisible();
  await atPhoneWidths(page, async (width) => {
    await expect(input).toBeVisible();
    await expectNoHorizontalScroll(page);
    if (width >= 768) {
      // Từ 768 px cột phiên nằm cạnh khung hội thoại như trên máy tính
      await expect(page.getByTestId('session-list')).toBeVisible();
      return;
    }
    await expectNoVerticalScroll(page);
    const inputBox = await input.boundingBox();
    expect(inputBox && inputBox.y > 844 * 0.7, 'ô nhập nằm ở phần dưới màn').toBe(true);
  });
  await expectTouchTarget(page.getByRole('button', { name: /Gửi$/ }));
  await expect(page.getByTestId('session-list')).toBeHidden();

  const openSessions = page.getByTestId('open-sessions');
  await expectTouchTarget(openSessions);
  await openSessions.tap();
  const drawer = openDrawer(page);
  await expect(drawer).toBeVisible();
  await expect(drawer.getByTestId('session-list')).toContainText('Nghỉ phép năm');
  await expectTouchTarget(drawer.getByRole('button', { name: 'Xoá phiên Nghỉ phép năm' }), { iconOnly: true });
  await drawer.getByRole('button', { name: /^Nghỉ phép năm/ }).tap();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(/\/assistant\?session=\d+/);
  await expect(page.getByTestId('chat-question').first()).toHaveText('Nghỉ phép năm được bao nhiêu ngày?');
});

test('Hỏi trợ lý trên điện thoại: câu trả lời kèm nguồn; chạm nguồn thì popup nguồn phủ trọn màn, đóng được', async ({ page }) => {
  await loginHoangLong(page);
  await page.goto('/t/hoanglong/assistant');
  await expect(page.getByTestId('chat-quota')).toBeVisible();
  await page.getByTestId('chat-input').fill('Nghỉ kết hôn được mấy ngày?');
  await page.getByRole('button', { name: /Gửi$/ }).tap();
  const answer = page.getByTestId('chat-answer').last();
  await expect(answer).toHaveAttribute('data-kind', 'SOURCED', { timeout: ANSWER_TIMEOUT });
  await expectNoHorizontalScroll(page);

  const sourceLine = answer.getByTestId('answer-sources').getByRole('button').first();
  await expectTouchTarget(sourceLine);
  await expectTouchTarget(answer.getByRole('button', { name: 'Hữu ích', exact: true }), { iconOnly: true });
  await sourceLine.tap();
  const dialog = await expectFullScreenDialog(page);
  await expect(dialog.getByTestId('source-excerpt')).toBeVisible();
  await expectTouchTarget(dialog.getByRole('button', { name: 'Mở tài liệu gốc' }));
  await dialog.getByRole('button', { name: 'Đóng', exact: true }).tap();
  await expect(page.getByTestId('source-modal')).toBeHidden();
});

test('Lịch sử hỏi đáp trên điện thoại: phiên hiện dạng thẻ không cuộn ngang; cuộn tới cuối thì tải thêm tới hết; tìm trong ngăn kéo bộ lọc; đổi tên qua menu', async ({ page }) => {
  await loginHoangLong(page);
  await addChatSessions(page, EXTRA_SESSIONS);
  await page.goto('/t/hoanglong/assistant/history');
  await atPhoneWidths(page, async (width) => {
    if (width >= 768) {
      // Từ 768 px là bảng phân trang như trên máy tính
      await expect(page.locator('.ant-pagination')).toBeVisible();
    } else {
      await expect(historyCards(page).first()).toBeVisible();
    }
    await expectNoHorizontalScroll(page);
  });

  await expect(historyCards(page)).toHaveCount(20);
  await expect(page.locator('.ant-pagination')).toHaveCount(0);
  // Cuộn tới cuối như người dùng vuốt — lô kế về thì danh sách dài ra, cuộn tiếp tới khi hết
  await expect
    .poll(async () => {
      await page.mouse.wheel(0, 5_000);
      return historyCards(page).count();
    }, { message: 'số thẻ phiên sau khi cuộn tới cuối' })
    .toBe(4 + EXTRA_SESSIONS);
  await expect(page.getByTestId('history-feed-end')).toHaveText(`Đã hiện hết ${4 + EXTRA_SESSIONS} phiên`);

  await page.getByRole('button', { name: /Bộ lọc/ }).tap();
  const drawer = openDrawer(page);
  await drawer.getByRole('textbox', { name: 'Tìm kiếm' }).fill('kết hôn');
  await drawer.getByRole('textbox', { name: 'Tìm kiếm' }).press('Enter');
  await page.keyboard.press('Escape');
  await expect(historyCards(page)).toHaveCount(1);
  const card = historyCards(page).first();
  await expect(card).toContainText('Nghỉ phép năm');

  const more = card.getByRole('button', { name: /Thao tác khác/ });
  await expectTouchTarget(more, { iconOnly: true });
  await more.tap();
  await page.getByRole('menuitem', { name: 'Đổi tên' }).tap();
  const titleInput = page.getByLabel('Tiêu đề phiên');
  await titleInput.fill('Phép năm 2026');
  await titleInput.press('Enter');
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(card).toContainText('Phép năm 2026');
});

test('Thanh toán hoá đơn trên điện thoại: trang thanh toán một cột không cuộn ngang, nút thanh toán đủ lớn; cổng báo thất bại thì trang kết quả có nút Thử lại quay về trang thanh toán', async ({ page }) => {
  await loginBcPhong(page, USERS.admin);
  await page.goto(`/t/${TENANTS.bcphong.code}/billing?tab=invoices`);
  await page.locator('.ant-table-tbody tr.ant-table-row').filter({ hasText: 'HD-202610-0001' }).getByRole('button', { name: 'Thanh toán' }).tap();
  await expect(page).toHaveURL(/\/pay\/HD-202610-0001\?exp=\d+&sig=/);

  const payButton = page.getByRole('button', { name: 'Tiến hành thanh toán' });
  await atPhoneWidths(page, async () => {
    await expect(page.getByText('1.000.000 VND')).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
  await expectTouchTarget(payButton);
  await payButton.tap();
  await expect(page).toHaveURL(/\/dev\/mock-gateway\?/);
  await page.getByRole('button', { name: 'Thất bại / khách huỷ' }).tap();
  await expect(page).toHaveURL(/\/pay\/HD-202610-0001\/result\?/);

  const retry = page.getByRole('button', { name: 'Thử lại' });
  await atPhoneWidths(page, async () => {
    await expect(retry).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
  await expectTouchTarget(retry);
  await retry.tap();
  await expect(page).toHaveURL(/\/pay\/HD-202610-0001\?exp=/);
});
