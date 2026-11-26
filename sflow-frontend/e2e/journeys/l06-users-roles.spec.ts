/**
 * Kiểm thử Vai trò và quyền, Nhân viên (danh sách, hồ sơ, các popup), Nhập nhân viên hàng loạt và Hồ sơ cá nhân. Chạy trên
 * dữ liệu mock. Dữ liệu mẫu BC Phong (testing/mocks/seed/tenants.ts): Gói Tiêu chuẩn tối đa 20 người, đang có 18 · bốn vai trò
 * mẫu — Quản trị doanh nghiệp (hệ thống, 37 quyền), Quản lý (15 quyền, chỉ `quanly` giữ), Nhân viên (6 quyền), Nhân sự · `admin`
 * trưởng đơn vị gốc, `quanly` trưởng Phòng Kinh doanh · `bi.khoa` đang bị khoá · `nv04` đang khoá tạm.
 * Mỗi ca chạy trong ngữ cảnh trình duyệt mới nên dữ liệu luôn bắt đầu từ bản seed.
 */
import { readFileSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';
import { readSheet } from 'read-excel-file/node';

import { USERS } from '../fixtures/accounts';
import { login, tenantLogin } from '../fixtures/session';
import { loginTenantAdmin, logout, msg, rowOf, tableRows } from '../fixtures/ui';

/** Danh sách thả xuống đang mở — danh sách của ô chọn trước vẫn nằm ẩn trong trang nên phải chọn đúng cái đang hiện. */
const openDropdown = (page: Page) => page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)');

/** Ô chọn antd chứa ô nhập có `id` cho trước. */
const selectOf = (page: Page, id: string) => page.locator('.ant-select').filter({ has: page.locator(`#${id}`) });

/** Nút bị khoá được bọc trong một thẻ đứng ra nhận chuột để vẫn hiện chú giải — trả thẻ bọc đó. */
const wrapperOf = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).locator('xpath=ancestor::span[@data-disabled-reason]');

/**
 * Sửa thẳng dữ liệu mock của trình duyệt (như một quản trị viên khác vừa thao tác ở nơi khác) rồi ghi xuống bộ nhớ trình
 * duyệt để lần tải lại trang vẫn còn. `script` nhận vùng dữ liệu của BC Phong và Master.
 */
async function mutateMockDb(page: Page, script: string) {
  await page.evaluate((body) => {
    const probe = (window as unknown as { __sflowDebug: { db(): { tenantDbs: Record<string, unknown>; master: unknown } } }).__sflowDebug;
    const db = probe.db();
    new Function('tenant', 'master', body)(db.tenantDbs.bcphong, db.master);
    window.localStorage.setItem('sflow.mock.db', JSON.stringify(db));
  }, script);
}

/** Gõ để lọc rồi chọn một mục trong ô chọn antd. */
async function pickOption(page: Page, id: string, typed: string, optionText: string) {
  await expect(openDropdown(page)).toHaveCount(0);
  await expect(async () => {
    if ((await openDropdown(page).count()) === 0) {
      await selectOf(page, id).click();
      await page.keyboard.type(typed);
    }
    await openDropdown(page).locator('.ant-select-item-option').filter({ hasText: optionText }).first().click({ timeout: 2_000 });
    await expect(selectOf(page, id)).toContainText(optionText, { timeout: 1_000 });
  }).toPass();
}

/** Chọn một đơn vị trong ô chọn đơn vị dạng cây theo mã đơn vị. */
async function pickDepartment(page: Page, id: string, code: string) {
  await selectOf(page, id).click();
  await page.keyboard.type(code);
  await openDropdown(page).locator('.ant-select-tree-node-content-wrapper').filter({ hasText: `(${code})` }).click();
}

/** Mở menu thao tác của một dòng nhân viên rồi bấm một mục. */
async function rowAction(page: Page, fullName: string, item: string) {
  await expect(async () => {
    await page.getByRole('button', { name: `Thao tác với ${fullName}` }).click();
    await page.getByRole('menuitem', { name: item }).click({ timeout: 2_000 });
  }).toPass();
}

/** Kiểu nội dung của tệp Excel .xlsx. */
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Tệp CSV từ các dòng, dòng đầu là tiêu đề. */
function csvFile(name: string, lines: string[]) {
  return { name, mimeType: 'text/csv', buffer: Buffer.from(lines.join('\n'), 'utf-8') };
}

/** Dòng tiêu đề đúng tám cột của tệp nhập. */
const IMPORT_HEADER = 'Tên đăng nhập,Họ và tên,Thư điện tử,Điện thoại,Mã đơn vị,Mã chức danh,Mã vai trò,Ngôn ngữ';

/** Một dòng nhập hợp lệ cho người thứ `index`. */
const importLine = (index: number) => `nhap${index},Người nhập ${index},nhap${index}@bcphong.vn,,KD,NV,,vi`;

test('Vai trò hệ thống có biểu tượng khoá, không có nút sửa, xoá; mở ra là chế độ chỉ xem kèm dải giải thích', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/roles');
  await expect(tableRows(page)).toHaveCount(4);
  const systemRow = rowOf(page, 'TENANT_ADMIN');
  await expect(systemRow.getByRole('button', { name: 'Sửa' })).toHaveCount(0);
  await expect(systemRow.getByRole('button', { name: 'Xoá' })).toHaveCount(0);
  await expect(rowOf(page, 'MANAGER').getByRole('button', { name: 'Sửa' })).toBeVisible();
  // Vai trò Quản lý còn người giữ nên không có nút xoá
  await expect(rowOf(page, 'MANAGER').getByRole('button', { name: 'Xoá' })).toHaveCount(0);

  await systemRow.getByRole('link', { name: 'Quản trị doanh nghiệp', exact: true }).click();
  await expect(page.getByText('Đây là vai trò hệ thống')).toBeVisible();
  await expect(page.getByTestId('permission-counter')).toHaveText('Đã chọn 37/37');
  await expect(page.getByRole('button', { name: 'Lưu vai trò' })).toHaveCount(0);
});

test('Tạo vai trò: mã gợi ý từ tên, tìm quyền không dấu, chọn cả nhóm; trùng mã bị báo; không quyền nào thì hỏi lại', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/roles/new');
  await page.locator('#roleName').fill('Kế toán trưởng');
  await expect(page.locator('#roleCode')).toHaveValue('KE_TOAN_TRUONG');
  await page.getByPlaceholder('Tìm quyền').fill('duyet');
  await page.getByRole('checkbox', { name: 'Duyệt, từ chối, yêu cầu hiệu chỉnh' }).check();
  await expect(page.getByTestId('permission-counter')).toHaveText('Đã chọn 1/37');
  await page.getByPlaceholder('Tìm quyền').fill('');
  await page.getByRole('checkbox', { name: 'Chọn cả nhóm Báo cáo' }).check();
  await expect(page.getByTestId('permission-counter')).toHaveText('Đã chọn 3/37');
  await page.getByRole('button', { name: 'Lưu vai trò' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(page).toHaveURL(/\/roles$/);
  await expect(rowOf(page, 'KE_TOAN_TRUONG')).toContainText('3/37');

  await page.goto('/t/bcphong/roles/new');
  await page.locator('#roleName').fill('Kế toán trưởng');
  await page.getByRole('checkbox', { name: 'Chọn cả nhóm Báo cáo' }).check();
  await page.getByRole('button', { name: 'Lưu vai trò' }).click();
  await expect(page.getByText('Giá trị KE_TOAN_TRUONG đã tồn tại')).toBeVisible();

  await page.locator('#roleName').fill('Chưa có quyền');
  await page.getByRole('button', { name: 'Xoá chọn' }).click();
  await page.getByRole('button', { name: 'Lưu vai trò' }).click();
  await expect(msg(page, 'MSG-80')).toBeVisible();
  await page.getByRole('button', { name: 'Vẫn lưu' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(rowOf(page, 'CHUA_CO_QUYEN')).toContainText('0/37');
});

test('Nhân bản vai trò: biểu mẫu chép sẵn tập quyền, tên thêm "(bản sao)"', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/roles');
  await rowOf(page, 'MANAGER').getByRole('button', { name: 'Nhân bản' }).click();
  await expect(page.locator('#roleName')).toHaveValue('Quản lý (bản sao)');
  await expect(page.locator('#roleCode')).toHaveValue('QUAN_LY_BAN_SAO');
  await expect(page.getByTestId('permission-counter')).toHaveText('Đã chọn 15/37');
  await page.getByRole('button', { name: 'Lưu vai trò' }).click();
  await expect(rowOf(page, 'QUAN_LY_BAN_SAO')).toContainText('15/37');
});

test('Xoá vai trò: còn người giữ thì bị từ chối kèm tên người giữ; vai trò trống thì xoá được; số người giữ mở danh sách đã lọc', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/roles');
  await expect(tableRows(page)).toHaveCount(4);
  await mutateMockDb(
    page,
    `tenant.roles.push({ id: 5, code: 'TAM_A', name: 'Tạm A', description: null, isSystem: false, permissionCodes: ['REPORT_VIEW'], createdAt: new Date().toISOString() });
     tenant.roles.push({ id: 6, code: 'TAM_B', name: 'Tạm B', description: null, isSystem: false, permissionCodes: [], createdAt: new Date().toISOString() });
     tenant.seq.role = 6;`,
  );
  await page.reload();
  await expect(tableRows(page)).toHaveCount(6);
  // Có người vừa được gán vai trò A ở nơi khác trong lúc trang chưa làm mới
  await mutateMockDb(page, `tenant.users.find((u) => u.username === 'nv01').roleIds.push(5);`);
  await rowOf(page, 'TAM_A').getByRole('button', { name: 'Xoá' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click();
  await expect(msg(page, 'MSG-79')).toContainText('Hoàng Gia Bảo');
  await page.getByRole('button', { name: 'Đã hiểu' }).click();

  await rowOf(page, 'TAM_B').getByRole('button', { name: 'Xoá' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click();
  await expect(msg(page, 'MSG-03')).toBeVisible();
  await expect(rowOf(page, 'TAM_B')).toHaveCount(0);

  await rowOf(page, 'MANAGER').getByRole('link', { name: /Xem 5 người/ }).click();
  await expect(page).toHaveURL(/\/users\?roleId=2/);
  await expect(tableRows(page)).toHaveCount(5);
  await expect(rowOf(page, 'Trần Thị Bình')).toHaveCount(1);
});

test('Gỡ quyền có hiệu lực ngay: quản lý đang xem danh sách nhân viên bị gỡ quyền thì thao tác kế tiếp bị chặn, menu mất mục', async ({ page }) => {
  await login(page, tenantLogin('bcphong'), USERS.manager);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await page.goto('/t/bcphong/users');
  await expect(tableRows(page).first()).toBeVisible();
  const menuItem = page.locator('.ant-layout-sider').getByText('Danh sách nhân viên');
  await expect(menuItem).toBeVisible();
  await mutateMockDb(page, `const role = tenant.roles.find((r) => r.code === 'MANAGER'); role.permissionCodes = role.permissionCodes.filter((c) => c !== 'USER_VIEW');`);
  await page.getByRole('columnheader', { name: 'Họ và tên' }).click();
  await expect(msg(page, 'MSG-30')).toBeVisible();
  await expect(menuItem).toHaveCount(0);
});

test('Quản trị bỏ quyền xem nhân viên của vai trò Quản lý: quản lý đăng nhập lại không thấy mục, gõ thẳng địa chỉ thì bị chặn', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/roles/2');
  await page.getByRole('checkbox', { name: 'Xem danh sách nhân viên' }).uncheck();
  await page.getByRole('button', { name: 'Lưu vai trò' }).click();
  await expect(rowOf(page, 'MANAGER')).toContainText('14/37');
  await logout(page);
  await login(page, tenantLogin('bcphong'), USERS.manager);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await expect(page.locator('.ant-layout-sider').getByText('Danh sách nhân viên')).toHaveCount(0);
  await page.goto('/t/bcphong/users');
  await expect(msg(page, 'MSG-30')).toBeVisible();
});

test('Thêm nhân viên: tên đăng nhập gợi ý, vai trò mặc định theo chức danh; trùng tên đăng nhập bị báo; thư lỗi vẫn tạo được', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/users/new');
  await page.getByLabel('Họ và tên').fill('Lý Văn Mới');
  await expect(page.getByLabel('Tên đăng nhập')).toHaveValue('moilv');
  await page.getByLabel('Thư điện tử').fill('moi.lv@bcphong.vn');
  await pickDepartment(page, 'departmentId', 'KD');
  await pickOption(page, 'positionId', 'Nhân viên', 'Nhân viên (bậc 5)');
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(page).toHaveURL(/\/users\/\d+$/);
  await page.getByRole('tab', { name: 'Vai trò và quyền' }).click();
  await expect(page.getByTestId('assigned-roles')).toContainText('Nhân viên');
  await expect(page.getByTestId('assigned-roles')).toContainText('Mặc định theo chức danh');

  await page.goto('/t/bcphong/users/new');
  await page.getByLabel('Họ và tên').fill('Người Trùng Tên');
  await page.getByLabel('Tên đăng nhập').fill('nhanvien');
  await page.getByLabel('Thư điện tử').fill('trung@bcphong.vn');
  await pickDepartment(page, 'departmentId', 'KD');
  await pickOption(page, 'positionId', 'Nhân viên', 'Nhân viên (bậc 5)');
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(page.getByText('Giá trị nhanvien đã tồn tại')).toBeVisible();

  await page.getByLabel('Tên đăng nhập').fill('thu.loi');
  await page.getByLabel('Thư điện tử').fill('thu.loimail@bcphong.vn');
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(page).toHaveURL(/\/users\/\d+\?mailFailed=1$/);
  await expect(page.getByRole('button', { name: 'Gửi lại' })).toBeVisible();
});

test('Hết hạn mức số người dùng: nút "Thêm nhân viên" và "Nhập từ tệp" bị khoá, đầu trang nêu hạn mức', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/users');
  await expect(page.getByTestId('user-quota')).toHaveText('18/20 người');
  await mutateMockDb(page, `master.packages.find((p) => p.id === 1).maxUsers = 18;`);
  await page.reload();
  await expect(page.getByTestId('user-quota')).toHaveText('18/18 người');
  await expect(page.getByRole('button', { name: 'Thêm nhân viên', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Nhập từ tệp bảng tính' })).toBeDisabled();
  // Firefox có lúc bỏ qua lần rê chuột đầu khi trang vừa vẽ lại — rời chuột ra rồi rê lại tới khi chú giải hiện
  await expect(async () => {
    await page.mouse.move(0, 0);
    await wrapperOf(page, 'Thêm nhân viên').hover();
    await expect(page.getByRole('tooltip')).toContainText('cho phép tối đa 18 người dùng', { timeout: 1_500 });
  }).toPass();
});

test('Khoá tài khoản: người bị khoá không đăng nhập được; khoá quản trị viên cuối cùng bị từ chối; gỡ khoá tạm', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/users');
  await rowAction(page, 'Nguyễn Văn An', 'Khoá tài khoản');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Lý do').fill('Nghỉ phép dài hạn');
  await dialog.getByRole('button', { name: 'Khoá tài khoản' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(rowOf(page, 'Nguyễn Văn An')).toHaveCount(0);

  await rowAction(page, 'Nguyễn Thị Hương', 'Khoá tài khoản');
  await dialog.getByLabel('Lý do').fill('Thử khoá chính mình');
  await dialog.getByRole('button', { name: 'Khoá tài khoản' }).click();
  await expect(dialog.locator('[data-msg-code="MSG-81"]')).toBeVisible();
  await dialog.getByRole('button', { name: 'Huỷ' }).click();
  await expect(dialog).toBeHidden();

  await rowAction(page, 'Trương Mỹ Linh', 'Gỡ khoá tạm');
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(rowOf(page, 'Trương Mỹ Linh').getByLabel('Đang khoá tạm')).toHaveCount(0);

  await logout(page);
  await login(page, tenantLogin('bcphong'), USERS.staff);
  await expect(msg(page, 'MSG-12')).toBeVisible();
});

test('Gán vai trò: tự gỡ vai trò quản trị của chính mình bị từ chối; gán hàng loạt "thêm vào" cho hai người', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/users/1');
  await page.getByRole('tab', { name: 'Vai trò và quyền' }).click();
  await page.getByRole('button', { name: 'Gán vai trò' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('.ant-select-selection-item').filter({ hasText: 'Quản trị doanh nghiệp' }).locator('.ant-select-selection-item-remove').click();
  await dialog.getByRole('button', { name: 'Gán', exact: true }).click();
  await expect(dialog.locator('[data-msg-code="MSG-82"]')).toBeVisible();
  await dialog.getByRole('button', { name: 'Huỷ' }).click();
  await expect(dialog).toBeHidden();

  await page.goto('/t/bcphong/users');
  await rowOf(page, 'Hoàng Gia Bảo').getByRole('checkbox').check();
  await rowOf(page, 'Vũ Thị Mai').getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Gán vai trò hàng loạt' }).click();
  await expect(dialog.getByText('Gán vai trò cho 2 người')).toBeVisible();
  await pickOption(page, 'roleIds', 'Quản lý', 'Quản lý');
  await page.keyboard.press('Escape');
  await dialog.getByRole('button', { name: 'Gán', exact: true }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(rowOf(page, 'Hoàng Gia Bảo')).toContainText('Quản lý');
  await expect(rowOf(page, 'Vũ Thị Mai')).toContainText('Quản lý');
});

test('Đặt mật khẩu cụ thể: mật khẩu hiện đúng một lần; nhân viên đăng nhập bằng mật khẩu mới thì bị buộc đổi', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/users');
  await rowAction(page, 'Nguyễn Văn An', 'Đặt lại mật khẩu');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Đặt mật khẩu cụ thể' }).check();
  await dialog.getByLabel('Mật khẩu mới').first().fill('Moi12345x');
  await dialog.getByRole('button', { name: 'Đặt lại' }).click();
  await expect(dialog.getByTestId('shown-password')).toContainText('Moi12345x');
  await expect(msg(page, 'MSG-02')).toBeVisible();
  await dialog.getByRole('button', { name: 'Đóng' }).click();
  await logout(page);
  await login(page, tenantLogin('bcphong'), USERS.staff, 'Moi12345x');
  await expect(page).toHaveURL(/first-login\/change-password$/);
});

test('Xoá trưởng đơn vị bị chặn; xoá người thường biến khỏi danh sách; xuất dữ liệu cá nhân; ẩn danh hiện tên vô danh ở nhật ký', async ({ page }) => {
  // Bốn luồng trong một ca: trên Firefox mất khoảng 35–40 giây, vượt hạn 30 giây mặc định
  test.slow();
  await loginTenantAdmin(page, 'bcphong');
  const dialog = page.getByRole('dialog');
  await page.goto('/t/bcphong/users/2');
  await page.getByRole('button', { name: 'Thao tác khác' }).click();
  await page.getByRole('menuitem', { name: 'Xoá nhân viên' }).click();
  await dialog.getByLabel('Lý do').fill('Nghỉ việc theo đơn');
  await dialog.getByRole('button', { name: 'Xoá nhân viên' }).click();
  await expect(dialog.locator('[data-msg-code="MSG-83"]')).toContainText('Phòng Kinh doanh');
  await dialog.getByRole('button', { name: 'Huỷ' }).click();
  await expect(dialog).toBeHidden();

  await page.goto('/t/bcphong/users/8');
  await page.getByRole('button', { name: 'Thao tác khác' }).click();
  await page.getByRole('menuitem', { name: 'Xoá nhân viên' }).click();
  await dialog.getByLabel('Lý do').fill('Nghỉ việc theo đơn');
  await dialog.getByRole('button', { name: 'Xoá nhân viên' }).click();
  await expect(msg(page, 'MSG-03')).toBeVisible();
  await expect(page).toHaveURL(/\/users$/);
  await expect(rowOf(page, 'Vũ Thị Mai')).toHaveCount(0);

  await page.goto('/t/bcphong/users/9');
  await page.getByRole('button', { name: 'Thao tác khác' }).click();
  await page.getByRole('menuitem', { name: 'Xuất dữ liệu cá nhân' }).click();
  const downloadPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Xuất tệp' }).click();
  const download = await downloadPromise;
  await download.path();
  expect(download.suggestedFilename()).toBe('du-lieu-ca-nhan-nv03.xlsx');
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'Thao tác khác' }).click();
  await page.getByRole('menuitem', { name: 'Ẩn danh dữ liệu cá nhân' }).click();
  await dialog.getByLabel(/^Lý do/).fill('Văn bản yêu cầu số 12/2026');
  await dialog.getByLabel(/Gõ lại họ tên/).fill('Ngô Đức');
  await expect(dialog.getByRole('button', { name: 'Xác nhận ẩn danh' })).toBeDisabled();
  await dialog.getByLabel(/Gõ lại họ tên/).fill('Ngô Đức Thịnh');
  await dialog.getByRole('button', { name: 'Xác nhận ẩn danh' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Người dùng đã xoá #9/ })).toBeVisible();
  await expect(page.getByText('hồ sơ chỉ còn để xem')).toBeVisible();

  await page.goto('/t/bcphong/audit-logs');
  await expect(rowOf(page, 'Người dùng đã xoá #9').first()).toBeVisible();
});

test('Nhập hàng loạt: sai cấu trúc cột bị báo; có dòng lỗi thì xem riêng được; vượt hạn mức không tạo ai; nhập hợp lệ về danh sách', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/users/import');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Tải tệp mẫu' }).click();
  const download = await downloadPromise;
  const templatePath = await download.path();
  expect(download.suggestedFilename()).toBe('mau-nhap-nhan-vien.xlsx');

  // Tệp mẫu tải lên lại nguyên trạng: đọc được dòng ví dụ, bỏ qua các dòng ghi chú. Tệp tải về được lưu dưới tên tạm
  // không có đuôi, nên gửi lại kèm đúng tên tệp
  const fileInput = page.locator('input[type="file"]');
  await fileInput.setInputFiles({ name: download.suggestedFilename(), mimeType: XLSX_MIME, buffer: readFileSync(templatePath) });
  await expect(tableRows(page)).toHaveCount(1);
  await expect(tableRows(page)).toContainText('nguyenvana');

  await fileInput.setInputFiles(csvFile('sai-cot.csv', ['Tên đăng nhập,Họ và tên,Cột lạ', 'a,b,c']));
  await expect(msg(page, 'MSG-110')).toContainText('Cột lạ');

  const tooMany = [IMPORT_HEADER, ...Array.from({ length: 11 }, (_value, index) => importLine(index + 1))];
  await fileInput.setInputFiles(csvFile('qua-han-muc.csv', tooMany));
  await expect(page.getByTestId('import-remaining')).toHaveText('Gói của bạn còn 2 suất người dùng.');
  await expect(msg(page, 'MSG-112')).toBeVisible();
  await expect(page.getByRole('button', { name: /Xác nhận nhập/ })).toBeDisabled();

  await fileInput.setInputFiles(csvFile('co-loi.csv', [IMPORT_HEADER, importLine(1), importLine(2), 'nhanvien,Trùng Tên,trung@bcphong.vn,,KD,NV,,vi']));
  await expect(page.getByText('1 dòng có lỗi · 2 dòng hợp lệ.')).toBeVisible();
  await page.getByRole('button', { name: 'Chỉ xem dòng lỗi' }).click();
  await expect(tableRows(page)).toHaveCount(1);
  await expect(tableRows(page)).toContainText('Tên đăng nhập đã tồn tại.');
  const errorDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Tải về danh sách dòng lỗi' }).click();
  const errorFile = await errorDownload;
  expect(errorFile.suggestedFilename()).toBe('dong-loi-nhap-nhan-vien.xlsx');
  const [, errorRow] = await readSheet(await errorFile.path());
  expect(errorRow).toContain('nhanvien');
  expect(errorRow?.some((cell) => String(cell).includes('Tên đăng nhập đã tồn tại.'))).toBe(true);
  await page.getByRole('button', { name: 'Xác nhận nhập 2 dòng' }).click();
  await expect(page).toHaveURL(/\/users\?sort=createdAt,desc$/);
  await expect(tableRows(page).first()).toContainText('Người nhập');
  await expect(page.getByTestId('user-quota')).toHaveText('20/20 người');
});

test('Hồ sơ cá nhân: sửa điện thoại được, đơn vị và chức danh chỉ đọc; đổi ngôn ngữ áp dụng ngay; ảnh sai đuôi bị báo', async ({ page }) => {
  await login(page, tenantLogin('bcphong'), USERS.staff);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await page.goto('/t/bcphong/profile');
  await expect(page.getByText('Nguyễn Văn An').first()).toBeVisible();
  await expect(page.getByText('Phòng Kinh doanh')).toBeVisible();
  const saveButton = page.getByRole('button', { name: 'Lưu thay đổi' });
  await expect(saveButton).toBeDisabled();
  await page.getByLabel('Số điện thoại').fill('0911 222 333');
  await saveButton.click();
  await expect(msg(page, 'MSG-01')).toBeVisible();

  await page.getByTestId('avatar-input').setInputFiles({ name: 'anh.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') });
  await expect(msg(page, 'MSG-84')).toBeVisible();

  await page.locator('.ant-select').filter({ has: page.getByRole('combobox', { name: 'Ngôn ngữ giao diện' }) }).click();
  await openDropdown(page).getByText('English').click();
  await expect(page.getByText('Personal information')).toBeVisible();
  await page.locator('.ant-select').filter({ has: page.getByRole('combobox', { name: 'Interface language' }) }).click();
  await openDropdown(page).getByText('Tiếng Việt').click();
  await expect(page.getByText('Thông tin cá nhân')).toBeVisible();
});

test('Nhân viên mở thẳng trang vai trò bị chặn; quản lý xem được danh sách nhân viên nhưng không có nút thêm, khoá, chọn dòng, không có ô lọc chức danh, vai trò', async ({ page }) => {
  await login(page, tenantLogin('bcphong'), USERS.staff);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await page.goto('/t/bcphong/roles');
  await expect(msg(page, 'MSG-30')).toBeVisible();
  await logout(page);

  await login(page, tenantLogin('bcphong'), USERS.manager);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await page.goto('/t/bcphong/users');
  await expect(tableRows(page).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thêm nhân viên', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Thao tác với/ })).toHaveCount(0);
  await expect(tableRows(page).first().getByRole('checkbox')).toHaveCount(0);
  // Quản lý không có quyền xem chức danh, vai trò — hai ô lọc đó ẩn, ô lọc đơn vị vẫn có
  await expect(page.getByRole('combobox', { name: 'Đơn vị', exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Chức danh', exact: true })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Vai trò', exact: true })).toHaveCount(0);
});
