/**
 * Kiểm thử các trang mẫu đơn: danh mục lĩnh vực, danh sách mẫu đơn, thông tin chung, trình dựng bố cục, xem trước, lịch sử
 * phiên bản và các hộp xuất bản, thu hồi, nhân bản, thuộc tính trường, cảnh báo trường đang bị tham chiếu. Chạy trên dữ liệu
 * mock. Dữ liệu mẫu BC Phong (testing/mocks/seed/forms.ts): bốn lĩnh vực; năm mẫu đơn đang dùng — nghỉ phép (khoá 3, phiên
 * bản v3; v1, v2 đã bị thay), nghỉ của thực tập sinh (4), cấp thiết bị (5), tạm ứng (6), hỗ trợ kỹ thuật (7) · Đăng ký làm
 * thêm giờ (8) nháp chưa có trường, chưa gán quy trình · Đề nghị đi công tác (9) đã thu hồi. Gói Tiêu chuẩn cho 10 mẫu đơn.
 * Mỗi ca chạy trong ngữ cảnh trình duyệt mới nên dữ liệu luôn bắt đầu từ bản seed.
 */
import type { Locator, Page } from '@playwright/test';

import { USERS } from '../fixtures/accounts';
import { login, tenantLogin } from '../fixtures/session';
import { expect, test } from '../fixtures/test';
import { expectPicked } from '../fixtures/tickets';
import { loginTenantAdmin, msg, rowOf, tableRows } from '../fixtures/ui';

/** Danh sách thả xuống đang mở — danh sách của ô chọn trước vẫn nằm ẩn trong trang nên phải chọn đúng cái đang hiện. */
const openDropdown = (page: Page) => page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)');

/** Ô chọn antd bọc ô có mã phần tử cho trước. */
const selectById = (page: Page, id: string) => page.locator('.ant-select').filter({ has: page.locator(`#${id}`) });

/** Các thẻ trường trên trình dựng, theo thứ tự đang hiện. */
const fieldCards = (page: Page) => page.getByTestId('field-card');

/** Dòng của một phiên bản ở bảng lịch sử — khớp đúng ô số phiên bản (nút "So sánh với v1" cũng chứa chữ v1). */
const versionRow = (page: Page, version: string) => tableRows(page).filter({ has: page.getByRole('cell', { name: version, exact: true }) });

/** Các dòng lĩnh vực theo thứ tự đang hiện. */
const categoryRows = (page: Page) => page.getByTestId('category-row');

/** Nút bị khoá được bọc trong một thẻ đứng ra nhận chuột để vẫn hiện chú giải — trả thẻ bọc đó. */
const wrapperOf = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).locator('xpath=ancestor::span[@data-disabled-reason]');

/** Bấm một mục trong ô chọn (mở ô nếu chưa mở, gõ để lọc nếu cần). */
async function pickInSelect(page: Page, select: Locator, typed: string, optionText: string) {
  await expect(async () => {
    if ((await openDropdown(page).count()) === 0) {
      await select.click();
      if (typed) await page.keyboard.type(typed);
    }
    await openDropdown(page).locator('.ant-select-item-option').filter({ hasText: optionText }).first().click({ timeout: 2_000 });
    await expectPicked(select, optionText);
  }).toPass();
}

/** Mở menu "thao tác khác" của một dòng mẫu đơn rồi bấm một mục. */
async function rowAction(page: Page, formName: string, item: string) {
  await expect(async () => {
    await page.getByRole('button', { name: `Thao tác khác với ${formName}` }).click();
    await page.getByRole('menuitem', { name: item }).click({ timeout: 2_000 });
  }).toPass();
}

/**
 * Sửa thẳng dữ liệu mock của trình duyệt (như một người khác vừa thao tác ở nơi khác) rồi ghi xuống bộ nhớ trình duyệt để
 * lần tải lại trang vẫn còn. `script` nhận `tenant` (vùng dữ liệu BC Phong) và `master` (dữ liệu nền tảng).
 */
async function mutateMockDb(page: Page, script: string) {
  await page.evaluate((body) => {
    const probe = (window as unknown as { __sflowDebug: { db(): { master: unknown; tenantDbs: Record<string, unknown> } } }).__sflowDebug;
    const db = probe.db();
    new Function('tenant', 'master', body)(db.tenantDbs.bcphong, db.master);
    window.localStorage.setItem('sflow.mock.db', JSON.stringify(db));
  }, script);
}

/** Mở trình dựng của một phiên bản mẫu đơn và chờ các thẻ trường hiện. */
async function openBuilder(page: Page, formId: number) {
  await page.goto(`/t/bcphong/forms/${formId}/builder`);
  await expect(page.getByText('Bố cục mẫu đơn ·')).toBeVisible();
}

test('Lĩnh vực: mã trùng bị báo; thêm lĩnh vực mới thì có trong bộ lọc mẫu đơn; đổi thứ tự bằng bàn phím giữ sau khi tải lại; xoá lĩnh vực vừa có mẫu đơn bị chặn kèm số mẫu đơn', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/form-categories');
  await expect(categoryRows(page)).toHaveCount(4);

  await page.getByRole('button', { name: 'Thêm lĩnh vực' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Tên lĩnh vực').fill('Mua sắm');
  await expect(dialog.getByLabel('Mã lĩnh vực')).toHaveValue('MUA_SAM');
  await dialog.getByLabel('Mã lĩnh vực').fill('NHANSU');
  await dialog.getByRole('button', { name: 'Lưu' }).click();
  await expect(dialog).toContainText('Giá trị NHANSU đã tồn tại');
  await dialog.getByLabel('Mã lĩnh vực').fill('MUA_SAM');
  await dialog.getByRole('button', { name: 'Lưu' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(categoryRows(page)).toHaveCount(5);
  await expect(categoryRows(page).last()).toHaveAttribute('data-category-code', 'MUA_SAM');

  const handle = page.getByRole('button', { name: 'Kéo để đổi thứ tự lĩnh vực Mua sắm' });
  await handle.focus();
  // Chờ thẻ được nhấc, rồi chờ thẻ bên trên dịch xuống nhường chỗ, mới thả
  await page.keyboard.press('Space');
  await expect(handle).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowUp');
  await expect(categoryRows(page).nth(3)).toHaveAttribute('style', /translate3d\(0px, [1-9]/);
  await page.keyboard.press('Space');
  await expect(categoryRows(page).nth(3)).toHaveAttribute('data-category-code', 'MUA_SAM');
  await expect(msg(page, 'MSG-01').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Kéo để đổi thứ tự lĩnh vực Mua sắm' })).not.toHaveAttribute('aria-disabled', 'true');
  await page.reload();
  await expect(categoryRows(page).nth(3)).toHaveAttribute('data-category-code', 'MUA_SAM');
  await expect(categoryRows(page).nth(3)).toContainText('4.');

  await page.goto('/t/bcphong/forms');
  await page.getByRole('combobox', { name: 'Lĩnh vực' }).click();
  await expect(openDropdown(page).locator('.ant-select-item-option').filter({ hasText: 'Mua sắm' })).toHaveCount(1);
  await page.keyboard.press('Escape');

  await page.goto('/t/bcphong/form-categories');
  await expect(page.getByRole('button', { name: 'Xoá lĩnh vực Mua sắm' })).toBeVisible();
  // Một quản trị khác vừa chuyển mẫu đơn tạm ứng sang lĩnh vực mới — trang này chưa tải lại nên vẫn hiện nút xoá
  await mutateMockDb(
    page,
    `const category = tenant.formCategories.find((c) => c.categoryCode === 'MUA_SAM');
     tenant.formTemplates.filter((f) => f.formCode === 'TAMUNG').forEach((f) => { f.categoryId = category.id; });`,
  );
  await page.getByRole('button', { name: 'Xoá lĩnh vực Mua sắm' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click();
  await expect(msg(page, 'MSG-85')).toContainText('còn 1 mẫu đơn');
});

test('Danh sách mẫu đơn: mặc định ẩn mẫu đơn đã thu hồi, đang dùng xếp trước, đầu trang ghi 5/10 mẫu đơn đang dùng; mở từ quy trình thì lọc sẵn theo quy trình', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/forms');
  await expect(tableRows(page)).toHaveCount(6);
  await expect(page.getByTestId('form-quota')).toHaveText('5/10 mẫu đơn đang dùng');
  await expect(tableRows(page).first()).toContainText('Đang dùng');
  await expect(tableRows(page).last()).toContainText('DANGKY_LAMTHEM');
  await expect(tableRows(page).last()).toContainText('Chưa gán quy trình');
  await expect(rowOf(page, 'CONGTAC')).toHaveCount(0);

  await pickInSelect(page, page.locator('.ant-select').filter({ has: page.getByRole('combobox', { name: 'Trạng thái', exact: true }) }), '', 'Đã thu hồi');
  await page.keyboard.press('Escape');
  await expect(tableRows(page)).toHaveCount(7);
  await expect(rowOf(page, 'CONGTAC')).toContainText('Đã thu hồi');

  await page.goto('/t/bcphong/workflows');
  await page.getByRole('link', { name: 'Xem 2 mẫu đơn dùng quy trình Duyệt nghỉ phép 3 cấp' }).click();
  await expect(page).toHaveURL(/\/forms\?workflowId=1$/);
  await expect(tableRows(page)).toHaveCount(2);
  await expect(page.getByText('Quy trình: Duyệt nghỉ phép 3 cấp')).toBeVisible();
});

test('Tạo mẫu đơn: mã đã dùng (kể cả ở mẫu đơn đã thu hồi) bị báo dưới ô; lưu xong sang trình dựng trống có gợi ý', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/forms');
  await page.getByRole('button', { name: 'Tạo mẫu đơn' }).click();
  await expect(page).toHaveURL(/\/forms\/new$/);
  await page.getByLabel('Mã mẫu đơn').fill('CONGTAC');
  await page.getByLabel('Tên mẫu đơn').fill('Đặt xe công tác');
  await expect(page.getByText('ví dụ CONGTAC-')).toBeVisible();
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByText('Mã mẫu đơn CONGTAC đã tồn tại')).toBeVisible();

  await page.getByLabel('Mã mẫu đơn').fill('DATXE');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(page).toHaveURL(/\/forms\/\d+\/builder$/);
  await expect(page.getByText('Kéo một kiểu trường từ cột bên trái vào đây để bắt đầu.')).toBeVisible();
});

test('Gán quy trình nghỉ phép cho mẫu đơn thiếu trường số ngày: cảnh báo liệt kê từng điều kiện không giải được, vẫn lưu được', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/forms/8');
  await expect(page.getByLabel('Tên mẫu đơn')).toHaveValue('Đăng ký làm thêm giờ');
  await pickInSelect(page, selectById(page, 'workflowId'), 'nghỉ', 'Duyệt nghỉ phép 3 cấp (3 bước)');
  const warning = page.getByTestId('workflow-check-missing');
  await expect(warning).toContainText('Quy trình Duyệt nghỉ phép 3 cấp (3 bước) có điều kiện không giải được');
  await expect(warning.getByTestId('missing-condition')).toHaveCount(2);
  await expect(warning).toContainText('Bước 2 Ban Giám đốc duyệt có điều kiện so_ngay > 3 nhưng mẫu đơn không có trường so_ngay');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
});

test('Trình dựng: thêm đủ 7 kiểu trường bằng bấm và kéo thả, khai lựa chọn cho danh sách chọn, lưu; trang xem trước hiện đúng thứ tự', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await openBuilder(page, 8);
  for (const type of ['Văn bản ngắn', 'Văn bản dài', 'Số', 'Danh sách chọn', 'Hộp kiểm', 'Tệp đính kèm']) {
    await page.getByRole('button', { name: `Thêm trường ${type}` }).click();
  }
  await expect(fieldCards(page)).toHaveCount(6);

  // Kéo kiểu "Ngày" thả lên thẻ đầu tiên → trường mới nằm ở vị trí đầu
  const source = page.getByRole('button', { name: 'Thêm trường Ngày' });
  const target = fieldCards(page).first();
  const from = await source.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error('Không đo được vị trí kiểu trường hoặc thẻ trường');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 20, from.y + from.height / 2, { steps: 5 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 4, { steps: 15 });
  await page.mouse.up();
  await expect(fieldCards(page)).toHaveCount(7);
  await expect(fieldCards(page).first()).toHaveAttribute('data-field-key', 'ngay');

  // Danh sách chọn cần ít nhất hai lựa chọn
  await fieldCards(page).filter({ hasText: 'Danh sách chọn' }).click();
  await page.getByLabel('Lựa chọn thứ 1').fill('Ca sáng');
  await page.getByLabel('Lựa chọn thứ 2').fill('Ca chiều');
  await page.getByRole('button', { name: 'Áp dụng' }).click();
  await expect(page.getByTestId('unsaved-indicator')).toBeVisible();
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(page.getByTestId('unsaved-indicator')).toHaveCount(0);

  await page.getByRole('button', { name: 'Xem trước', exact: true }).click();
  await expect(page.getByTestId('preview-frame')).toBeVisible();
  const labels = await page.getByTestId('preview-frame').locator('.ant-form-item-label label').allTextContents();
  expect(labels).toEqual(['Ngày', 'Văn bản ngắn', 'Văn bản dài', 'Số', 'Danh sách chọn', 'Hộp kiểm', 'Tệp đính kèm']);
});

test('Thuộc tính trường: câu lỗi tuỳ biến hiện ngay ở khối thử; mã trùng bị báo và chặn chuyển sang trường khác tới khi sửa hoặc bỏ thay đổi; danh sách chọn một lựa chọn bị báo; hộp kiểm không lựa chọn là một ô', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await openBuilder(page, 5);
  await fieldCards(page).filter({ hasText: 'Số lượng' }).click();
  await page.getByLabel('Thông báo lỗi tuỳ biến').fill('Số lượng phải từ 1 đến 20 chiếc.');
  const tryIt = page.getByTestId('field-try-it');
  await tryIt.getByRole('spinbutton').fill('100');
  await expect(page.getByTestId('field-try-error')).toHaveText('Số lượng phải từ 1 đến 20 chiếc.');
  await page.getByRole('button', { name: 'Áp dụng' }).click();

  await fieldCards(page).filter({ hasText: 'Lý do' }).click();
  await page.getByLabel('Mã trường').fill('so_luong');
  await page.getByRole('button', { name: 'Áp dụng' }).click();
  await expect(page.getByText('Mã trường so_luong đã tồn tại trong mẫu đơn này')).toBeVisible();
  // Thay đổi còn lỗi thì không mất im lặng: thêm trường khác bị chặn, cột thuộc tính báo phải sửa hoặc bỏ thay đổi
  await page.getByRole('button', { name: 'Thêm trường Danh sách chọn' }).click();
  await expect(page.getByTestId('field-pending-invalid')).toBeVisible();
  await expect(page.getByLabel('Mã trường')).toHaveValue('so_luong');
  await page.getByRole('button', { name: 'Bỏ thay đổi' }).click();
  await expect(page.getByLabel('Mã trường')).not.toHaveValue('so_luong');

  await page.getByRole('button', { name: 'Thêm trường Danh sách chọn' }).click();
  await page.getByLabel('Lựa chọn thứ 1').fill('Một');
  await page.getByRole('button', { name: 'Xoá lựa chọn 2' }).click();
  await page.getByRole('button', { name: 'Áp dụng' }).click();
  await expect(page.getByText('Ô này bắt buộc.')).toBeVisible();
  await page.getByRole('button', { name: 'Bỏ thay đổi' }).click();

  await page.getByRole('button', { name: 'Thêm trường Hộp kiểm' }).click();
  await expect(page.getByTestId('field-try-it').getByRole('checkbox')).toHaveCount(1);
  await expect(page.getByText('Để trống = một ô có/không')).toBeVisible();
});

test('Trường đang bị điều kiện quy trình tham chiếu: khoá mã kèm tên bước; xoá thì hộp cảnh báo liệt kê điều kiện; vẫn xoá và lưu thì trang điều kiện đánh dấu dòng lỗi', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await openBuilder(page, 3);
  const leaveDays = fieldCards(page).filter({ hasText: 'Số ngày nghỉ' });
  await expect(leaveDays.getByTestId('field-references')).toHaveText('2 điều kiện quy trình tham chiếu');
  await leaveDays.click();
  await expect(page.getByLabel('Mã trường')).toBeDisabled();
  await expect(page.getByText('Không đổi được mã vì đang được điều kiện quy trình dùng: Bước 2 Ban Giám đốc duyệt (so_ngay > 3)')).toBeVisible();

  await page.getByRole('button', { name: 'Xoá trường Số ngày nghỉ' }).click();
  const dialog = page.getByRole('dialog', { name: 'Trường đang bị điều kiện quy trình tham chiếu' });
  await expect(dialog.locator('tbody tr')).toHaveCount(2);
  await dialog.getByRole('button', { name: 'Sửa điều kiện trước' }).click();
  await expect(page).toHaveURL(/\/workflows\/1\/steps\/\d+\/conditions$/);

  await openBuilder(page, 3);
  await page.getByRole('button', { name: 'Xoá trường Số ngày nghỉ' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Vẫn xoá' }).click();
  await expect(fieldCards(page)).toHaveCount(5);
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  const broken = page.getByRole('dialog').filter({ hasText: '2 điều kiện quy trình sẽ không giải được' });
  await expect(broken).toBeVisible();
  // Sửa mẫu đơn đang dùng → máy chủ tạo bản nháp v4 và trang chuyển sang bản đó
  await expect(page).toHaveURL(/\/forms\/10\/builder$/);
  await broken.getByRole('button', { name: /Bước 2 Ban Giám đốc duyệt/ }).click();
  await expect(page.getByText('Trường so_ngay không còn tồn tại trong mẫu đơn')).toBeVisible();
});

test('Xuất bản mẫu đơn chưa có trường, chưa gán quy trình: hộp liệt kê từng điều kiện thiếu kèm lối sửa; sửa đủ thì xuất bản được và nhật ký ghi lại', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/forms');
  await rowOf(page, 'Đăng ký làm thêm giờ').getByTestId('row-publish').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('publish-check-failed')).toHaveCount(2);
  await expect(dialog).toContainText('Mẫu đơn chưa có trường nào');
  await expect(dialog).toContainText('Chưa gán quy trình');
  await expect(dialog.getByRole('link', { name: 'Mở Bố cục trường' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Xuất bản' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Đã hiểu' }).click();

  await page.goto('/t/bcphong/forms/8');
  await pickInSelect(page, selectById(page, 'workflowId'), 'thiết bị', 'Cấp thiết bị (2 bước)');
  await expect(page.getByTestId('workflow-check-ok')).toBeVisible();
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();

  await openBuilder(page, 8);
  await page.getByRole('button', { name: 'Thêm trường Văn bản ngắn' }).click();
  await page.getByRole('button', { name: 'Xuất bản', exact: true }).click();
  const publish = page.getByRole('dialog');
  await expect(publish.getByTestId('publish-form-valid')).toContainText('1 trường · quy trình Cấp thiết bị · 2 bước');
  await publish.getByRole('button', { name: 'Xuất bản' }).click();
  await expect(publish).toBeHidden();
  await expect(page.getByText('Đang dùng', { exact: true })).toBeVisible();

  await page.goto('/t/bcphong/audit-logs');
  await expect(rowOf(page, 'Đăng ký làm thêm giờ').first()).toContainText('Xuất bản mẫu đơn');
});

test('Hạn mức: số mẫu đơn đang dùng chạm hạn mức gói thì có dải báo và nút Xuất bản trên dòng bản nháp bị khoá kèm câu hạn mức', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/forms');
  await expect(tableRows(page)).toHaveCount(6);
  await mutateMockDb(
    page,
    `const company = master.tenants.find((t) => t.code === 'bcphong');
     master.packages.find((p) => p.id === company.packageId).maxFormTemplates = 5;`,
  );
  await page.reload();
  await expect(page.getByTestId('form-quota')).toHaveText('5/5 mẫu đơn đang dùng');
  await expect(msg(page, 'MSG-43').first()).toContainText('cho phép 5 mẫu đơn đã xuất bản, hiện có 5');
  await expect(rowOf(page, 'Đăng ký làm thêm giờ').getByRole('button', { name: 'Xuất bản' })).toBeDisabled();
});

test('Sửa mẫu đơn đang dùng: có dải báo phiên bản mới; lưu thì chuyển sang bản nháp v2, danh sách ghi "Bản nháp v2"; xuất bản thì v1 thành lưu trữ', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/forms/7');
  await expect(page.getByTestId('published-banner')).toContainText('Lưu thay đổi sẽ tạo bản nháp v2');
  await page.getByLabel('Tên mẫu đơn').fill('Yêu cầu hỗ trợ CNTT');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(page).toHaveURL(/\/forms\/10$/);
  await expect(page.getByTestId('draft-banner')).toContainText('Đây là bản nháp v2. Nhân viên vẫn dùng v1');
  await expect(msg(page, 'MSG-01')).toContainText('Đã lưu thành bản nháp v2');

  await page.goto('/t/bcphong/forms');
  const row = rowOf(page, 'HOTROKT');
  await expect(row).toContainText('Bản nháp v2');
  await expect(row).toContainText('Đang dùng');
  await row.getByTestId('row-publish').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('publish-form-valid')).toContainText('Phiên bản v1 đang dùng sẽ chuyển sang lưu trữ');
  await dialog.getByRole('button', { name: 'Xuất bản' }).click();
  await expect(dialog).toBeHidden();
  await expect(row).not.toContainText('Bản nháp v2');
  await expect(row).toContainText('v2');

  await page.goto('/t/bcphong/forms/10/versions');
  await expect(tableRows(page)).toHaveCount(2);
  await expect(tableRows(page).last()).toContainText('Lưu trữ');
});

test('Lịch sử phiên bản nghỉ phép: ba phiên bản mới nhất trước; so sánh v2 → v3 ra đúng trường thêm và thuộc tính sửa; xem trước v1 đúng cấu trúc cũ; khôi phục v1 thành bản nháp mới', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/forms/3/versions');
  await expect(tableRows(page)).toHaveCount(3);
  await expect(tableRows(page).first()).toContainText('v3');
  const diff = page.getByTestId('version-diff');
  await expect(diff.getByTestId('diff-added')).toHaveText(['+ Thêm trường Tệp đính kèm (file_dinh_kem · Tệp đính kèm)']);
  await expect(diff).toContainText('Số ngày nghỉ: lớn nhất 30 → 60');
  await expect(diff).toContainText('Lý do: nhãn Ghi chú → Lý do');
  await expect(diff).toContainText('Không có trường nào bị xoá');

  await versionRow(page, 'v1').getByRole('button', { name: 'Xem trước' }).click();
  await expect(page.getByTestId('preview-frame')).toBeVisible();
  const labels = await page.getByTestId('preview-frame').locator('.ant-form-item-label label').allTextContents();
  expect(labels).toEqual(['Loại nghỉ phép', 'Số ngày nghỉ', 'Nghỉ từ ngày', 'Ghi chú']);

  await page.goto('/t/bcphong/forms/3/versions');
  await versionRow(page, 'v1').getByRole('button', { name: 'Khôi phục' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Khôi phục' }).click();
  await expect(page).toHaveURL(/\/forms\/10\/builder$/);
  await expect(page.getByText('v4 · NGHIPHEP')).toBeVisible();
  await expect(fieldCards(page)).toHaveCount(4);
});

test('Thu hồi có lý do thì mẫu đơn rời danh sách mặc định; nhân bản ra bản nháp đủ trường và mở trình dựng; xoá được bản nháp chưa có đơn', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/forms');
  await rowAction(page, 'Yêu cầu cấp thiết bị', 'Thu hồi');
  const archive = page.getByRole('dialog');
  await expect(archive).toContainText('đơn đang chạy vẫn tiếp tục chạy bình thường');
  await archive.getByLabel('Lý do (tuỳ chọn)').fill('Thay bằng mẫu đơn mới');
  await archive.getByRole('button', { name: 'Thu hồi' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(rowOf(page, 'CAPTHIETBI')).toHaveCount(0);
  await expect(page.getByTestId('form-quota')).toHaveText('4/10 mẫu đơn đang dùng');

  await rowAction(page, 'Đề nghị tạm ứng', 'Nhân bản');
  const duplicate = page.getByRole('dialog');
  await expect(duplicate.getByLabel('Mã mẫu đơn mới')).toHaveValue('TAMUNG_COPY');
  await expect(duplicate.getByLabel('Tên mẫu đơn mới')).toHaveValue('Đề nghị tạm ứng (bản sao)');
  await duplicate.getByRole('button', { name: 'Nhân bản' }).click();
  await expect(page).toHaveURL(/\/forms\/\d+\/builder$/);
  await expect(fieldCards(page)).toHaveCount(3);

  await page.goto('/t/bcphong/forms');
  await rowAction(page, 'Đề nghị tạm ứng (bản sao)', 'Xoá');
  await page.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click();
  await expect(msg(page, 'MSG-03')).toBeVisible();
  await expect(rowOf(page, 'TAMUNG_COPY')).toHaveCount(0);
});

test('Xem trước: nhập sai hiện đúng câu lỗi tuỳ biến; nút Gửi đơn luôn khoá kèm chú giải; chuyển khung điện thoại thu về 360 px', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/forms/3/preview');
  const frame = page.getByTestId('preview-frame');
  await frame.getByLabel('Số ngày nghỉ').fill('100');
  await frame.getByRole('button', { name: 'Kiểm tra' }).click();
  await expect(frame.getByText('Số ngày nghỉ phải từ 1 đến 60 ngày.')).toBeVisible();

  await expect(frame.getByRole('button', { name: 'Gửi đơn' })).toBeDisabled();
  await expect(async () => {
    await page.mouse.move(0, 0);
    await wrapperOf(page, 'Gửi đơn').hover();
    await expect(page.getByRole('tooltip')).toContainText('Đây là chế độ xem trước', { timeout: 1_500 });
  }).toPass();

  await page.getByText('Điện thoại', { exact: true }).click();
  await expect(frame).toHaveAttribute('data-viewport', 'phone');
  const box = await frame.boundingBox();
  expect(Math.round(box?.width ?? 0)).toBe(360);
});

test('Nhân viên chỉ xem mẫu đơn: danh sách không có nút tạo, sửa; trình dựng chỉ đọc; mở thẳng trang lĩnh vực thì bị báo không có quyền', async ({ page }) => {
  await login(page, tenantLogin('bcphong'), USERS.staff);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await page.goto('/t/bcphong/forms');
  await expect(tableRows(page)).toHaveCount(6);
  await expect(page.getByRole('button', { name: 'Tạo mẫu đơn' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Sửa thông tin mẫu đơn/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Thao tác khác với Đơn xin nghỉ phép' }).click();
  await expect(page.locator('.ant-dropdown-menu').getByRole('menuitem')).toHaveText(['Lịch sử phiên bản']);
  await page.keyboard.press('Escape');

  await page.goto('/t/bcphong/forms/3/builder');
  await expect(fieldCards(page)).toHaveCount(6);
  await expect(page.getByText('Kiểu trường', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Lưu', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Xoá trường Số ngày nghỉ' })).toHaveCount(0);

  await page.goto('/t/bcphong/form-categories');
  await expect(page.getByText('Bạn không có quyền truy cập chức năng này').first()).toBeVisible();
});

test('Doanh nghiệp chưa có mẫu đơn: dùng 3 mẫu đơn gợi ý thì hộp báo số mẫu đơn nháp đã tạo hiện ra (kể cả khi danh sách nạp lại xong trước), danh sách có đủ 3 bản nháp', async ({ page }) => {
  await loginTenantAdmin(page, 'congphong');
  await page.goto('/t/congphong/forms');
  await expect(page.getByText('Chưa có mẫu đơn nào.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Dùng 3 mẫu đơn gợi ý' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Đã tạo 3 mẫu đơn nháp');
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(dialog).toBeHidden();
  await expect(tableRows(page)).toHaveCount(3);
});
