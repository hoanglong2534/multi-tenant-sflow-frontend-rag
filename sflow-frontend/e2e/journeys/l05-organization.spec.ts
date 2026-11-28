/**
 * Kiểm thử Cơ cấu tổ chức (cấp tổ chức, sơ đồ tổ chức, chức danh) và Nhận diện doanh nghiệp. Chạy trên dữ liệu mock.
 * Dữ liệu mẫu (testing/mocks/seed/tenants.ts): BC Phong 3 cấp, 6 đơn vị, Gói Tiêu chuẩn cho tối đa 10 đơn vị; chỉ đơn vị gốc
 * và Phòng Kinh doanh có trưởng; Phòng Kinh doanh có 6 người · Hoàng Long đủ 5 cấp, nhánh Khối Sản xuất sâu tới cấp 5 ·
 * chức danh Nhân viên có 8 người giữ.
 * Mỗi ca chạy trong ngữ cảnh trình duyệt mới nên dữ liệu luôn bắt đầu từ bản seed.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { USERS } from '../fixtures/accounts';
import { login, tenantLogin, waitForMotionSettled } from '../fixtures/session';
import { loginTenantAdmin, logout, msg, rowOf, tableRows } from '../fixtures/ui';

/** Ảnh PNG 1×1 điểm ảnh hợp lệ — logo nhỏ nhất để thử tải lên. */
const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/** Nút bị khoá được bọc trong một thẻ đứng ra nhận chuột để vẫn hiện chú giải — trả thẻ bọc đó. */
const wrapperOf = (button: Locator) => button.locator('xpath=ancestor::span[@data-disabled-reason]');

/** Ô chọn antd chứa ô nhập có `id` cho trước. */
const selectOf = (page: Page, id: string) => page.locator('.ant-select').filter({ has: page.locator(`#${id}`) });

/** Danh sách thả xuống đang mở — danh sách của ô chọn trước vẫn nằm ẩn trong trang nên phải chọn đúng cái đang hiện. */
const openDropdown = (page: Page) => page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)');

/** Gõ để lọc rồi chọn một mục trong ô chọn antd (danh sách thả xuống chỉ dựng vài mục đầu nên phải gõ trước). */
async function pickOption(page: Page, id: string, typed: string, optionText: string) {
  // Chờ danh sách của ô chọn trước đóng hẳn — lúc đang mờ dần nó vẫn được tính là đang mở
  await expect(openDropdown(page)).toHaveCount(0);
  // Firefox có lúc nuốt cú bấm khi danh sách còn đang hiện dần — chưa thấy mục trong ô thì mở lại và bấm lần nữa
  await expect(async () => {
    if ((await openDropdown(page).count()) === 0) {
      await selectOf(page, id).click();
      await page.keyboard.type(typed);
    }
    await openDropdown(page).locator('.ant-select-item-option').filter({ hasText: optionText }).first().click({ timeout: 2_000 });
    await expect(selectOf(page, id)).toContainText(optionText, { timeout: 1_000 });
  }).toPass();
}

/** Chọn một đơn vị trong ô chọn đơn vị dạng cây. */
async function pickDepartment(page: Page, id: string, code: string) {
  await selectOf(page, id).click();
  await page.keyboard.type(code);
  await openDropdown(page).locator('.ant-select-tree-node-content-wrapper').filter({ hasText: `(${code})` }).click();
}

/** Màu nền của mục menu đang chọn ở thanh bên. */
function selectedMenuColor(page: Page) {
  return page.locator('.ant-layout-sider .ant-menu-item-selected').first().evaluate((element) => getComputedStyle(element).backgroundColor);
}

test('Doanh nghiệp đã đủ 5 cấp: nút "Thêm cấp" bị khoá kèm câu "Đã đạt giới hạn 5 cấp tổ chức"', async ({ page }) => {
  await loginTenantAdmin(page, 'hoanglong');
  await page.goto('/t/hoanglong/org/levels');
  await expect(tableRows(page)).toHaveCount(5);
  await expect(page.getByText('Đã dùng 5/5 cấp')).toBeVisible();
  const addButton = page.getByRole('button', { name: 'Thêm cấp' });
  await expect(addButton).toBeDisabled();
  await expect(msg(page, 'MSG-72').first()).toContainText('Đã đạt giới hạn 5 cấp tổ chức');
});

test('Cấp tổ chức: thêm cấp, trùng tên báo dưới ô, đổi tên, xoá cấp chưa dùng; cấp còn đơn vị không xoá được', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/org/levels');
  await expect(page.getByTestId('level-preview')).toHaveText('Công ty→Phòng ban→Nhóm');

  await page.getByRole('button', { name: 'Thêm cấp' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Tên cấp').fill('Tổ');
  await dialog.getByRole('button', { name: 'Lưu' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(tableRows(page)).toHaveCount(4);
  await expect(page.getByTestId('level-preview')).toHaveText('Công ty→Phòng ban→Nhóm→Tổ');

  await page.getByRole('button', { name: 'Thêm cấp' }).click();
  await dialog.getByLabel('Tên cấp').fill('nhóm');
  await dialog.getByRole('button', { name: 'Lưu' }).click();
  await expect(dialog.getByText('Giá trị nhóm đã tồn tại')).toBeVisible();
  await dialog.getByRole('button', { name: 'Huỷ' }).click();
  await expect(dialog).toBeHidden();

  await rowOf(page, 'Tổ').getByRole('button', { name: 'Sửa Tổ' }).click();
  await dialog.getByLabel('Tên cấp').fill('Tổ công tác');
  await dialog.getByRole('button', { name: 'Lưu' }).click();
  await expect(rowOf(page, 'Tổ công tác')).toBeVisible();

  await rowOf(page, 'Tổ công tác').getByRole('button', { name: 'Xoá Tổ công tác' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click();
  await expect(msg(page, 'MSG-03')).toContainText('Đã xoá cấp Tổ công tác');
  await expect(tableRows(page)).toHaveCount(3);

  const usedDelete = rowOf(page, 'Phòng ban').getByRole('button', { name: 'Xoá Phòng ban' });
  await expect(usedDelete).toBeDisabled();
  await wrapperOf(usedDelete).hover();
  await expect(msg(page, 'MSG-74')).toContainText('vì còn 4 đơn vị đang dùng cấp này');
});

test('Đổi thứ tự cấp: hai cấp chưa dùng đổi chỗ được; đổi làm đơn vị đứng sai bậc so với đơn vị cha thì bị chặn và giữ thứ tự cũ', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/org/levels');
  for (const name of ['Tổ', 'Ca trực']) {
    await page.getByRole('button', { name: 'Thêm cấp' }).click();
    await page.getByRole('dialog').getByLabel('Tên cấp').fill(name);
    await page.getByRole('dialog').getByRole('button', { name: 'Lưu' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
  }
  await page.getByRole('button', { name: 'Đưa cấp Ca trực lên trên' }).click();
  await expect(page.getByTestId('level-preview')).toHaveText('Công ty→Phòng ban→Nhóm→Ca trực→Tổ');

  await page.getByRole('button', { name: 'Đưa cấp Nhóm lên trên' }).click();
  await expect(msg(page, 'MSG-73')).toBeVisible();
  await expect(page.getByTestId('level-preview')).toHaveText('Công ty→Phòng ban→Nhóm→Ca trực→Tổ');
});

test('Quản lý chỉ được xem tổ chức: thấy bảng cấp và cây đơn vị nhưng không có nút thêm, sửa, xoá; nhân viên mở thẳng trang chức danh thì bị báo không có quyền', async ({ page }) => {
  await login(page, tenantLogin('bcphong'), USERS.manager);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await page.goto('/t/bcphong/org/levels');
  await expect(tableRows(page)).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Thêm cấp' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Sửa / })).toHaveCount(0);

  await page.goto('/t/bcphong/org/chart');
  await expect(page.getByTestId('dept-node-KD')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thêm đơn vị' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Xoá / })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Xuất sơ đồ' })).toBeVisible();
  await logout(page);

  await login(page, tenantLogin('bcphong'), USERS.staff);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await page.goto('/t/bcphong/org/positions');
  await expect(msg(page, 'MSG-30')).toBeVisible();
});

test('Thêm đơn vị con: cấp tự chọn theo đơn vị cha; trưởng trùng phó bị báo; "Lưu và thêm tiếp" giữ đơn vị cha', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/org/chart');
  await page.getByRole('button', { name: 'Thêm đơn vị' }).click();
  const dialog = page.getByRole('dialog');
  await expect(selectOf(page, 'levelId')).toContainText('Phòng ban');
  await pickDepartment(page, 'parentId', 'KD');
  await expect(selectOf(page, 'levelId')).toContainText('Nhóm');

  await dialog.getByLabel('Mã đơn vị').fill('bl');
  await expect(dialog.getByLabel('Mã đơn vị')).toHaveValue('BL');
  await dialog.getByLabel('Tên đơn vị').fill('Nhóm Bán lẻ');
  await pickOption(page, 'managerId', 'Văn An', 'Nguyễn Văn An');
  await pickOption(page, 'deputyManagerId', 'Văn An', 'Nguyễn Văn An');
  await dialog.getByRole('button', { name: 'Lưu và thêm tiếp' }).click();
  await expect(dialog.getByText('Phó đơn vị phải khác trưởng đơn vị.')).toBeVisible();

  await pickOption(page, 'deputyManagerId', 'Gia Bảo', 'Hoàng Gia Bảo');
  await dialog.getByRole('button', { name: 'Lưu và thêm tiếp' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(dialog.getByLabel('Mã đơn vị')).toHaveValue('');
  await expect(selectOf(page, 'parentId')).toContainText('Phòng Kinh doanh (KD)');

  await dialog.getByLabel('Mã đơn vị').fill('BB');
  await dialog.getByLabel('Tên đơn vị').fill('Nhóm Bán buôn');
  await dialog.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('dept-node-BL')).toContainText('Trưởng: Nguyễn Văn An · Phó: Hoàng Gia Bảo');
  await expect(page.getByTestId('dept-node-BB')).toContainText('Chưa gán trưởng đơn vị');
});

test('Sai bậc cấp và vòng lặp: chọn cấp không liền sau cấp cha bị báo trong hộp; không chọn hay kéo được đơn vị vào chính nhánh con của nó', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/org/chart');
  await page.getByRole('button', { name: 'Sửa Nhóm Hỗ trợ kỹ thuật' }).click();
  const dialog = page.getByRole('dialog', { name: 'Sửa đơn vị Nhóm Hỗ trợ kỹ thuật' });
  await pickOption(page, 'levelId', '', '2. Phòng ban');
  await dialog.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(dialog.locator('[data-msg-code="MSG-76"]')).toContainText('Đơn vị con phải ở cấp liền sau là Nhóm');
  // Ô chọn đơn vị cha khoá chính đơn vị đang sửa — không tự chọn mình làm cha được
  await selectOf(page, 'parentId').click();
  await expect(openDropdown(page).locator('.ant-select-tree-treenode-disabled').filter({ hasText: '(HTKT)' })).toBeVisible();
  // Bấm ra ngoài để đóng danh sách — phím Esc sẽ đóng luôn cả hộp
  await dialog.getByText('Sửa đơn vị Nhóm Hỗ trợ kỹ thuật').click();
  await dialog.getByRole('button', { name: 'Huỷ' }).click();
  await expect(msg(page, 'MSG-70')).toBeVisible();
  await waitForMotionSettled(page);
  await page.getByRole('button', { name: 'Rời đi không lưu' }).click();
  await expect(dialog).toBeHidden();

  // Cây không cho thả một đơn vị vào chính nhánh con của nó — không có gì đổi, không gọi máy chủ
  await page.getByTestId('dept-node-CNTT').dragTo(page.getByTestId('dept-node-HTKT'));
  await expect(msg(page, 'MSG-01')).toHaveCount(0);
  await page.getByText('Bảng', { exact: true }).click();
  await expect(rowOf(page, 'HTKT')).toContainText('Phòng Công nghệ thông tin');
  await expect(rowOf(page, 'CNTT')).toContainText('Công ty TNHH BC Phong');
});

test('Kéo thả làm nhánh vượt 5 cấp thì bị chặn; kéo thả hợp lệ chuyển cả nhánh và đánh lại cấp', async ({ page }) => {
  await loginTenantAdmin(page, 'hoanglong');
  await page.goto('/t/hoanglong/org/chart');
  await page.getByTestId('dept-node-KSX').dragTo(page.getByTestId('dept-node-KD'));
  await expect(msg(page, 'MSG-76')).toBeVisible();
  await page.getByRole('button', { name: 'Đã hiểu' }).click();
  await expect(msg(page, 'MSG-76')).toBeHidden();

  await page.getByTestId('dept-node-BPCK').dragTo(page.getByTestId('dept-node-KD'));
  await expect(msg(page, 'MSG-01')).toBeVisible();
  // Lúc cây đang chạy hoạt cảnh mở nhánh, nút vừa chuyển có hai bản (chỗ cũ đang thu lại, chỗ mới) — chờ còn một
  await expect(page.getByTestId('dept-node-BPCK')).toHaveCount(1);
  // Bộ phận Cơ khí từ cấp 4 lên cấp 3 (dưới một Khối), Nhóm Hàn 1 theo xuống cấp 4
  await expect(page.getByTestId('dept-node-BPCK')).toContainText('Phòng ban');
  await expect(page.getByTestId('dept-node-NHAN1')).toContainText('Bộ phận');
});

test('Xoá đơn vị: còn nhân viên thì hộp từ chối nêu số người và số đơn vị con; đơn vị trống xoá được', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/org/chart');
  await page.getByRole('button', { name: 'Xoá Phòng Kinh doanh' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('[data-msg-code="MSG-77"]')).toContainText('vì còn 6 nhân viên và 0 đơn vị con');
  await expect(dialog.getByRole('link', { name: 'Xem danh sách nhân viên' })).toHaveAttribute('href', /\/t\/bcphong\/users\?departmentId=2$/);
  await dialog.getByRole('button', { name: 'Đã hiểu' }).click();
  await expect(dialog).toBeHidden();

  // Mọi phòng mẫu đều có người — thêm một tổ trống ngay dưới đơn vị gốc rồi xoá
  await page.getByRole('button', { name: 'Thêm đơn vị' }).click();
  const addDialog = page.getByRole('dialog');
  await addDialog.getByLabel('Mã đơn vị').fill('TAM');
  await addDialog.getByLabel('Tên đơn vị').fill('Tổ tạm');
  await addDialog.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(addDialog).toBeHidden();
  await page.getByRole('button', { name: 'Xoá Tổ tạm' }).click();
  await expect(dialog).toContainText('Thao tác này không hoàn tác được');
  await dialog.getByRole('button', { name: 'Xoá' }).click();
  await expect(msg(page, 'MSG-03')).toContainText('Đã xoá đơn vị Tổ tạm');
  await expect(page.getByTestId('dept-node-TAM')).toHaveCount(0);
});

test('Thêm đơn vị quá hạn mức của gói: câu báo nêu tên gói, hạn mức và số đang có', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/org/chart');
  await page.getByRole('button', { name: 'Thêm đơn vị' }).click();
  const dialog = page.getByRole('dialog');
  for (const index of [1, 2, 3, 4, 5]) {
    await dialog.getByLabel('Mã đơn vị').fill(`T${index}`);
    await dialog.getByLabel('Tên đơn vị').fill(`Tổ thử ${index}`);
    await dialog.getByRole('button', { name: 'Lưu và thêm tiếp' }).click();
    if (index < 5) await expect(dialog.getByLabel('Mã đơn vị')).toHaveValue('');
  }
  await expect(dialog.locator('[data-msg-code="MSG-45"]')).toContainText('Gói Tiêu chuẩn cho phép tối đa 10 đơn vị, doanh nghiệp đang có 10');
});

test('Tìm đơn vị tự mở nhánh; chế độ bảng lọc đơn vị chưa gán trưởng; xuất sơ đồ ra PNG và PDF', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/org/chart');
  await page.getByRole('button', { name: 'Thu gọn tất cả' }).click();
  await expect(page.getByTestId('dept-node-HTKT')).toHaveCount(0);
  await page.getByLabel('Tên hoặc mã đơn vị').fill('hỗ trợ');
  await expect(page.getByTestId('dept-node-HTKT')).toBeVisible();

  await page.getByLabel('Tên hoặc mã đơn vị').fill('không có đơn vị này');
  await expect(page.getByText('Không tìm thấy đơn vị nào.')).toBeVisible();
  await page.getByRole('button', { name: 'Xoá tìm kiếm' }).click();
  // Chờ địa chỉ trang bỏ từ khoá rồi mới đổi cách xem — bấm quá nhanh thì lần đổi sau đọc phải địa chỉ cũ
  await expect(page).not.toHaveURL(/q=/);

  await page.getByText('Bảng', { exact: true }).click();
  await expect(tableRows(page)).toHaveCount(6);
  await page.getByText('Chỉ đơn vị chưa gán trưởng').click();
  await expect(tableRows(page)).toHaveCount(2);
  await expect(page).toHaveURL(/view=table.*withoutManager=true/);

  for (const [label, pattern] of [
    ['Tệp ảnh PNG', /^so-do-to-chuc-.+\.png$/],
    ['Tệp PDF khổ A4', /^so-do-to-chuc-.+\.pdf$/],
  ] as const) {
    await page.getByRole('button', { name: 'Xuất sơ đồ' }).click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: label }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(pattern);
    // Chờ tệp tải xong trước khi ca kết thúc — đóng trình duyệt khi tệp còn đang tải làm Edge đóng hẳn
    await download.path();
  }
});

test('Chức danh: thêm kèm vai trò mặc định, mã trùng báo dưới ô, chức danh còn người giữ không xoá được, thang bậc xếp đúng', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/org/positions');
  await expect(tableRows(page).first()).toContainText('Giám đốc');

  await page.getByRole('button', { name: 'Thêm chức danh' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByLabel('Mã chức danh').fill('TN');
  await drawer.getByLabel('Tên chức danh').fill('Trưởng nhóm');
  await drawer.getByLabel('Thứ bậc').fill('4');
  await pickOption(page, 'defaultRoleIds', 'Quản', 'Quản lý');
  await page.keyboard.press('Escape');
  await drawer.getByRole('button', { name: 'Lưu' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(rowOf(page, 'Trưởng nhóm')).toContainText('Quản lý');
  await expect(page.getByTestId('rank-ladder')).toContainText('Bậc 4Trưởng nhóm');

  await page.getByRole('button', { name: 'Thêm chức danh' }).click();
  await drawer.getByLabel('Mã chức danh').fill('GD');
  await drawer.getByLabel('Tên chức danh').fill('Giám đốc 2');
  await drawer.getByRole('button', { name: 'Lưu' }).click();
  await expect(drawer.getByText('Giá trị GD đã tồn tại')).toBeVisible();
  await drawer.getByRole('button', { name: 'Huỷ' }).click();
  await expect(drawer).toBeHidden();

  const heldDelete = rowOf(page, 'Nhân viên').getByRole('button', { name: 'Xoá' });
  await expect(heldDelete).toBeDisabled();
  await wrapperOf(heldDelete).hover();
  await expect(msg(page, 'MSG-78')).toContainText('vì 12 nhân viên đang giữ chức danh này');

  // Mọi chức danh mẫu đều có người giữ — xoá chức danh vừa thêm, chưa ai giữ
  await rowOf(page, 'Trưởng nhóm').getByRole('button', { name: 'Xoá' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click();
  await expect(msg(page, 'MSG-03')).toContainText('Đã xoá chức danh Trưởng nhóm');
  await expect(page.getByTestId('rank-ladder')).not.toContainText('Trưởng nhóm');
});

test('Nhận diện doanh nghiệp: logo sai đuôi bị báo; logo đúng hiện ngay; màu khó đọc có nhắc nhưng vẫn lưu và thanh bên đổi màu ngay; doanh nghiệp khác không đổi; khôi phục mặc định', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/settings/branding');
  const fileInput = page.locator('input[type="file"]');
  await fileInput.setInputFiles({ name: 'logo.gif', mimeType: 'image/gif', buffer: TINY_PNG });
  await expect(msg(page, 'MSG-84')).toContainText('Chỉ chấp nhận png, jpg, jpeg, svg');

  await fileInput.setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: TINY_PNG });
  await expect(page.getByText('Đã cập nhật logo.')).toBeVisible();
  await expect(page.locator('.ant-layout-sider img')).toHaveCount(1);

  await page.getByLabel('Mã màu dạng #RRGGBB.').fill('#FDE047');
  await expect(page.getByText('Màu này khó đọc với chữ trắng')).toBeVisible();
  await page.getByLabel('Tên hiển thị').fill('BC Phong Group');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect.poll(() => selectedMenuColor(page)).toBe('rgb(253, 224, 71)');
  await expect(page.locator('.ant-layout-sider')).toContainText('BC Phong Group');
  await logout(page);

  // Doanh nghiệp khác giữ màu riêng của mình
  await loginTenantAdmin(page, 'hoanglong');
  await expect.poll(() => selectedMenuColor(page)).toBe('rgb(29, 78, 216)');
  await logout(page);

  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/settings/branding');
  await page.getByRole('button', { name: 'Khôi phục mặc định' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Khôi phục mặc định' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect.poll(() => selectedMenuColor(page)).toBe('rgb(200, 16, 46)');
  await expect(page.locator('.ant-layout-sider img')).toHaveCount(0);
});

test('Huỷ hộp đơn vị khi đang nhập dở thì hỏi bỏ thay đổi; chọn "Ở lại" giữ nguyên dữ liệu đã nhập', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/org/chart');
  await page.getByRole('button', { name: 'Thêm đơn vị' }).click();
  const formDialog = page.getByRole('dialog', { name: 'Thêm đơn vị' });
  await formDialog.getByLabel('Tên đơn vị').fill('Phòng Pháp chế');
  await formDialog.getByRole('button', { name: 'Huỷ' }).click();
  await expect(msg(page, 'MSG-70')).toBeVisible();
  await page.getByRole('button', { name: 'Ở lại' }).click();
  await expect(formDialog.getByLabel('Tên đơn vị')).toHaveValue('Phòng Pháp chế');

  await formDialog.getByRole('button', { name: 'Huỷ' }).click();
  // Chờ hộp hỏi hiện hẳn — bấm lúc hộp còn đang phóng to dần thì Firefox có lúc bỏ qua cú bấm
  await expect(msg(page, 'MSG-70')).toBeVisible();
  await waitForMotionSettled(page);
  await page.getByRole('button', { name: 'Rời đi không lưu' }).click();
  await expect(formDialog).toBeHidden();
});
