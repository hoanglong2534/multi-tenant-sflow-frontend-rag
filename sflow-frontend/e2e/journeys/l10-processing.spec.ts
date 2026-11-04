/**
 * Kiểm thử phần xử lý đơn: duyệt / hoàn tất, từ chối, yêu cầu hiệu chỉnh (lần thứ tư tự bị từ chối), hiệu chỉnh và gửi lại
 * (đường đi thay đổi theo dữ liệu mới), người gửi tự huỷ, chuyển tiếp, giao việc bước chờ phân công, xin chuyển việc và
 * trang Đề nghị chờ tôi quyết định, uỷ quyền phê duyệt, hàng đợi việc chung, hai người cùng quyết một bước. Chạy trên dữ
 * liệu mock. Đơn mẫu BC Phong theo khoá: 8 nghỉ phép đang ở bước Nhân sự (Bùi Thanh Nga) · 9 nghỉ phép ở Ban Giám đốc
 * (Phạm Quốc Hùng) có đề nghị huỷ đang chờ · 10 nghỉ phép vòng 2 chờ trưởng phòng · 12 nghỉ phép ở Ban Giám đốc (Lê Minh
 * Châu) · 13 tạm ứng 800 nghìn chờ trưởng phòng · 15 tạm ứng chờ hiệu chỉnh · 17 tạm ứng 30 triệu chờ giao tay · 21 nghỉ
 * phép 3 ngày chờ trưởng phòng (bước duy nhất) · 22, 23 hỗ trợ kỹ thuật ở hàng đợi chung · 24 tạm ứng có đề nghị chuyển
 * việc đang chờ · 25 nghỉ phép đã bị yêu cầu hiệu chỉnh đủ 3 lần.
 */
import { expect, test, type Page } from '@playwright/test';

import { USERS } from '../fixtures/accounts';
import { loginBcPhong, mutateMockDb, openDropdown, openTicket, pickPerson, selectById, ticketCodeOf } from '../fixtures/tickets';
import { loginTenantAdmin, logout, msg } from '../fixtures/ui';

/** Nút trong khối hành động của trang chi tiết đơn. */
// Tên nút antd có kèm tên biểu tượng ("check Duyệt") nên so phần cuối tên
const actionButton = (page: Page, name: string) => page.getByTestId('ticket-actions').getByRole('button', { name: new RegExp(`(^| )${name}$`) });

/** Mở menu "Thêm" của khối hành động rồi bấm một mục — Firefox có lúc bỏ qua cú bấm đầu khi trang vừa vẽ lại, nên bấm lại tới khi mục hiện. */
async function pickMoreAction(page: Page, item: string) {
  const menuItem = page.locator('.ant-dropdown-menu').getByRole('menuitem', { name: item });
  await expect(async () => {
    if (!(await menuItem.isVisible())) await actionButton(page, 'Thêm').click();
    await expect(menuItem).toBeVisible({ timeout: 1_500 });
  }).toPass();
  await menuItem.click();
}

/** Mở chuông thông báo và trả danh sách thông báo. */
async function openBell(page: Page) {
  await page.getByRole('button', { name: /^Thông báo/ }).click();
  return page.getByRole('list', { name: 'Thông báo' });
}

/** Ngày cách hôm nay `days` ngày, dạng `dd/MM/yyyy`. */
function dayFromToday(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

/** Gõ khoảng ngày vào ô chọn khoảng ngày trong popup. */
async function typeRange(page: Page, from: string, to: string) {
  const inputs = page.getByRole('dialog').locator('.ant-picker-range input');
  await inputs.nth(0).click();
  await inputs.nth(0).fill(from);
  await inputs.nth(0).press('Enter');
  await inputs.nth(1).fill(to);
  await inputs.nth(1).press('Enter');
  await expect(inputs.nth(0)).toHaveValue(from);
  await expect(inputs.nth(1)).toHaveValue(to);
}

test('Duyệt bước cuối còn lại: popup báo đơn sẽ hoàn tất; duyệt xong đơn được duyệt và người gửi nhận thông báo', async ({ page }) => {
  await loginBcPhong(page, USERS.manager);
  await openTicket(page, 21);
  await expect(page.getByTestId('holder-banner')).toBeVisible();
  await actionButton(page, 'Duyệt').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('approve-summary')).toContainText('Nguyễn Văn An');
  await expect(dialog.getByTestId('approve-next')).toContainText('bước cuối cùng');
  await dialog.getByTestId('approve-confirm').click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('ticket-conclusion')).toContainText('Đơn đã được duyệt');
  await expect(actionButton(page, 'Duyệt')).toHaveCount(0);

  await logout(page);
  await loginBcPhong(page, USERS.staff);
  await expect(await openBell(page)).toContainText('đã được duyệt');
});

test('Duyệt có ý kiến: đơn chuyển sang bước kế và giao đúng người; người nhận thấy đơn ở mục chờ tôi xử lý', async ({ page }) => {
  await loginBcPhong(page, USERS.manager);
  await openTicket(page, 13);
  const code = await ticketCodeOf(page, 13);
  await actionButton(page, 'Duyệt').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('approve-next')).toContainText('bước 2/3 Kế toán trưởng duyệt');
  await dialog.getByLabel('Ý kiến').fill('Đồng ý, chi đúng mục đích.');
  await dialog.getByTestId('approve-confirm').click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('waiting-banner')).toContainText('Đặng Thu Trang');
  await page.getByRole('tab', { name: 'Tiến độ xử lý' }).click();
  await expect(page.getByTestId('timeline-log').filter({ hasText: 'Đồng ý, chi đúng mục đích.' })).toBeVisible();

  await logout(page);
  await loginBcPhong(page, 'ketoan.truong');
  await page.goto('/t/bcphong/tickets?tab=assigned');
  await expect(page.getByRole('link', { name: code })).toBeVisible();
});

test('Từ chối: lý do quá ngắn bị chặn, có nút chuyển sang yêu cầu hiệu chỉnh; từ chối xong đơn kết thúc kèm lý do', async ({ page }) => {
  await loginBcPhong(page, USERS.manager);
  await openTicket(page, 10);
  await actionButton(page, 'Từ chối').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('kết thúc đơn ngay');
  await expect(dialog.getByRole('button', { name: 'Chuyển sang yêu cầu hiệu chỉnh' })).toBeVisible();
  await dialog.getByLabel('Lý do từ chối').fill('abc');
  await dialog.getByRole('button', { name: 'Xác nhận từ chối' }).click();
  await expect(dialog).toContainText('Lý do dài 5–2000 ký tự.');
  await dialog.getByLabel('Lý do từ chối').fill('Thời gian nghỉ trùng đợt kiểm kê cuối năm.');
  await dialog.getByRole('button', { name: 'Xác nhận từ chối' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('ticket-conclusion')).toContainText('Thời gian nghỉ trùng đợt kiểm kê cuối năm.');
});

test('Đơn đã bị yêu cầu hiệu chỉnh đủ 3 lần: popup cảnh báo đỏ lần thứ tư; gửi yêu cầu thì đơn tự chuyển bị từ chối vì vượt số lần', async ({ page }) => {
  await loginBcPhong(page, USERS.manager);
  await openTicket(page, 25);
  await expect(page.getByTestId('ticket-subtitle')).toContainText('Đã hiệu chỉnh 3/3 lần');
  await actionButton(page, 'Yêu cầu hiệu chỉnh').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('revision-over-limit')).toBeVisible();
  await dialog.getByLabel('Nội dung cần sửa').fill('Vẫn chưa ghi rõ người bàn giao.');
  await dialog.getByRole('button', { name: 'Gửi — đơn sẽ bị từ chối' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('ticket-conclusion')).toContainText('Vượt số lần hiệu chỉnh cho phép');
});

test('Hiệu chỉnh và gửi lại: đầu trang hiện yêu cầu hiệu chỉnh; tăng số tiền thì báo đơn có thêm bước Ban Giám đốc; gửi lại đơn quay về đúng bước đã yêu cầu', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  await page.goto('/t/bcphong/tickets/15/revise');
  await expect(page.getByTestId('revision-banner')).toContainText('lần 1/3');
  await expect(page.getByTestId('revision-comment')).toContainText('Bổ sung hoá đơn gốc và lịch trình công tác.');
  await page.locator('#so_tien').fill('25000000');
  await expect(page.getByTestId('path-added')).toContainText('Ban Giám đốc duyệt');
  await expect(page.getByTestId('changed-mark')).toHaveCount(1);
  await page.getByRole('button', { name: 'Gửi lại', exact: true }).click();
  await expect(page).toHaveURL(/\/tickets\/15$/);
  await expect(page.getByTestId('waiting-banner')).toContainText('Trần Thị Bình');
  await expect(page.getByTestId('ticket-subtitle')).toContainText('Vòng nộp 2');
  await page.getByRole('tab', { name: 'Tiến độ xử lý' }).click();
  await expect(page.getByTestId('timeline-step')).toHaveCount(4);
});

test('Người gửi tự huỷ đơn đang chờ hiệu chỉnh: hỏi xác nhận bằng câu báo huỷ; huỷ xong đơn đã huỷ và người yêu cầu hiệu chỉnh nhận thông báo', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  await page.goto('/t/bcphong/tickets/15/revise');
  await expect(page.getByTestId('revision-banner')).toBeVisible();
  await page.getByRole('button', { name: 'Huỷ đơn' }).click();
  const confirm = page.getByRole('dialog');
  await expect(confirm.locator('[data-msg-code="MSG-117"]')).toBeVisible();
  await confirm.getByRole('button', { name: 'Huỷ đơn' }).click();
  await expect(page).toHaveURL(/\/tickets\/15$/);
  await expect(page.getByTestId('ticket-conclusion')).toBeVisible();

  await logout(page);
  await loginBcPhong(page, USERS.manager);
  await expect(await openBell(page)).toContainText('đã bị người gửi huỷ');
});

test('Chuyển tiếp: danh sách gợi ý không có người đã xử lý đơn; chuyển xong bước cũ thành đã chuyển tiếp, người nhận giữ bước mới và nhận thông báo', async ({ page }) => {
  await loginBcPhong(page, 'phogiamdoc');
  await openTicket(page, 12);
  await actionButton(page, 'Chuyển tiếp').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Chuyển cho người khác').click();
  const receiver = selectById(page, 'toUserId');
  await receiver.click();
  await expect(openDropdown(page)).toContainText('Phạm Quốc Hùng');
  await expect(openDropdown(page)).not.toContainText('Trần Thị Bình');
  await pickPerson(page, receiver, 'Phạm Quốc Hùng');
  await dialog.getByLabel('Lý do chuyển tiếp').fill('Nghỉ dài ngày cần Giám đốc quyết.');
  await dialog.getByLabel('Thời hạn cho bước mới').fill('24');
  await dialog.getByRole('button', { name: 'Xác nhận chuyển tiếp' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('waiting-banner')).toContainText('Phạm Quốc Hùng');
  await page.getByRole('tab', { name: 'Tiến độ xử lý' }).click();
  await expect(page.getByTestId('timeline-log').filter({ hasText: '→ Phạm Quốc Hùng' })).toBeVisible();

  await logout(page);
  await loginBcPhong(page, 'giamdoc');
  await expect(await openBell(page)).toContainText('giao xử lý đơn');
});

test('Giao việc bước chờ trưởng đơn vị phân công: trưởng phòng của người gửi chọn người trong nhóm xử lý của bước, đơn về tay người đó', async ({ page }) => {
  await loginBcPhong(page, USERS.manager);
  await openTicket(page, 17);
  await expect(page.getByTestId('waiting-banner')).toContainText('chờ trưởng đơn vị giao việc');
  await actionButton(page, 'Giao việc').click();
  const dialog = page.getByRole('dialog');
  await pickPerson(page, selectById(page, 'toUserId'), 'Lê Minh Châu');
  await dialog.getByRole('button', { name: 'Giao việc' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('waiting-banner')).toContainText('Lê Minh Châu');
});

test('Đề nghị chuyển việc: trưởng phòng thấy đề nghị ở trang chờ quyết định, chọn người nhận rồi chấp thuận; đề nghị sang tab đã quyết và việc về tay người mới', async ({ page }) => {
  await loginBcPhong(page, 'ketoan.truong');
  await page.goto('/t/bcphong/requests');
  const card = page.getByTestId('request-card').filter({ hasText: 'Võ Hải Yến' });
  await expect(card).toContainText('nhờ chị phân công người khác');
  await card.getByRole('button', { name: 'Chấp thuận' }).click();
  const dialog = page.getByRole('dialog');
  await pickPerson(page, selectById(page, 'toUserId'), 'Đặng Thu Trang');
  await dialog.getByTestId('request-approve-confirm').click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('request-empty')).toContainText('Không có đề nghị nào chờ bạn quyết định.');
  await page.getByRole('tab', { name: 'Đã quyết định' }).click();
  await expect(page.getByTestId('request-card').filter({ hasText: 'Võ Hải Yến' })).toContainText('Đã chấp thuận');

  await openTicket(page, 24);
  await expect(page.getByTestId('holder-banner')).toBeVisible();
});

test('Xin chuyển việc rồi bị từ chối: người giữ bước gửi đề nghị, quản trị từ chối kèm lý do, việc vẫn thuộc người cũ', async ({ page }) => {
  // Ba lần đăng nhập nối nhau — chạy song song nhiều luồng thì ca sát giới hạn 30 giây mặc định
  test.slow();
  await loginBcPhong(page, 'nhansu01');
  await openTicket(page, 8);
  await pickMoreAction(page, 'Xin chuyển việc');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Lý do').fill('Tôi đi đào tạo cả tuần, nhờ người khác lưu hồ sơ.');
  await dialog.getByRole('button', { name: 'Gửi đề nghị' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Bước hiện tại có đề nghị chuyển việc đang chờ trưởng đơn vị quyết định.')).toBeVisible();

  await logout(page);
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/requests');
  const card = page.getByTestId('request-card').filter({ hasText: 'Bùi Thanh Nga' });
  await card.getByRole('button', { name: 'Từ chối' }).click();
  const reject = page.getByRole('dialog');
  await reject.getByLabel('Lý do').fill('Hồ sơ cần lưu ngay trong tuần này.');
  await reject.getByRole('button', { name: 'Từ chối' }).click();
  await expect(reject).toBeHidden();
  await expect(page.getByTestId('request-card').filter({ hasText: 'Bùi Thanh Nga' })).toHaveCount(0);
  await openTicket(page, 8);
  await expect(page.getByTestId('waiting-banner')).toContainText('Bùi Thanh Nga');
});

test('Chấp thuận đề nghị huỷ: người đang giữ đơn chấp thuận, popup cảnh báo không hoàn tác được, đơn chuyển đã huỷ', async ({ page }) => {
  await loginBcPhong(page, 'giamdoc');
  await page.goto('/t/bcphong/requests');
  const card = page.getByTestId('request-card').filter({ hasText: 'đề nghị huỷ' });
  await expect(card).toContainText('Nguyễn Văn An');
  await card.getByRole('button', { name: 'Chấp thuận' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('không hoàn tác được');
  await dialog.getByTestId('request-approve-confirm').click();
  await expect(dialog).toBeHidden();
  await openTicket(page, 9);
  await expect(page.getByTestId('ticket-conclusion')).toBeVisible();
});

test('Uỷ quyền: khoảng chồng lấn bị chặn, khai hợp lệ thì có hiệu lực ngay và người được uỷ quyền thấy dải "đang thay mặt"; khai ngược lại trong khoảng trùng bị chặn vì tạo vòng', async ({ page }) => {
  await loginBcPhong(page, USERS.manager);
  await page.goto('/t/bcphong/delegations');
  await expect(page.getByTestId('delegation-row')).toHaveCount(2);
  await page.getByRole('button', { name: 'Khai uỷ quyền' }).first().click();
  await pickPerson(page, selectById(page, 'toUserId'), 'Lê Minh Châu');
  await typeRange(page, dayFromToday(11), dayFromToday(12));
  await page.getByTestId('delegation-save').click();
  await expect(msg(page, 'MSG-108')).toBeVisible();
  await typeRange(page, dayFromToday(0), dayFromToday(2));
  await page.getByTestId('delegation-save').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByTestId('delegation-row').filter({ hasText: 'Đang hiệu lực' })).toHaveCount(1);

  await logout(page);
  await loginBcPhong(page, 'phogiamdoc');
  await expect(page.getByTestId('acting-for')).toContainText('Trần Thị Bình');
  await page.goto('/t/bcphong/delegations');
  await page.getByRole('button', { name: 'Khai uỷ quyền' }).first().click();
  await pickPerson(page, selectById(page, 'toUserId'), 'Trần Thị Bình');
  await typeRange(page, dayFromToday(10), dayFromToday(12));
  await page.getByTestId('delegation-save').click();
  await expect(msg(page, 'MSG-109')).toBeVisible();
});

test('Hàng đợi chung: người trong nhóm thấy việc chưa nhận; nhận việc thì giữ việc; trả việc thì việc quay lại hàng đợi; người không thuộc nhóm nào thấy câu báo riêng', async ({ page }) => {
  await loginBcPhong(page, 'hotro01');
  await page.goto('/t/bcphong/queue');
  await expect(page.getByTestId('queue-card')).toHaveCount(2);
  await expect(page.getByTestId('queue-total')).toContainText('2 việc chưa nhận');
  await page.getByTestId('queue-card').first().getByTestId('queue-claim').click();
  await expect(page).toHaveURL(/\/tickets\/\d+$/);
  await expect(page.getByTestId('holder-banner')).toBeVisible();
  await pickMoreAction(page, 'Trả việc về hàng đợi');
  await page.getByRole('dialog').getByRole('button', { name: 'Trả việc về hàng đợi' }).click();
  await expect(page.getByTestId('waiting-banner')).toBeVisible();

  await logout(page);
  await loginBcPhong(page, USERS.staff);
  await page.goto('/t/bcphong/queue');
  await expect(page.getByTestId('queue-empty')).toContainText('không thuộc nhóm xử lý nào');
});

test('Hai người cùng nhận một việc: người bấm sau được báo việc vừa được người kia nhận và việc biến khỏi hàng đợi', async ({ page }) => {
  await loginBcPhong(page, 'hotro01');
  await page.goto('/t/bcphong/queue');
  await expect(page.getByTestId('queue-card')).toHaveCount(2);
  const firstCode = (await page.getByTestId('queue-card').first().getByRole('link').textContent()) ?? '';
  await mutateMockDb(
    page,
    `const other = tenant.users.find((user) => user.username === 'hotro02');
     const ticket = tenant.tickets.find((candidate) => candidate.ticketCode === ${JSON.stringify(firstCode)});
     const step = tenant.ticketSteps.find((candidate) => candidate.id === ticket.currentStepId);
     step.assigneeUserId = other.id; step.status = 'IN_PROGRESS'; step.startedAt = new Date().toISOString(); ticket.version += 1;`,
  );
  await page.getByTestId('queue-card').first().getByTestId('queue-claim').click();
  await expect(msg(page, 'MSG-97')).toContainText('Phan Thị Thu');
  await expect(page.getByTestId('queue-card')).toHaveCount(1);
});

test('Hai người cùng quyết một bước: người xác nhận sau được báo bước vừa được người khác duyệt; duyệt nhanh từ danh sách mở đúng popup duyệt', async ({ page }) => {
  await loginBcPhong(page, USERS.manager);
  await page.goto('/t/bcphong/tickets?tab=assigned');
  await expect(page.getByTestId('ticket-row').first()).toBeVisible();
  const code = await ticketCodeOf(page, 21);
  const row = page.getByTestId('ticket-row').filter({ hasText: code }).locator('xpath=ancestor::tr');
  await row.getByTestId('quick-approve').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(code);
  await mutateMockDb(
    page,
    `const ticket = tenant.tickets.find((candidate) => candidate.id === 21);
     const admin = tenant.users.find((user) => user.username === 'admin');
     ticket.version += 1;
     tenant.ticketLogs.push({ id: 99010, ticketId: 21, ticketStepId: ticket.currentStepId, submissionRound: 1, actorUserId: admin.id,
       onBehalfOfUserId: null, targetUserId: null, action: 'APPROVE', comment: null, actionDate: new Date().toISOString() });`,
  );
  await dialog.getByTestId('approve-confirm').click();
  await expect(dialog.locator('[data-msg-code="MSG-96"]')).toContainText('Nguyễn Thị Hương');
});
