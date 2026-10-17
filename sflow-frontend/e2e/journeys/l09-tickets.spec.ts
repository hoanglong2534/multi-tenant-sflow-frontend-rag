/**
 * Kiểm thử các trang đơn từ: chọn mẫu đơn, soạn và sửa nháp, danh sách đơn theo tab, chi tiết đơn và dòng thời gian, thu
 * hồi, đề nghị huỷ, ô tìm mã đơn ở thanh trên. Chạy trên dữ liệu mock. Đơn mẫu BC Phong (testing/mocks/seed/tickets.ts), khoá
 * theo thứ tự dựng: 1 nghỉ phép bản v2 đã duyệt · 2 nháp "Đề nghị đi công tác" (mẫu đơn đã thu hồi) · 4 đơn của nv01 duyệt
 * thay mặt trưởng phòng · 9 nghỉ phép đang ở Ban Giám đốc, đã có đề nghị huỷ · 10 vòng nộp 2 · 12 nghỉ phép đang ở Ban Giám
 * đốc (Lê Minh Châu) · 17 tạm ứng 30 triệu chờ giao tay · 19 đơn của Phòng Kế toán · 21 nghỉ phép vừa gửi, chưa ai xử lý.
 * Mẫu đơn nghỉ phép đang dùng có khoá 3. Mỗi ca chạy trong ngữ cảnh trình duyệt mới nên dữ liệu luôn bắt đầu từ bản seed.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { USERS } from '../fixtures/accounts';
import { login, tenantLogin } from '../fixtures/session';
import { loginTenantAdmin, logout, msg, tableRows } from '../fixtures/ui';

/** Mẫu câu mã đơn: `<MÃ_MẪU>-<yyyyMM>-<4 chữ số>`. */
const LEAVE_CODE = /NGHIPHEP-\d{6}-\d{4}/;
/** Khoá mẫu đơn nghỉ phép đang dùng. */
const LEAVE_FORM_ID = 3;

/** Danh sách thả xuống đang mở — danh sách của ô chọn trước vẫn nằm ẩn trong trang nên phải chọn đúng cái đang hiện. */
const openDropdown = (page: Page) => page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)');

/** Ô chọn antd bọc ô có mã phần tử cho trước. */
const selectById = (page: Page, id: string) => page.locator('.ant-select').filter({ has: page.locator(`#${id}`) });

/** Bấm một mục trong ô chọn (mở ô nếu chưa mở). */
async function pickInSelect(page: Page, select: Locator, optionText: string) {
  await expect(async () => {
    if ((await openDropdown(page).count()) === 0) await select.click();
    await openDropdown(page).locator('.ant-select-item-option').filter({ hasText: optionText }).first().click({ timeout: 2_000 });
    await expect(select).toContainText(optionText, { timeout: 1_000 });
  }).toPass();
}

/** Gõ một ngày `dd/MM/yyyy` vào ô chọn ngày có mã phần tử cho trước. */
async function typeDate(page: Page, id: string, date: string) {
  const input = page.locator(`#${id}`);
  await input.click();
  await input.fill(date);
  await input.press('Enter');
  await expect(input).toHaveValue(date);
}

/** Điền đủ đơn nghỉ phép: loại nghỉ, số ngày, ngày bắt đầu, kết thúc. */
async function fillLeave(page: Page, days: number) {
  await pickInSelect(page, selectById(page, 'loai_nghi'), 'Nghỉ phép năm');
  await page.locator('#so_ngay').fill(String(days));
  await typeDate(page, 'tu_ngay', '20/12/2026');
  await typeDate(page, 'den_ngay', '24/12/2026');
}

/** Đăng nhập một người của BC Phong. */
async function loginBcPhong(page: Page, username: string) {
  await login(page, tenantLogin('bcphong'), username);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
}

/**
 * Sửa thẳng dữ liệu mock của trình duyệt (như một người khác vừa thao tác ở nơi khác) rồi ghi xuống bộ nhớ trình duyệt để
 * lần đọc sau thấy ngay. `script` nhận `tenant` (vùng dữ liệu BC Phong) và `master` (dữ liệu nền tảng).
 */
async function mutateMockDb(page: Page, script: string) {
  await page.evaluate((body) => {
    const probe = (window as unknown as { __sflowDebug: { db(): { master: unknown; tenantDbs: Record<string, unknown> } } }).__sflowDebug;
    const db = probe.db();
    new Function('tenant', 'master', body)(db.tenantDbs.bcphong, db.master);
    window.localStorage.setItem('sflow.mock.db', JSON.stringify(db));
  }, script);
}

/** Đọc mã một đơn mẫu từ dữ liệu mock. */
async function ticketCodeOf(page: Page, ticketId: number): Promise<string> {
  return page.evaluate((id) => {
    const probe = (window as unknown as { __sflowDebug: { db(): { tenantDbs: Record<string, { tickets: { id: number; ticketCode: string }[] }> } } }).__sflowDebug;
    return probe.db().tenantDbs.bcphong?.tickets.find((ticket) => ticket.id === id)?.ticketCode ?? '';
  }, ticketId);
}

/** Mở chi tiết một đơn và chờ đầu trang hiện. */
async function openTicket(page: Page, ticketId: number) {
  await page.goto(`/t/bcphong/tickets/${ticketId}`);
  await expect(page.getByTestId('ticket-subtitle')).toBeVisible();
}

test('Chọn mẫu đơn: chỉ hiện lĩnh vực có mẫu đơn đang dùng; tìm không thấy thì có câu hướng dẫn và nút xoá bộ lọc; khối đơn nháp nhắc hai đơn còn dở', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  await page.goto('/t/bcphong/tickets/new');
  const categories = page.getByRole('radiogroup', { name: 'Lĩnh vực' });
  await expect(categories).toContainText('Nhân sự');
  await expect(categories).toContainText('Công nghệ thông tin');
  await expect(categories).not.toContainText('Hành chính');
  await expect(page.getByTestId('catalog-form')).toHaveCount(5);
  await expect(page.getByTestId('draft-list').getByRole('link', { name: /Tiếp tục/ })).toHaveCount(2);

  await categories.getByText('Tài chính').click();
  await expect(page.getByTestId('catalog-form')).toHaveCount(1);
  await page.getByLabel('Tìm loại đơn: nghỉ phép, tạm ứng…').fill('không có loại này');
  await expect(page.getByText('Không tìm thấy loại đơn nào.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Xoá bộ lọc' }).click();
  await expect(page.getByTestId('catalog-form')).toHaveCount(5);
});

test('Doanh nghiệp đã gửi đủ số đơn của gói trong tháng: trang chọn mẫu đơn hiện câu hết hạn mức và khoá mọi nút Tạo đơn', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  await page.goto('/t/bcphong/tickets/new');
  await expect(page.getByTestId('catalog-form').first()).toBeVisible();
  await mutateMockDb(
    page,
    `const tenantRow = master.tenants.find((t) => t.code === 'bcphong');
     const pkg = master.packages.find((p) => p.id === tenantRow.packageId);
     const month = master.usages.filter((u) => u.tenantId === tenantRow.id).map((u) => u.periodMonth).sort().at(-1);
     master.usages.filter((u) => u.tenantId === tenantRow.id && u.periodMonth === month).forEach((u) => { u.ticketCount = pkg.maxTicketsPerMonth; });`,
  );
  await page.reload();
  await expect(msg(page, 'MSG-42')).toBeVisible();
  const createButtons = page.getByTestId('catalog-form').getByRole('button', { name: /Tạo đơn/ });
  await expect(createButtons.first()).toBeDisabled();
  await expect(createButtons.last()).toBeDisabled();
});

test('Lưu nháp khi còn bỏ trống trường bắt buộc vẫn được, đơn chưa có mã; danh sách "Đơn tôi gửi" có dòng nháp; mở lại thấy giữ nguyên dữ liệu', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  await page.goto(`/t/bcphong/tickets/compose/${LEAVE_FORM_ID}`);
  await expect(page.getByTestId('sender-block')).toContainText('Nguyễn Văn An');
  await page.locator('#ly_do').fill('Đi khám răng');
  await page.getByRole('button', { name: 'Lưu nháp' }).click();
  await expect(msg(page, 'MSG-07')).toBeVisible();
  await expect(page).toHaveURL(/\/t\/bcphong\/tickets\/\d+\/edit$/);

  await page.goto('/t/bcphong/tickets?tab=mine&status=DRAFT');
  await expect(tableRows(page).filter({ hasText: '(Nháp — chưa có mã)' })).toHaveCount(3);
  await tableRows(page).filter({ hasText: 'sửa' }).first().getByRole('link', { name: 'Tiếp tục soạn' }).click();
  await expect(page.locator('#ly_do')).toHaveValue('Đi khám răng');
});

test('Gửi đơn còn thiếu hoặc sai: đầu biểu mẫu tóm tắt số trường cần sửa, số ngày 100 hiện câu báo lỗi quản trị đã soạn, đơn vẫn là nháp', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  await page.goto(`/t/bcphong/tickets/compose/${LEAVE_FORM_ID}`);
  await page.locator('#so_ngay').fill('100');
  await page.getByRole('button', { name: 'Gửi đơn' }).click();
  await expect(page.getByTestId('error-summary')).toContainText('Còn 4 trường cần sửa');
  await expect(page.getByText('Số ngày nghỉ phải từ 1 đến 60 ngày.')).toBeVisible();
  await expect(page).toHaveURL(/\/tickets\/compose\/3$/);
});

test('Khối "Đơn sẽ đi qua" đổi theo dữ liệu: nghỉ 2 ngày chỉ qua trưởng đơn vị, nghỉ 5 ngày thêm bước Ban Giám đốc', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  await page.goto(`/t/bcphong/tickets/compose/${LEAVE_FORM_ID}`);
  const path = page.getByTestId('path-preview');
  await page.locator('#so_ngay').fill('2');
  await expect(path.getByTestId('path-step')).toHaveCount(1);
  await expect(path.getByTestId('path-step')).toContainText('Trưởng đơn vị duyệt — Trần Thị Bình');
  await page.locator('#so_ngay').fill('5');
  await expect(path.getByTestId('path-step')).toHaveCount(2);
  await expect(path.getByTestId('path-step').nth(1)).toContainText('Ban Giám đốc duyệt');
});

test('Gửi đơn hợp lệ: chi tiết đơn có mã đúng dạng, đang chờ trưởng phòng; trưởng phòng đăng nhập thấy chuông tăng, đơn ở tab "Chờ tôi xử lý" và mình đang giữ bước', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  await page.goto(`/t/bcphong/tickets/compose/${LEAVE_FORM_ID}`);
  await fillLeave(page, 5);
  await page.getByRole('button', { name: 'Gửi đơn' }).click();
  await expect(page).toHaveURL(/\/t\/bcphong\/tickets\/\d+$/);
  const heading = page.getByTestId('ticket-code');
  await expect(heading).toContainText(LEAVE_CODE);
  await expect(page.getByTestId('waiting-banner')).toContainText('Đơn đang chờ Trần Thị Bình xử lý ở bước Trưởng đơn vị duyệt');
  const code = ((await heading.textContent()) ?? '').match(LEAVE_CODE)?.[0] ?? '';

  await logout(page);
  await loginBcPhong(page, USERS.manager);
  await expect(page.getByRole('button', { name: /^Thông báo/ })).toHaveAccessibleName('Thông báo — 7 chưa đọc');
  await page.goto('/t/bcphong/tickets');
  await expect(page.getByRole('tab', { name: /Chờ tôi xử lý/, selected: true })).toBeVisible();
  await page.getByRole('link', { name: code }).click();
  await expect(page.getByTestId('holder-banner')).toContainText('Bạn đang giữ bước này');
});

test('Tệp đính kèm: chọn tệp sai đuôi bị báo ngay dưới ô; tệp đúng tải lên khi gửi, có ở tab "Tệp đính kèm" và tải về đúng tên', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  await page.goto(`/t/bcphong/tickets/compose/${LEAVE_FORM_ID}`);
  await fillLeave(page, 2);
  const fileInput = page.locator('[data-field-key="file_dinh_kem"] input[type="file"]');
  await fileInput.setInputFiles({ name: 'virus.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('MZ') });
  await expect(msg(page, 'MSG-84')).toBeVisible();
  await fileInput.setInputFiles({ name: 'giay-kham.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 thu') });
  await expect(page.getByTestId('ticket-file')).toContainText('giay-kham.pdf');
  await page.getByRole('button', { name: 'Gửi đơn' }).click();
  await expect(page).toHaveURL(/\/t\/bcphong\/tickets\/\d+$/);

  await page.getByRole('tab', { name: 'Tệp đính kèm (1)' }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Tải tệp giay-kham.pdf' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('giay-kham.pdf');
  await download.path();
});

test('Thu hồi đơn chưa ai xử lý: đơn chuyển "Đã thu hồi" và giữ mã; trưởng phòng không còn thấy ở "Chờ tôi xử lý"; người gửi sửa và gửi lại vẫn đúng mã cũ', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  await openTicket(page, 21);
  const code = (await page.getByTestId('ticket-code').textContent())?.trim() ?? '';
  await page.getByRole('button', { name: 'Thu hồi đơn' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Trần Thị Bình sẽ không còn thấy đơn này');
  await dialog.getByRole('button', { name: 'Thu hồi', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('ticket-code')).toHaveText(code);
  await expect(page.getByText('Đã thu hồi', { exact: true }).first()).toBeVisible();

  await logout(page);
  await loginBcPhong(page, USERS.manager);
  await page.goto('/t/bcphong/tickets?tab=assigned');
  await expect(tableRows(page).first()).toBeVisible();
  await expect(page.getByRole('link', { name: code })).toHaveCount(0);

  await logout(page);
  await loginBcPhong(page, USERS.staff);
  await openTicket(page, 21);
  await page.getByRole('button', { name: 'Sửa và gửi lại' }).click();
  await expect(page).toHaveURL(/\/tickets\/21\/edit$/);
  await page.getByRole('button', { name: 'Gửi đơn' }).click();
  await expect(page).toHaveURL(/\/tickets\/21$/);
  await expect(page.getByTestId('ticket-code')).toHaveText(code);
  await expect(page.getByTestId('waiting-banner')).toBeVisible();
});

test('Thu hồi trong lúc bước đầu vừa được duyệt ở nơi khác: hộp báo không thu hồi được và có nút chuyển sang gửi đề nghị huỷ', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  await openTicket(page, 21);
  await page.getByRole('button', { name: 'Thu hồi đơn' }).click();
  await mutateMockDb(
    page,
    `tenant.ticketLogs.push({ id: 99001, ticketId: 21, ticketStepId: null, submissionRound: 1, actorUserId: 2, onBehalfOfUserId: null,
       action: 'APPROVE', comment: null, actionDate: new Date().toISOString() });`,
  );
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Thu hồi', exact: true }).click();
  await expect(dialog.locator('[data-msg-code="MSG-101"]')).toBeVisible();
  await dialog.getByRole('button', { name: 'Gửi đề nghị huỷ' }).click();
  await expect(page.getByRole('dialog', { name: /Đề nghị huỷ đơn/ })).toBeVisible();
});

test('Đơn đã qua bước đầu: không có nút thu hồi, có "Đề nghị huỷ"; lý do quá ngắn bị chặn; gửi xong người đang giữ đơn nhận thông báo; đơn đã có đề nghị đang chờ thì máy chủ báo trùng', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  await openTicket(page, 12);
  await expect(page.getByRole('button', { name: 'Thu hồi đơn' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Đề nghị huỷ' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Lê Minh Châu quyết định');
  await dialog.getByLabel('Lý do đề nghị huỷ').fill('abc');
  await dialog.getByRole('button', { name: 'Gửi đề nghị huỷ' }).click();
  await expect(dialog).toContainText('Lý do dài 5–2000 ký tự.');
  await dialog.getByLabel('Lý do đề nghị huỷ').fill('Kế hoạch gia đình thay đổi, xin huỷ đơn.');
  await dialog.getByRole('button', { name: 'Gửi đề nghị huỷ' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('pending-cancel')).toContainText('Lê Minh Châu');

  // Đơn vòng 2 đang chờ trưởng phòng: người khác vừa gửi đề nghị huỷ cho chính đơn này trong lúc hộp đang mở
  await openTicket(page, 10);
  await page.getByRole('button', { name: 'Đề nghị huỷ' }).click();
  await mutateMockDb(
    page,
    `tenant.ticketCancelRequests.push({ id: 99002, ticketId: 10, requesterUserId: 3, reason: 'Đề nghị gửi từ máy khác',
       status: 'PENDING', decidedByUserId: null, decisionNote: null, decidedAt: null, createdAt: new Date().toISOString() });`,
  );
  const second = page.getByRole('dialog');
  await second.getByLabel('Lý do đề nghị huỷ').fill('Gửi lần nữa cho chắc chắn.');
  await second.getByRole('button', { name: 'Gửi đề nghị huỷ' }).click();
  await expect(second.locator('[data-msg-code="MSG-102"]')).toBeVisible();

  await page.keyboard.press('Escape');
  await logout(page);
  await loginBcPhong(page, 'phogiamdoc');
  await page.getByRole('button', { name: /^Thông báo/ }).click();
  await expect(page.getByRole('list', { name: 'Thông báo' })).toContainText('đề nghị huỷ đơn');
});

test('Phân công trên dòng thời gian: bước Ban Giám đốc chia đều cho hai người khác nhau; bước giao tay chưa có người nhận; bước xử lý thay hiện đủ hai tên', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await openTicket(page, 9);
  await page.getByRole('tab', { name: 'Tiến độ xử lý' }).click();
  const stepTwo = page.getByTestId('timeline-step').nth(1);
  await expect(stepTwo).toContainText('Phạm Quốc Hùng');
  await expect(stepTwo).toContainText('Phân công theo luật: Chia đều');

  await openTicket(page, 12);
  await page.getByRole('tab', { name: 'Tiến độ xử lý' }).click();
  await expect(page.getByTestId('timeline-step').nth(1)).toContainText('Lê Minh Châu');

  await openTicket(page, 17);
  await page.getByRole('tab', { name: 'Tiến độ xử lý' }).click();
  await expect(page.getByTestId('timeline-step').nth(2)).toContainText('Chưa có người nhận');

  await openTicket(page, 4);
  await page.getByRole('tab', { name: 'Tiến độ xử lý' }).click();
  await expect(page.getByTestId('timeline-step').first()).toContainText('thay mặt Trần Thị Bình');
  await expect(page.getByTestId('timeline-log').filter({ hasText: 'Duyệt' })).toContainText('Lê Minh Châu thay mặt Trần Thị Bình');
});

test('Đơn gửi lại sau hiệu chỉnh hiện số lần hiệu chỉnh, đánh dấu ô đã đổi và có lọc vòng nộp; đơn tạo theo phiên bản cũ mở lại đúng phiên bản và số trường', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  await openTicket(page, 10);
  await expect(page.getByTestId('ticket-subtitle')).toContainText('Đã hiệu chỉnh 1/3 lần');
  await expect(page.getByTestId('changed-mark')).toHaveCount(2);
  await page.getByRole('tab', { name: 'Tiến độ xử lý' }).click();
  await expect(page.getByRole('combobox', { name: 'Vòng nộp' })).toBeVisible();

  await openTicket(page, 1);
  await expect(page.getByTestId('ticket-subtitle')).toContainText('Đơn xin nghỉ phép v2');
  await expect(page.getByTestId('ticket-fields').locator('th')).toHaveCount(5);
});

test('Đơn nháp của mẫu đơn đã ngừng sử dụng: có dải cảnh báo, bấm gửi thì báo trạng thái không thực hiện được', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  await page.goto('/t/bcphong/tickets/2/edit');
  await expect(page.getByTestId('withdrawn-banner')).toBeVisible();
  await page.getByRole('button', { name: 'Gửi đơn' }).click();
  await expect(msg(page, 'MSG-34')).toBeVisible();
});

test('Phạm vi xem và ô tìm mã đơn: nhân viên mở đơn phòng khác bị báo không tìm thấy; gõ đúng mã thì mở chi tiết, mã lạ thì báo không tìm thấy; trưởng phòng có tab đơn của đơn vị, quản trị có tab toàn bộ đơn lọc được theo mẫu đơn', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  await page.goto('/t/bcphong/tickets/19');
  await expect(page).toHaveURL(/\/t\/bcphong\/status\/not-found$/);
  await expect(msg(page, 'MSG-32')).toBeVisible();

  const code = await ticketCodeOf(page, 21);
  const search = page.getByLabel('Tìm theo mã đơn…');
  await search.fill(code);
  await search.press('Enter');
  await expect(page).toHaveURL(/\/t\/bcphong\/tickets\/21$/);
  await search.fill('KHONGCO-202601-0001');
  await search.press('Enter');
  await expect(msg(page, 'MSG-32')).toBeVisible();

  await logout(page);
  await loginBcPhong(page, USERS.manager);
  await page.goto('/t/bcphong/tickets');
  await expect(page.getByRole('tab', { name: /Đơn của đơn vị/ })).toBeVisible();

  await logout(page);
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/forms');
  await page.getByRole('link', { name: /đơn đã tạo/ }).first().click();
  await expect(page).toHaveURL(/\/tickets\?tab=all&formId=\d+/);
  await expect(page.getByRole('tab', { name: /Toàn bộ đơn/, selected: true })).toBeVisible();
  await expect(tableRows(page).first()).toBeVisible();
  const rowTexts = await tableRows(page).allTextContents();
  const formName = rowTexts[0]?.match(/(Đơn xin nghỉ phép|Đề nghị tạm ứng|Yêu cầu [^·]+)/)?.[0] ?? '';
  for (const text of rowTexts) expect(text).toContain(formName);
});
