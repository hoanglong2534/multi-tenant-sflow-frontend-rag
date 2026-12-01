/**
 * Kiểm thử các trang quy trình: danh sách, cấu hình bước, chi tiết bước, điều kiện áp dụng, hộp kiểm trước khi xuất bản và
 * sơ đồ. Chạy trên dữ liệu mock. Dữ liệu mẫu BC Phong (testing/mocks/seed/workflows.ts): bốn quy trình đang dùng — Duyệt nghỉ
 * phép 3 cấp (hai mẫu đơn nghỉ phép, bước 2 khi số ngày > 3, bước 3 khi > 30), Cấp thiết bị, Đề nghị tạm ứng (4 bước), Yêu cầu
 * hỗ trợ kỹ thuật (bước 1 hàng đợi chung, bước 2 khi mức độ Nghiêm trọng) · Đề xuất mua sắm là bản nháp chưa mẫu đơn nào gán,
 * bước 2 chưa chọn luật chọn · Duyệt công tác (bản cũ) đã lưu trữ. Ban giám đốc: `giamdoc` bậc 1, `phogiamdoc` bậc 2.
 * Mỗi ca chạy trong ngữ cảnh trình duyệt mới nên dữ liệu luôn bắt đầu từ bản seed.
 */
import type { Page } from '@playwright/test';

import { USERS } from '../fixtures/accounts';
import { login, tenantLogin } from '../fixtures/session';
import { expect, test } from '../fixtures/test';
import { expectPicked } from '../fixtures/tickets';
import { loginTenantAdmin, logout, msg, rowOf, tableRows } from '../fixtures/ui';

/** Danh sách thả xuống đang mở — danh sách của ô chọn trước vẫn nằm ẩn trong trang nên phải chọn đúng cái đang hiện. */
const openDropdown = (page: Page) => page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)');

/** Ô chọn antd có nhãn đọc màn hình cho trước. */
const selectNamed = (page: Page, name: string) => page.locator('.ant-select').filter({ has: page.getByRole('combobox', { name, exact: true }) });

/** Nút bị khoá được bọc trong một thẻ đứng ra nhận chuột để vẫn hiện chú giải — trả thẻ bọc đó. */
const wrapperOf = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).locator('xpath=ancestor::span[@data-disabled-reason]');

/** Các thẻ bước trên trang các bước, theo thứ tự đang hiện. */
const stepCards = (page: Page) => page.getByTestId('step-card');

/**
 * Sửa thẳng dữ liệu mock của trình duyệt (như một quản trị viên khác vừa thao tác ở nơi khác) rồi ghi xuống bộ nhớ trình
 * duyệt để lần tải lại trang vẫn còn. `script` nhận vùng dữ liệu của BC Phong.
 */
async function mutateMockDb(page: Page, script: string) {
  await page.evaluate((body) => {
    const probe = (window as unknown as { __sflowDebug: { db(): { tenantDbs: Record<string, unknown> } } }).__sflowDebug;
    const db = probe.db();
    new Function('tenant', body)(db.tenantDbs.bcphong);
    window.localStorage.setItem('sflow.mock.db', JSON.stringify(db));
  }, script);
}

/** Bấm một mục trong ô chọn đang mở. */
async function pickInOpenDropdown(page: Page, select: ReturnType<Page['locator']>, typed: string, optionText: string) {
  await expect(async () => {
    if ((await openDropdown(page).count()) === 0) {
      await select.click();
      if (typed) await page.keyboard.type(typed);
    }
    await openDropdown(page).locator('.ant-select-item-option').filter({ hasText: optionText }).first().click({ timeout: 2_000 });
    await expectPicked(select, optionText);
  }).toPass();
}

/** Mở menu "thao tác khác" của một dòng quy trình rồi bấm một mục. */
async function rowAction(page: Page, workflowName: string, item: string) {
  await expect(async () => {
    await page.getByRole('button', { name: `Thao tác khác với ${workflowName}` }).click();
    await page.getByRole('menuitem', { name: item }).click({ timeout: 2_000 });
  }).toPass();
}

/** Mở trang các bước của một quy trình từ danh sách. */
async function openWorkflow(page: Page, workflowName: string) {
  await page.goto('/t/bcphong/workflows');
  await page.getByRole('link', { name: workflowName, exact: true }).click();
  await expect(page.getByRole('heading', { name: workflowName, level: 4 })).toBeVisible();
}

test('Danh sách quy trình: mặc định ẩn bản lưu trữ và xếp quy trình đang dùng nhiều mẫu đơn lên trước; số mẫu đơn mở danh sách mẫu đơn đã lọc', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/workflows');
  await expect(tableRows(page)).toHaveCount(5);
  await expect(tableRows(page).first()).toContainText('QT_NGHIPHEP');
  await expect(tableRows(page).last()).toContainText('Nháp');
  await expect(rowOf(page, 'QT_CONGTAC_CU')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Xem 2 mẫu đơn dùng quy trình Duyệt nghỉ phép 3 cấp' })).toHaveAttribute('href', /\/t\/bcphong\/forms\?workflowId=1$/);

  await pickInOpenDropdown(page, selectNamed(page, 'Trạng thái'), '', 'Lưu trữ');
  await page.keyboard.press('Escape');
  await expect(tableRows(page)).toHaveCount(6);
  await expect(rowOf(page, 'QT_CONGTAC_CU')).toContainText('Lưu trữ');
});

test('Tạo quy trình: mã trùng bị báo dưới ô; tạo xong mở trang các bước trống có hướng dẫn; kiểm xuất bản khi chưa có bước chỉ báo thiếu bước, không liệt kê mục đã đạt, có lối thêm bước đầu tiên', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/workflows');
  await page.getByRole('button', { name: 'Tạo quy trình' }).click();
  await expect(page).toHaveURL(/\/workflows\/new$/);
  await page.getByLabel('Tên quy trình').fill('Duyệt công tác');
  await expect(page.getByLabel('Mã quy trình')).toHaveValue('DUYET_CONG_TAC');
  await page.getByLabel('Mã quy trình').fill('QT_NGHIPHEP');
  await page.getByRole('button', { name: 'Tạo quy trình' }).click();
  await expect(page.getByText('Giá trị QT_NGHIPHEP đã tồn tại')).toBeVisible();

  await page.getByLabel('Mã quy trình').fill('QT_CONGTAC');
  await page.getByRole('button', { name: 'Tạo quy trình' }).click();
  await expect(page).toHaveURL(/\/workflows\/\d+$/);
  await expect(page.getByText('Quy trình chưa có bước nào. Mỗi bước là một người')).toBeVisible();
  await expect(page.getByTestId('step-counter')).toHaveText('0/7 bước');
  await expect(page.getByRole('heading', { name: 'Duyệt công tác', level: 4 })).toBeVisible();

  await page.getByRole('button', { name: 'Xuất bản' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('publish-check-failed')).toHaveCount(1);
  await expect(dialog).toContainText('Quy trình chưa có bước nào');
  await expect(dialog.getByTestId('publish-check-no-steps')).toContainText('Các mục kiểm còn lại sẽ chạy khi quy trình đã có ít nhất một bước');
  await expect(dialog.getByText(/mục đã đạt/)).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Thêm bước đầu tiên' }).click();
  await expect(page).toHaveURL(/\/steps\/new$/);
  await expect(dialog).toBeHidden();
});

test('Thêm bước theo cấp bậc: xem trước ra nhiều người, lưu khi chưa chọn luật bị báo phải chọn; chọn Chia đều thì lưu được; theo người cụ thể mà chưa chọn người bị báo', async ({
  page,
}) => {
  await loginTenantAdmin(page, 'bcphong');
  await openWorkflow(page, 'Đề xuất mua sắm');
  await page.getByRole('button', { name: 'Thêm bước' }).click();
  await expect(page).toHaveURL(/\/steps\/new$/);
  await expect(page.getByTestId('step-order')).toHaveText('3');
  await page.getByLabel('Tên bước').fill('Ban Giám đốc duyệt');
  await expect(page.getByLabel('Mã bước')).toHaveValue('BAN_GIAM_DOC_DUYET');
  await page.getByLabel('Người có chức danh từ một bậc trở lên').check();
  await expect(page.getByTestId('candidate-list')).toContainText('Phạm Quốc Hùng');
  await expect(page.getByTestId('candidate-list')).toContainText('Lê Minh Châu');
  await expect(page.getByTestId('candidate-conclusion')).toContainText('NHIỀU hơn 1 người');
  await expect(page.getByTestId('rule-note')).toHaveText('Bắt buộc chọn — hệ thống không tự chọn cách nào thay bạn.');

  await page.getByRole('button', { name: 'Lưu bước' }).click();
  await expect(page.getByText('có thể giải ra nhiều người xử lý nhưng chưa chọn luật chọn')).toBeVisible();
  await page.getByText('Chia đều', { exact: true }).click();
  await expect(page.getByText('Lần lượt từng người trong nhóm nhận việc, xoay vòng.')).toBeVisible();
  await page.getByRole('button', { name: 'Lưu bước' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(page).toHaveURL(/\/workflows\/\d+$/);
  await expect(stepCards(page).nth(2)).toContainText('Chức danh bậc ≤ 2 · luật Chia đều');

  await page.getByRole('button', { name: 'Thêm bước' }).click();
  await page.getByLabel('Tên bước').fill('Thủ quỹ chi tiền');
  await page.getByLabel('Một người cụ thể').check();
  await expect(page.getByTestId('rule-note')).toContainText('Không cần chọn');
  await page.getByRole('button', { name: 'Lưu bước' }).click();
  await expect(page.getByText('nên phải chọn người')).toBeVisible();
});

test('Xem trước trưởng đơn vị: người gửi ở Phòng Kinh doanh ra đúng trưởng phòng; người gửi là trưởng đơn vị gốc thì không ra ai và báo chuyển người dự phòng', async ({
  page,
}) => {
  await loginTenantAdmin(page, 'bcphong');
  await openWorkflow(page, 'Đề xuất mua sắm');
  await page.getByRole('button', { name: 'Thêm bước' }).click();
  await expect(page.getByText('Luôn ra đúng một người: trưởng đơn vị của người gửi')).toBeVisible();
  await expect(page.getByTestId('rule-note')).toContainText('Không cần chọn');

  const sample = page.locator('.ant-select').filter({ has: page.locator('#sampleRequester') });
  await pickInOpenDropdown(page, sample, 'nhanvien', 'Nguyễn Văn An (nhanvien)');
  await expect(page.getByTestId('candidate-list')).toContainText('Trần Thị Bình');
  await expect(page.getByTestId('candidate-conclusion')).toContainText('Tìm được đúng 1 người: Trần Thị Bình');

  await pickInOpenDropdown(page, sample, 'admin', 'Nguyễn Thị Hương (admin)');
  await expect(page.getByTestId('candidate-empty')).toContainText('Đơn sẽ chuyển cho người dự phòng');
});

test('Quy trình đủ 7 bước thì nút "Thêm bước" bị khoá, rê chuột thấy câu giới hạn', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/workflows');
  await expect(tableRows(page)).toHaveCount(5);
  await mutateMockDb(
    page,
    `const wf = tenant.workflows.find((w) => w.workflowCode === 'QT_TAMUNG');
     const base = tenant.workflowSteps.find((s) => s.workflowId === wf.id);
     for (let order = 5; order <= 7; order += 1) {
       tenant.seq.workflowStep += 1;
       tenant.workflowSteps.push({ ...base, id: tenant.seq.workflowStep, stepOrder: order, stepCode: 'THEM_' + order, stepName: 'Bước thêm ' + order });
     }`,
  );
  await openWorkflow(page, 'Đề nghị tạm ứng');
  await expect(page.getByTestId('step-counter')).toHaveText('7/7 bước');
  await expect(page.getByRole('button', { name: 'Thêm bước', exact: true })).toBeDisabled();
  await expect(async () => {
    await page.mouse.move(0, 0);
    await wrapperOf(page, 'Thêm bước').hover();
    await expect(page.getByRole('tooltip')).toContainText('Đã đạt giới hạn 7 bước', { timeout: 1_500 });
  }).toPass();
});

test('Đổi thứ tự bước bằng nút lên và bằng bàn phím trên tay kéo: báo đã lưu, thứ tự mới giữ sau khi tải lại', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await openWorkflow(page, 'Duyệt nghỉ phép 3 cấp');
  await expect(stepCards(page).first()).toContainText('Trưởng đơn vị duyệt');

  await page.getByRole('button', { name: 'Đưa bước Nhân sự lưu hồ sơ lên' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(stepCards(page).nth(1)).toContainText('Nhân sự lưu hồ sơ');
  // Đang lưu thứ tự thì kéo thả bị khoá — chờ lưu xong (nút đưa lên của bước cuối bật lại)
  await expect(page.getByRole('button', { name: 'Đưa bước Ban Giám đốc duyệt lên' })).toBeEnabled();

  const handle = page.getByRole('button', { name: 'Kéo để đổi thứ tự bước Trưởng đơn vị duyệt' });
  await handle.focus();
  // Chờ thẻ được nhấc, rồi chờ thẻ bên dưới dịch lên nhường chỗ, mới thả — bấm dồn thì phím thả có lúc tới trước
  await page.keyboard.press('Space');
  await expect(handle).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowDown');
  // Thẻ thứ hai dịch lên (toạ độ y âm) — thẻ nào cũng có `translate3d(0px, 0px, 0)` trong lúc kéo nên phải đợi số khác 0
  await expect(stepCards(page).nth(1)).toHaveAttribute('style', /translate3d\(0px, -[1-9]/);
  await page.keyboard.press('Space');
  await expect(stepCards(page).first()).toContainText('Nhân sự lưu hồ sơ');
  // Thẻ hiện thứ tự tạm ngay khi thả; số thứ tự trên thẻ chỉ đổi khi máy chủ lưu xong — chờ rồi mới tải lại
  await expect(stepCards(page).first()).toHaveAttribute('data-step-order', '1');

  await page.reload();
  // Số thứ tự trên thẻ được đánh lại theo thứ tự mới
  for (const [index, name] of ['Nhân sự lưu hồ sơ', 'Trưởng đơn vị duyệt', 'Ban Giám đốc duyệt'].entries()) {
    await expect(stepCards(page).nth(index)).toContainText(name);
    await expect(stepCards(page).nth(index)).toHaveAttribute('data-step-order', String(index + 1));
  }
});

test('Xoá bước: bước luôn áp dụng duy nhất bị chặn kèm lời giải thích; bước có điều kiện xoá được và số bước giảm', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await openWorkflow(page, 'Yêu cầu hỗ trợ kỹ thuật');
  await page.getByRole('button', { name: 'Xoá bước Đội hỗ trợ tiếp nhận' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click();
  await expect(msg(page, 'MSG-91')).toContainText('bước luôn áp dụng duy nhất');
  await page.getByRole('button', { name: 'Đã hiểu' }).click();

  await page.getByRole('button', { name: 'Xoá bước Trưởng bộ phận nghiệm thu' }).click();
  await expect(page.getByRole('dialog')).toContainText('Bước này có 1 điều kiện áp dụng');
  await page.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click();
  await expect(msg(page, 'MSG-03')).toContainText('bước Trưởng bộ phận nghiệm thu');
  await expect(page.getByTestId('step-counter')).toHaveText('1/7 bước');
});

test('Điều kiện áp dụng: chỉ chọn được trường chung của hai mẫu nghỉ phép; giá trị ngoài khoảng bị báo đúng dòng; thử 10 ngày thì thoả, 2 ngày thì bỏ qua; lưu xong tóm tắt hiện ở trang các bước', async ({
  page,
}) => {
  await loginTenantAdmin(page, 'bcphong');
  await openWorkflow(page, 'Duyệt nghỉ phép 3 cấp');
  await page.getByRole('button', { name: 'Điều kiện áp dụng của bước Ban Giám đốc duyệt' }).click();
  await expect(page.getByText('chỉ được thực hiện khi:')).toBeVisible();
  await expect(page.getByTestId('condition-row')).toHaveCount(1);

  await selectNamed(page, 'Trường của điều kiện 1').click();
  await expect(openDropdown(page).locator('.ant-select-item-option')).toHaveText(['Số ngày nghỉ (so_ngay)', 'Lý do (ly_do)']);
  await page.keyboard.press('Escape');
  await selectNamed(page, 'Toán tử của điều kiện 1').click();
  await expect(openDropdown(page).locator('.ant-select-item-option')).not.toContainText(['có chứa']);
  await page.keyboard.press('Escape');

  await page.getByRole('spinbutton', { name: 'Giá trị của điều kiện 1' }).fill('100');
  await page.getByRole('button', { name: 'Lưu điều kiện' }).click();
  await expect(page.getByText('Giá trị không hợp ràng buộc của trường')).toBeVisible();
  await page.getByRole('spinbutton', { name: 'Giá trị của điều kiện 1' }).fill('3');

  await page.getByRole('spinbutton', { name: 'Giá trị thử của Số ngày nghỉ' }).fill('10');
  await page.getByRole('button', { name: 'Thử', exact: true }).click();
  await expect(page.getByTestId('condition-test-result')).toContainText('Điều kiện THOẢ · bước 2 SẼ được thực hiện');
  await page.getByRole('spinbutton', { name: 'Giá trị thử của Số ngày nghỉ' }).fill('2');
  await page.getByRole('button', { name: 'Thử', exact: true }).click();
  await expect(page.getByTestId('condition-test-result')).toContainText('Điều kiện KHÔNG THOẢ · bước 2 sẽ bị bỏ qua');

  await page.getByRole('button', { name: 'Thêm điều kiện' }).click();
  await page.getByText('HOẶC', { exact: true }).click();
  await pickInOpenDropdown(page, selectNamed(page, 'Trường của điều kiện 2'), 'ly_do', 'Lý do (ly_do)');
  await pickInOpenDropdown(page, selectNamed(page, 'Toán tử của điều kiện 2'), '', 'có chứa');
  await page.getByRole('textbox', { name: 'Giá trị của điều kiện 2' }).fill('gấp');
  await page.getByRole('button', { name: 'Lưu điều kiện' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(page).toHaveURL(/\/workflows\/\d+$/);
  await expect(stepCards(page).nth(1).getByTestId('step-condition')).toHaveText('Điều kiện: so_ngay > 3 HOẶC ly_do có chứa gấp');
});

test('Quy trình nháp chưa mẫu đơn nào dùng: trang điều kiện chặn, ô chọn trường bị khoá, hướng dẫn 4 bước chỉ việc phải làm trước là xuất bản quy trình', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await openWorkflow(page, 'Đề xuất mua sắm');
  await page.getByRole('button', { name: 'Điều kiện áp dụng của bước Kế toán kiểm tra báo giá' }).click();
  // Quy trình còn nháp: hướng dẫn 4 bước đang ở bước 1, chỉ đường sang trang các bước để xuất bản trước
  await expect(page.getByTestId('conditions-no-forms')).toContainText('cần làm theo thứ tự 4 bước');
  await expect(page.getByRole('link', { name: 'Mở trang các bước để xuất bản' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Tạo mẫu đơn dùng quy trình này' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Thêm điều kiện' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Lưu điều kiện' })).toBeDisabled();
});

test('Xuất bản: quy trình còn thiếu luật chọn thì hộp kiểm liệt kê mục chưa đạt kèm lối sửa đúng bước; sửa xong thì đạt, xuất bản được và nhật ký ghi lại', async ({
  page,
}) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/workflows');
  await rowAction(page, 'Đề xuất mua sắm', 'Xuất bản');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('publish-check-failed')).toHaveCount(1);
  await expect(dialog).toContainText('Bước 2 có thể giải ra nhiều người nhưng chưa chọn luật chọn');
  await expect(dialog.getByRole('button', { name: 'Xuất bản' })).toHaveCount(0);
  await dialog.getByRole('link', { name: 'Sửa bước 2' }).click();
  await expect(page).toHaveURL(/\/steps\/\d+$/);

  await page.getByText('Chia đều', { exact: true }).click();
  await page.getByRole('button', { name: 'Lưu bước' }).click();
  await expect(page).toHaveURL(/\/workflows\/\d+$/);
  await expect(page.getByTestId('validation-banner')).toHaveCount(0);
  await page.getByRole('button', { name: 'Xuất bản' }).click();
  await expect(dialog.getByTestId('publish-check-valid')).toContainText('2 bước · 0 bước có điều kiện · đơn sẽ sinh từ 2 tới 2 bước');
  await dialog.getByRole('button', { name: 'Xuất bản' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(page.getByText('Đang dùng', { exact: true })).toBeVisible();

  await page.goto('/t/bcphong/audit-logs');
  await expect(rowOf(page, 'Đề xuất mua sắm').first()).toContainText('Đổi quy trình');
});

test('Lưu trữ liệt kê mẫu đơn bị ảnh hưởng; xoá quy trình còn mẫu đơn dùng bị từ chối kèm tên mẫu đơn; nhân bản tạo bản nháp đủ bước', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/workflows');
  await rowAction(page, 'Cấp thiết bị', 'Lưu trữ');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('archive-forms')).toContainText('Yêu cầu cấp thiết bị (CAPTHIETBI)');
  await dialog.getByRole('button', { name: 'Lưu trữ' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(rowOf(page, 'QT_CAPTHIETBI')).toHaveCount(0);

  // Có người vừa gán quy trình mua sắm cho một mẫu đơn ở nơi khác trong lúc trang chưa làm mới
  await mutateMockDb(page, `tenant.formTemplates.find((f) => f.formCode === 'TAMUNG').workflowId = 5;`);
  await rowAction(page, 'Đề xuất mua sắm', 'Xoá');
  await page.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click();
  await expect(msg(page, 'MSG-89')).toContainText('Đề nghị tạm ứng');
  await page.getByRole('button', { name: 'Đã hiểu' }).click();

  await rowAction(page, 'Duyệt nghỉ phép 3 cấp', 'Nhân bản');
  await expect(page).toHaveURL(/\/workflows\/new\?copyFrom=1$/);
  await expect(page.getByLabel('Tên quy trình')).toHaveValue('Duyệt nghỉ phép 3 cấp (bản sao)');
  await page.getByRole('button', { name: 'Tạo bản sao' }).click();
  await expect(page).toHaveURL(/\/workflows\/\d+$/);
  await expect(page.getByTestId('step-counter')).toHaveText('3/7 bước');
  await expect(page.getByText('Nháp', { exact: true })).toBeVisible();
});

test('Sơ đồ: đúng số ô bước và hình thoi điều kiện; thu phóng; bấm một bước mở bảng chi tiết; xuất được PNG và PDF', async ({ page }) => {
  await loginTenantAdmin(page, 'bcphong');
  await page.goto('/t/bcphong/workflows');
  await rowOf(page, 'QT_NGHIPHEP').getByRole('button', { name: 'Sơ đồ' }).click();
  await expect(page).toHaveURL(/\/workflows\/1\/diagram$/);
  await expect(page.getByText('Chế độ chỉ xem — sơ đồ tự sinh')).toBeVisible();
  await expect(page.getByTestId('flow-step')).toHaveCount(3);
  await expect(page.getByTestId('flow-condition')).toHaveCount(2);
  await expect(page.getByTestId('flow-condition').first()).toHaveText('so_ngay > 3');

  const before = await page.getByTestId('zoom-percent').textContent();
  await page.getByRole('button', { name: 'Phóng to' }).click();
  await expect(page.getByTestId('zoom-percent')).not.toHaveText(before ?? '');

  await page.getByRole('button', { name: 'Bước 2: Ban Giám đốc duyệt — xem chi tiết' }).click();
  const drawer = page.locator('.ant-drawer-content');
  await expect(drawer).toContainText('Bước 2 — Ban Giám đốc duyệt');
  await expect(drawer).toContainText('Chia đều');
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();

  for (const [label, pattern] of [
    ['Tệp ảnh PNG', /^so-do-quy-trinh-qt_nghiphep-.+\.png$/],
    ['Tệp PDF khổ A4', /^so-do-quy-trinh-qt_nghiphep-.+\.pdf$/],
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

test('Doanh nghiệp chưa có quy trình: dùng quy trình gợi ý tạo 4 bản nháp và báo những bước bỏ qua vì chưa có bộ phận, vai trò', async ({ page }) => {
  await loginTenantAdmin(page, 'congphong');
  await page.goto('/t/congphong/workflows');
  await expect(page.getByText('Chưa có quy trình nào. Quy trình định nghĩa chuỗi người')).toBeVisible();
  await page.getByRole('button', { name: 'Dùng 4 quy trình gợi ý' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Đã tạo 4 quy trình nháp từ gợi ý');
  await expect(dialog.getByTestId('suggestion-skipped')).toContainText('chưa có vai trò Nhân sự');
  await expect(dialog.getByTestId('suggestion-skipped')).toContainText('chưa có bộ phận Kế toán');
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(tableRows(page)).toHaveCount(4);
  await expect(tableRows(page).first()).toContainText('Nháp');
});

test('Quản lý chỉ xem quy trình: thấy danh sách, trang các bước và sơ đồ nhưng không có nút sửa, không kéo thả; nhân viên mở thẳng trang quy trình bị chặn', async ({
  page,
}) => {
  await login(page, tenantLogin('bcphong'), USERS.staff);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await page.goto('/t/bcphong/workflows');
  await expect(msg(page, 'MSG-30')).toBeVisible();
  await logout(page);

  await login(page, tenantLogin('bcphong'), USERS.manager);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await page.goto('/t/bcphong/workflows');
  await expect(tableRows(page)).toHaveCount(5);
  await expect(page.getByRole('button', { name: 'Tạo quy trình' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Thao tác khác với/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Duyệt nghỉ phép 3 cấp', exact: true }).click();
  await expect(stepCards(page)).toHaveCount(3);
  await expect(page.getByRole('button', { name: /^Kéo để đổi thứ tự/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Thêm bước' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Xuất bản' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Sơ đồ' }).click();
  await expect(page.getByTestId('flow-step')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Sửa quy trình' })).toHaveCount(0);
});
