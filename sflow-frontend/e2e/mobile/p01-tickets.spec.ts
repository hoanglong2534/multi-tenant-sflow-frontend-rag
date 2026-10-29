/**
 * Kiểm thử giao diện điện thoại của nhóm màn đơn từ: chọn mẫu đơn, soạn đơn (hàng nút dính đáy, tài liệu liên quan ở cuối và
 * gập sẵn), danh sách đơn (thẻ đơn, bộ lọc và sắp xếp trong ngăn kéo, duyệt nhanh), chi tiết đơn (thanh Duyệt · Từ chối ·
 * Thêm dính đáy, các popup xử lý phủ trọn màn), hiệu chỉnh và gửi lại, đề nghị chờ quyết định, hàng đợi việc chung. Chạy ở
 * project `edge-phone` (390 px), từng ca tự đổi sang 360 và 768 px. Đơn mẫu BC Phong: 21 nghỉ phép của Nguyễn Văn An chờ
 * trưởng phòng · 15 tạm ứng chờ hiệu chỉnh · 9 có đề nghị huỷ chờ Giám đốc · 22, 23 ở hàng đợi chung.
 */
import { expect, test, type Page } from '@playwright/test';

import { USERS } from '../fixtures/accounts';
import { atPhoneWidths, expectFullScreenDialog, expectNoHorizontalScroll, expectPinnedToBottom, expectTouchTarget } from '../fixtures/responsive';
import { login, tenantLogin } from '../fixtures/session';
import { loginBcPhong, openTicket } from '../fixtures/tickets';

/** Thanh nút xử lý dính đáy của trang chi tiết đơn. */
const actionBar = (page: Page) => page.getByTestId('ticket-actions');
/** Nút trên thanh xử lý — tên nút antd có kèm tên biểu tượng nên so phần cuối tên. */
const barButton = (page: Page, name: string) => actionBar(page).getByRole('button', { name: new RegExp(`(^| )${name}$`) });
const openDrawer = (page: Page) => page.locator('.ant-drawer-content-wrapper:visible');
const openMenu = (page: Page) => page.locator('.ant-dropdown-menu:visible');
/** Hàng nút neo đáy của trang soạn đơn, hiệu chỉnh. */
const formBar = (page: Page) => page.getByTestId('phone-sticky-bar');

/** Mở menu "Thêm" của thanh xử lý rồi chạm một mục. */
async function tapMoreAction(page: Page, item: string) {
  await barButton(page, 'Thêm').tap();
  await openMenu(page).getByRole('menuitem', { name: item }).tap();
}

test('Chọn mẫu đơn: không cuộn ngang ở ba bề rộng, dải lĩnh vực vuốt ngang trong dải; nút Tạo đơn đủ lớn để chạm và mở trang soạn đơn', async ({
  page,
}) => {
  await loginBcPhong(page, USERS.staff);
  await page.goto('/t/bcphong/tickets/new');
  const createButton = page.getByRole('button', { name: 'Tạo đơn Đề nghị tạm ứng' });
  await atPhoneWidths(page, async () => {
    await expect(createButton).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
  // Dải lĩnh vực dài hơn màn: tự cuộn trong dải chứ không đẩy trang rộng ra
  const strip = page.getByTestId('category-strip');
  const overflow = await strip.evaluate((element) => element.scrollWidth > element.clientWidth);
  expect(overflow).toBe(true);
  await expectTouchTarget(createButton);
  await createButton.tap();
  await expect(page).toHaveURL(/\/tickets\/compose\/\d+$/);
});

test('Soạn đơn trên điện thoại: hàng nút Huỷ · Lưu nháp · Gửi đơn dính đáy màn khi cuộn; gửi thiếu trường thì báo lỗi; điền đủ rồi gửi thì mở chi tiết đơn', async ({
  page,
}) => {
  await loginBcPhong(page, USERS.staff);
  await page.goto('/t/bcphong/tickets/new');
  await page.getByRole('button', { name: 'Tạo đơn Đề nghị tạm ứng' }).tap();
  const submit = page.getByRole('button', { name: 'Gửi đơn' });
  await atPhoneWidths(page, async (width) => {
    await expect(submit).toBeVisible();
    await expectNoHorizontalScroll(page);
    // Từ 768 px là bố cục máy tính bảng — hàng nút về cuối biểu mẫu như trên máy tính
    if (width < 768) await expectPinnedToBottom(page, formBar(page));
  });
  await expectTouchTarget(submit);

  await submit.tap();
  await expect(page.getByTestId('error-summary')).toBeVisible();
  await expect(page).toHaveURL(/\/tickets\/compose\/\d+$/);

  await page.locator('#so_tien').fill('500000');
  await page.locator('#muc_dich').fill('Mua văn phòng phẩm cho phòng.');
  await submit.tap();
  await expect(page).toHaveURL(/\/t\/bcphong\/tickets\/\d+$/);
  await expect(page.getByTestId('waiting-banner')).toBeVisible();
});

test('Soạn đơn khi có trợ lý ảo: khối tài liệu liên quan nằm dưới biểu mẫu và gập sẵn; mở ra thấy tài liệu gợi ý', async ({ page }) => {
  await login(page, tenantLogin('hoanglong'), USERS.staff);
  await expect(page).toHaveURL(/\/t\/hoanglong$/);
  await page.goto('/t/hoanglong/tickets/compose/1');
  const panel = page.getByTestId('related-documents');
  await expect(panel).toBeVisible();
  const content = page.getByText('Nội dung đơn', { exact: true });
  const panelTop = (await panel.boundingBox())?.y ?? 0;
  const contentTop = (await content.boundingBox())?.y ?? 0;
  expect(panelTop).toBeGreaterThan(contentTop);
  await expect(panel.getByRole('button', { name: /Quy chế nghỉ phép 2026/ })).toHaveCount(0);

  const expand = panel.getByRole('button', { name: 'Mở rộng' });
  await expectTouchTarget(expand, { iconOnly: true });
  await expand.tap();
  await expect(panel.getByRole('button', { name: /Quy chế nghỉ phép 2026/ })).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test('Danh sách đơn trên điện thoại: mỗi đơn là một thẻ, không có tiêu đề cột, không cuộn ngang; ô tìm ở ngoài, sắp xếp nằm trong ngăn kéo bộ lọc', async ({
  page,
}) => {
  await loginBcPhong(page, USERS.admin);
  await page.goto('/t/bcphong/tickets?tab=all');
  const firstCard = page.getByTestId('ticket-row').first();
  await atPhoneWidths(page, async (width) => {
    await expect(firstCard).toBeVisible();
    await expectNoHorizontalScroll(page);
    if (width < 768) await expect(page.locator('.ant-table-thead')).toHaveCount(0);
  });
  // Thẻ đơn có trạng thái ngay cạnh mã đơn
  await expect(firstCard).toContainText('Chờ xử lý');

  const search = page.getByRole('textbox', { name: 'Mã đơn hoặc nội dung' });
  await expect(search).toBeVisible();
  const filterButton = page.getByTestId('filter-drawer-open');
  await expectTouchTarget(filterButton);
  await filterButton.tap();
  const sortSelect = openDrawer(page).locator('.ant-select').filter({ has: page.getByRole('combobox', { name: 'Sắp xếp' }) });
  await expect(sortSelect).toBeVisible();
  await sortSelect.tap();
  await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').getByText('Gửi cũ nhất trước', { exact: true }).tap();
  await expect(page).toHaveURL(/sort=submittedAt%2Casc/);
  await openDrawer(page).getByRole('button', { name: 'Xem kết quả' }).tap();
  await expect(openDrawer(page)).toBeHidden();
  await expectNoHorizontalScroll(page);
});

test('Duyệt nhanh từ danh sách trên điện thoại: nút Duyệt nhanh đủ lớn để chạm, popup duyệt phủ trọn màn; duyệt xong đơn rời mục chờ tôi xử lý', async ({
  page,
}) => {
  await loginBcPhong(page, USERS.manager);
  await page.goto('/t/bcphong/tickets?tab=assigned');
  const quickApprove = page.getByTestId('quick-approve');
  await expect(quickApprove.first()).toBeVisible();
  const before = await quickApprove.count();
  expect(before).toBeGreaterThan(0);
  await expectTouchTarget(quickApprove.first());
  await quickApprove.first().tap();
  const dialog = await expectFullScreenDialog(page);
  await expectNoHorizontalScroll(page);
  const confirm = dialog.getByTestId('approve-confirm');
  await expectTouchTarget(confirm);
  await confirm.tap();
  await expect(dialog).toBeHidden();
  await expect(quickApprove).toHaveCount(before - 1);
});

test('Chi tiết đơn của người đang giữ bước: thanh Duyệt · Từ chối · Thêm dính đáy màn cả khi cuộn tới cuối; dòng thời gian và tệp đính kèm không cuộn ngang', async ({
  page,
}) => {
  await loginBcPhong(page, USERS.manager);
  await openTicket(page, 21);
  await atPhoneWidths(page, async (width) => {
    await expectNoHorizontalScroll(page);
    if (width < 768) await expectPinnedToBottom(page, actionBar(page));
  });
  for (const name of ['Duyệt', 'Từ chối', 'Thêm']) await expectTouchTarget(barButton(page, name));
  await expect(actionBar(page).getByRole('button')).toHaveCount(3);

  await page.getByRole('tab', { name: 'Tiến độ xử lý' }).tap();
  await expect(page.getByTestId('timeline-step').first()).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.mouse.wheel(0, 3000);
  await expectPinnedToBottom(page, actionBar(page));

  await page.getByRole('tab', { name: /Tệp đính kèm/ }).tap();
  await expectNoHorizontalScroll(page);
});

test('Popup xử lý đơn trên điện thoại phủ trọn màn: từ chối thiếu lý do bị báo, yêu cầu hiệu chỉnh, chuyển tiếp và xin chuyển việc mở từ menu Thêm; từ chối có lý do thì đơn kết thúc', async ({
  page,
}) => {
  await loginBcPhong(page, USERS.manager);
  await openTicket(page, 21);

  for (const item of ['Yêu cầu hiệu chỉnh', 'Chuyển tiếp', 'Xin chuyển việc']) {
    await tapMoreAction(page, item);
    const dialog = await expectFullScreenDialog(page);
    await expectNoHorizontalScroll(page);
    await dialog.getByRole('button', { name: 'Huỷ', exact: true }).tap();
    await expect(dialog).toBeHidden();
  }

  await barButton(page, 'Từ chối').tap();
  const dialog = await expectFullScreenDialog(page);
  const confirm = dialog.getByRole('button', { name: 'Xác nhận từ chối' });
  await expectTouchTarget(confirm);
  await confirm.tap();
  await expect(dialog.getByText('Nhập lý do.')).toBeVisible();
  await dialog.getByRole('textbox').fill('Trùng lịch nghỉ của bộ phận.');
  await confirm.tap();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('ticket-conclusion')).toBeVisible();
  // Đơn đã kết thúc: không còn nút xử lý nào nên không có thanh dính đáy
  await expect(actionBar(page)).toHaveCount(0);
});

test('Người gửi xem đơn đang chờ trên điện thoại: thanh dính đáy có nút Thu hồi đơn, popup thu hồi phủ trọn màn', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  await openTicket(page, 21);
  await expectPinnedToBottom(page, actionBar(page));
  const recall = barButton(page, 'Thu hồi đơn');
  await expectTouchTarget(recall);
  await recall.tap();
  const dialog = await expectFullScreenDialog(page);
  await dialog.getByRole('button', { name: 'Huỷ', exact: true }).tap();
  await expect(dialog).toBeHidden();
});

test('Hiệu chỉnh và gửi lại trên điện thoại: không cuộn ngang, hàng nút dính đáy, nút Huỷ đơn nằm trên thanh; gửi lại thì về chi tiết đơn', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  await page.goto('/t/bcphong/tickets/15/revise');
  const resubmit = page.getByRole('button', { name: 'Gửi lại', exact: true });
  await atPhoneWidths(page, async (width) => {
    await expect(resubmit).toBeVisible();
    await expectNoHorizontalScroll(page);
    if (width < 768) await expectPinnedToBottom(page, formBar(page));
  });
  await expect(page.getByRole('button', { name: /Huỷ đơn$/ })).toBeVisible();
  await expectTouchTarget(resubmit);
  await page.locator('#so_tien').fill('2500000');
  await resubmit.tap();
  await expect(page).toHaveURL(/\/tickets\/15$/);
});

test('Đề nghị chờ tôi quyết định trên điện thoại: không cuộn ngang, nút Chấp thuận đủ lớn để chạm, popup chấp thuận phủ trọn màn', async ({ page }) => {
  await loginBcPhong(page, 'giamdoc');
  await page.goto('/t/bcphong/requests');
  const approve = page.getByTestId('request-card').first().getByRole('button', { name: 'Chấp thuận' });
  await atPhoneWidths(page, async () => {
    await expect(approve).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
  await expectTouchTarget(approve);
  await approve.tap();
  const dialog = await expectFullScreenDialog(page);
  await dialog.getByTestId('request-approve-confirm').tap();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('request-card')).toHaveCount(0);
});

test('Hàng đợi việc chung trên điện thoại: không cuộn ngang, ô lọc giãn hết bề ngang; nhận việc bằng chạm thì mở chi tiết đơn với thanh xử lý dính đáy', async ({
  page,
}) => {
  await loginBcPhong(page, 'hotro01');
  await page.goto('/t/bcphong/queue');
  const claim = page.getByTestId('queue-claim').first();
  await atPhoneWidths(page, async () => {
    await expect(claim).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
  const filterBox = await page.getByLabel('Bộ phận').locator('xpath=ancestor::div[contains(@class,"ant-select ")]').boundingBox();
  const cardBox = await page.getByTestId('queue-card').first().boundingBox();
  expect(Math.round(filterBox?.width ?? 0)).toBe(Math.round(cardBox?.width ?? 0));
  await expectTouchTarget(claim);
  await claim.tap();
  await expect(page).toHaveURL(/\/tickets\/\d+$/);
  await expectPinnedToBottom(page, actionBar(page));
});
