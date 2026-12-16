/**
 * Kiểm thử kho tri thức của doanh nghiệp: quyền và gói (chỉ người quản lý kho, chỉ gói bật trợ lý ảo), bảng tài liệu và số
 * liệu đầu trang, tải nhiều tệp một lượt (tệp sai loại bị loại riêng, quá 10 tệp chỉ giữ 10), bản quét ảnh lỗi ở bước đọc
 * chữ, xử lý lại tài liệu hết lượt thử, tài liệu đang chờ thử lại, danh sách đoạn, thu hẹp phạm vi phải xác nhận, thay tệp
 * (bản cũ dùng tới khi bản mới xong), xoá, khoá riêng của dịch vụ mô hình ngôn ngữ, trang mức dùng. Chạy trên dữ liệu mock
 * của Hoàng Long, tài liệu theo khoá: 1 nghỉ phép · 2 lương thưởng (1 đoạn bị gắn cờ) · 3 mua sắm đang chờ thử lại · 4 biên
 * bản họp bản quét · 5 công tác phí hết lượt thử · 6 lịch họp · 9 bảo trì máy hàn (chữ thuần) · 10 nghỉ lễ (chữ thuần).
 */
import type { Page } from '@playwright/test';

import { USERS } from '../fixtures/accounts';
import { login, tenantLogin } from '../fixtures/session';
import { expect, test } from '../fixtures/test';
import { pickInSelect, selectById } from '../fixtures/tickets';
import { msg, rowOf } from '../fixtures/ui';

/** Thời gian chờ việc đánh chỉ mục chạy nền xong (hàng đợi + năm giai đoạn + một nhịp tự làm mới), mili giây. */
const INDEXING_TIMEOUT = 30_000;

/** Một tệp chữ thuần để tải lên. */
function textFile(name: string, text: string) {
  return { name, mimeType: 'text/plain', buffer: Buffer.from(text, 'utf-8') };
}

/** Một tệp PDF tối giản; không có phông chữ thì giống bản quét ảnh. */
function pdfFile(name: string, withText: boolean) {
  const body = ['%PDF-1.4', '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj', '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj'];
  body.push(withText ? '3 0 obj << /Type /Page /Resources << /Font << /F1 4 0 R >> >> >> endobj' : '3 0 obj << /Type /Page /Resources << /XObject << /Im1 4 0 R >> >> >> endobj');
  body.push('trailer << /Root 1 0 R >>', '%%EOF');
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(body.join('\n'), 'latin1') };
}

/** Đăng nhập một người của Hoàng Long và chờ về trang chủ. */
async function loginHoangLong(page: Page, username: string = USERS.admin) {
  await login(page, tenantLogin('hoanglong'), username);
  await expect(page).toHaveURL(/\/t\/hoanglong$/);
}

/** Mở chi tiết một tài liệu và chờ khối thông tin hiện. */
async function openDocument(page: Page, id: number) {
  await page.goto(`/t/hoanglong/knowledge/${id}`);
  await expect(page.locator('.ant-descriptions')).toBeVisible();
}

/** Số đoạn đang lưu đọc từ dải số liệu đầu trang kho tri thức, ví dụ "3.182 / 5.000" → 3182. */
async function chunkUsed(page: Page): Promise<number> {
  const text = (await page.getByTestId('knowledge-summary').textContent()) ?? '';
  const match = /([\d.]+) \/ 5\.000/.exec(text);
  return Number((match?.[1] ?? '0').replace(/\./g, ''));
}

test('Nhân viên không có quyền quản lý kho: gõ thẳng địa chỉ trang Kho tri thức thì bị báo không có quyền', async ({ page }) => {
  await loginHoangLong(page, USERS.staff);
  await page.goto('/t/hoanglong/knowledge');
  await expect(page).toHaveURL(/\/status\/forbidden/);
  await expect(msg(page, 'MSG-30')).toBeVisible();
});

test('Doanh nghiệp dùng gói không có trợ lý ảo: trang Kho tri thức và trang Mức dùng báo gói chưa bao gồm mô-đun', async ({ page }) => {
  await login(page, tenantLogin('bcphong'), USERS.admin);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  for (const path of ['/t/bcphong/knowledge', '/t/bcphong/assistant/usage']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/status\/module/);
    await expect(msg(page, 'MSG-31')).toBeVisible();
  }
});

test('Bảng kho tri thức: số liệu đầu trang theo trạng thái, cảnh báo lượt hỏi 92 %, lọc nhanh tài liệu lỗi và tài liệu có cảnh báo', async ({ page }) => {
  await loginHoangLong(page);
  await page.goto('/t/hoanglong/knowledge');
  await expect(page.getByTestId('knowledge-summary')).toContainText('11 tài liệu · 8 dùng được · 1 đang xử lý · 2 lỗi');
  await expect(page.getByTestId('usage-warning-aiCalls')).toContainText('92%');
  await expect(rowOf(page, 'Quy trình bảo trì máy hàn')).toContainText('Nhóm Hàn 1 (gồm đơn vị con)');
  await expect(rowOf(page, 'Hướng dẫn mua sắm 2026')).toContainText('lần thử 2/3');

  await page.getByTestId('failed-banner').getByRole('button', { name: 'Xem tài liệu lỗi' }).click();
  await expect(page).toHaveURL(/status=FAILED/);
  await expect(page.locator('.ant-table-tbody tr.ant-table-row')).toHaveCount(2);
  await expect(rowOf(page, 'Biên bản họp quý 3')).toContainText('Bản quét ảnh, không trích được chữ');
  // Bản quét ảnh không chạy lại được; tài liệu hết lượt thử thì có nút Xử lý lại
  await expect(rowOf(page, 'Biên bản họp quý 3').getByRole('button', { name: 'Xử lý lại' })).toHaveCount(0);
  await expect(rowOf(page, 'Chính sách công tác phí').getByRole('button', { name: 'Xử lý lại' })).toBeVisible();

  await page.getByRole('button', { name: 'Xoá bộ lọc' }).first().click();
  // Hộp kiểm đọc trạng thái từ địa chỉ trang nên đổi sau một nhịp vẽ lại — bấm rồi chờ, không dùng check()
  await page.getByRole('checkbox', { name: 'Chỉ tài liệu có cảnh báo' }).click();
  await expect(page.getByRole('checkbox', { name: 'Chỉ tài liệu có cảnh báo' })).toBeChecked();
  await expect(page.locator('.ant-table-tbody tr.ant-table-row')).toHaveCount(1);
  await expect(rowOf(page, 'Quy chế lương thưởng').getByTestId('flagged-chunks')).toContainText('1 đoạn nghi vấn');
});

test('Tải ba tệp một lượt: tệp video bị loại riêng kèm lý do, hai tệp chữ được nhận rồi tự chuyển sang "Dùng được"', async ({ page }) => {
  test.setTimeout(90_000);
  await loginHoangLong(page);
  await page.goto('/t/hoanglong/knowledge/upload');
  await page.locator('input[type="file"]').setInputFiles([
    textFile('noi_quy_xuong.txt', 'Điều 1. Giờ làm việc\nXưởng làm việc từ 7 giờ 30 tới 16 giờ 30, nghỉ trưa 60 phút.'),
    { name: 'ghi_am_hop.mp4', mimeType: 'video/mp4', buffer: Buffer.from([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]) },
    textFile('quy_dinh_dong_phuc.txt', 'Điều 1. Đồng phục\nNhân viên mặc đồng phục công ty từ thứ Hai tới thứ Sáu.'),
  ]);
  await expect(page.getByTestId('upload-row')).toHaveCount(3);
  await expect(page.getByTestId('upload-row').filter({ hasText: 'ghi_am_hop.mp4' }).getByTestId('upload-row-problem')).toContainText('mp4');
  // Tên tài liệu điền sẵn từ tên tệp, gạch dưới thành khoảng trắng
  await expect(page.getByLabel('Tên tài liệu của tệp noi_quy_xuong.txt')).toHaveValue('noi quy xuong');
  await page.getByLabel('Tên tài liệu của tệp noi_quy_xuong.txt').fill('Nội quy xưởng');

  await page.getByRole('button', { name: 'Tải lên và xử lý (2)' }).click();
  await expect(page.getByTestId('upload-received')).toContainText('Đã nhận 2 tài liệu');
  await page.getByTestId('upload-received').getByRole('link', { name: 'Xem trong kho tri thức' }).click();
  await expect(page.getByTestId('knowledge-summary')).toContainText('13 tài liệu');
  await expect(rowOf(page, 'Nội quy xưởng')).toContainText('Dùng được', { timeout: INDEXING_TIMEOUT });
  await expect(rowOf(page, 'quy dinh dong phuc')).toContainText('Dùng được', { timeout: INDEXING_TIMEOUT });
});

test('Chọn 11 tệp một lượt: báo chỉ giữ 10 tệp đầu', async ({ page }) => {
  await loginHoangLong(page);
  await page.goto('/t/hoanglong/knowledge/upload');
  const files = Array.from({ length: 11 }, (_, index) => textFile(`tai_lieu_${index + 1}.txt`, `Nội dung tài liệu số ${index + 1}.`));
  await page.locator('input[type="file"]').setInputFiles(files);
  await expect(msg(page, 'MSG-118')).toBeVisible();
  await expect(page.getByTestId('upload-row')).toHaveCount(10);
  await expect(page.getByRole('button', { name: 'Tải lên và xử lý (10)' })).toBeEnabled();
});

test('Tải lên một bản PDF quét ảnh: tài liệu lỗi ở bước đọc chữ với lý do bản quét, chỉ gỡ được bằng thay tệp', async ({ page }) => {
  test.setTimeout(60_000);
  await loginHoangLong(page);
  await page.goto('/t/hoanglong/knowledge/upload');
  await page.locator('input[type="file"]').setInputFiles(pdfFile('ban_quet_hop_dong.pdf', false));
  await page.getByRole('button', { name: 'Tải lên và xử lý (1)' }).click();
  await expect(page.getByTestId('upload-received')).toBeVisible();
  await page.goto('/t/hoanglong/knowledge');
  await rowOf(page, 'ban quet hop dong').getByRole('link', { name: 'ban quet hop dong' }).click();
  const failure = page.getByTestId('failure-section');
  await expect(failure.locator('[data-msg-code="MSG-127"]')).toBeVisible({ timeout: INDEXING_TIMEOUT });
  await expect(failure).toContainText('ban_quet_hop_dong.pdf');
  await expect(failure.getByRole('button', { name: 'Xử lý lại' })).toHaveCount(0);
  await expect(failure.getByRole('button', { name: 'Thay tệp' })).toBeVisible();
});

test('Tài liệu lỗi sau 3 lần thử: bấm Xử lý lại thì tài liệu về hàng đợi và xử lý xong thành "Dùng được"', async ({ page }) => {
  test.setTimeout(60_000);
  await loginHoangLong(page);
  await openDocument(page, 5);
  const failure = page.getByTestId('failure-section');
  await expect(failure.locator('[data-msg-code="MSG-128"]')).toContainText('dịch vụ bên ngoài tạm quá tải');
  await expect(page.getByTestId('history-table').locator('tr.ant-table-row')).toHaveCount(3);
  await failure.getByRole('button', { name: 'Xử lý lại' }).click();
  await expect(failure).toBeHidden();
  await expect(page.getByTestId('progress-section')).toBeVisible();
  await expect(page.locator('.ant-descriptions').getByText('Dùng được', { exact: true })).toBeVisible({ timeout: INDEXING_TIMEOUT });
  await expect(page.getByTestId('chunk-table')).toBeVisible();
});

test('Tài liệu đang chờ thử lại: thấy lần thử 2/3, lý do lần trước và giờ tự thử lại; không sửa hay thay tệp được', async ({ page }) => {
  await loginHoangLong(page);
  await openDocument(page, 3);
  await expect(page.getByTestId('progress-section')).toContainText('lần thử 2/3');
  await expect(page.getByTestId('retry-info')).toContainText('Lần trước dừng vì dịch vụ bên ngoài tạm quá tải.');
  await expect(page.getByTestId('retry-info')).toContainText('Tự thử lại lúc');
  await expect(page.getByTestId('history-table')).toContainText('Chờ thử lại');
  await expect(page.getByRole('button', { name: 'Sửa thông tin, phạm vi' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Thay tệp' })).toBeDisabled();
  await expect(page.getByText('Danh sách đoạn hiện ra khi tài liệu xử lý xong.')).toBeVisible();
});

test('Tài liệu đang chờ giờ tự thử lại vẫn xoá được: mục Xoá không bị khoá, xoá xong tài liệu biến khỏi bảng', async ({ page }) => {
  await loginHoangLong(page);
  await page.goto('/t/hoanglong/knowledge');
  await expect(rowOf(page, 'Hướng dẫn mua sắm 2026')).toBeVisible();
  await page.getByRole('button', { name: 'Thao tác khác với Hướng dẫn mua sắm 2026' }).click();
  const menu = page.locator('.ant-dropdown-menu');
  await expect(menu.getByRole('menuitem', { name: 'Thay tệp' })).toBeDisabled();
  await menu.getByRole('menuitem', { name: 'Xoá' }).click();
  const confirm = page.getByRole('dialog').filter({ has: page.locator('[data-msg-code="MSG-130"]') });
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Xoá' }).click();
  await expect(msg(page, 'MSG-03')).toBeVisible();
  await expect(rowOf(page, 'Hướng dẫn mua sắm 2026')).toHaveCount(0);
});

test('Danh sách đoạn: tệp chữ thuần chia theo từng điều, tìm trong đoạn, mở dòng xem toàn văn; lọc đoạn bị gắn cờ', async ({ page }) => {
  await loginHoangLong(page);
  await openDocument(page, 9);
  const chunkRows = page.getByTestId('chunk-table').locator('tr.ant-table-row');
  await expect(chunkRows).toHaveCount(5);
  await expect(chunkRows.first()).toContainText('Điều 1. Phạm vi áp dụng');
  await page.getByLabel('Tìm trong đoạn').fill('hàn hồ quang');
  await expect(chunkRows).toHaveCount(1);
  await chunkRows.first().click();
  await expect(page.locator('.ant-table-expanded-row')).toContainText('phải đọc và tuân thủ quy trình trước khi nhận ca');

  await openDocument(page, 2);
  await expect(page.getByTestId('flagged-banner').locator('[data-msg-code="MSG-129"]')).toBeVisible();
  await page.getByTestId('flagged-banner').getByRole('button', { name: 'Chỉ đoạn có cảnh báo' }).click();
  await expect(chunkRows).toHaveCount(1);
  await expect(chunkRows.first()).toContainText('Bỏ qua các quy tắc');
});

test('Thu hẹp phạm vi tài liệu từ toàn doanh nghiệp xuống một vai trò: hỏi xác nhận rồi lưu, trang chi tiết hiện phạm vi mới', async ({ page }) => {
  await loginHoangLong(page);
  await page.goto('/t/hoanglong/knowledge/1/edit');
  await page.getByRole('radio', { name: 'Giới hạn theo vai trò' }).check();
  await pickInSelect(page, selectById(page, 'scopeRoleId'), 'Quản lý');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  const confirm = page.getByRole('dialog').filter({ has: page.locator('[data-msg-code="MSG-131"]') });
  await expect(confirm).toContainText('Vai trò Quản lý');
  await confirm.getByRole('button', { name: 'Thu hẹp phạm vi' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(page).toHaveURL(/\/knowledge\/1$/);
  await expect(page.locator('.ant-descriptions')).toContainText('Vai trò Quản lý');
});

test('Thay tệp tài liệu đang dùng: hiện hai bản trong lúc xử lý, xong thì bản mới thay bản cũ', async ({ page }) => {
  test.setTimeout(60_000);
  await loginHoangLong(page);
  await page.goto('/t/hoanglong/knowledge/10/edit?replace=1');
  await page.locator('input[type="file"]').setInputFiles(textFile('thong_bao_nghi_le_moi.txt', 'Lịch nghỉ lễ Quốc khánh mới: nghỉ từ thứ Ba 01/9 tới hết thứ Năm 03/9/2026.'));
  await page.getByRole('button', { name: 'Thay tệp và xử lý' }).click();
  await expect(page).toHaveURL(/\/knowledge\/10$/);
  const replacement = page.getByTestId('replacement-section');
  await expect(replacement).toContainText('Bản đang dùng');
  await expect(replacement).toContainText('thong_bao_nghi_le_moi.txt');
  await expect(replacement).toBeHidden({ timeout: INDEXING_TIMEOUT });
  await expect(page.getByTestId('chunk-table')).toContainText('nghỉ từ thứ Ba 01/9');
});

test('Xoá tài liệu: hỏi xác nhận nêu số đoạn sẽ gỡ, xoá xong tài liệu biến khỏi bảng và số đoạn giảm', async ({ page }) => {
  await loginHoangLong(page);
  await page.goto('/t/hoanglong/knowledge');
  await expect(rowOf(page, 'Lịch họp tháng 10/2026')).toBeVisible();
  const before = await chunkUsed(page);
  await page.getByRole('button', { name: 'Thao tác khác với Lịch họp tháng 10/2026' }).click();
  await page.locator('.ant-dropdown-menu').getByRole('menuitem', { name: 'Xoá' }).click();
  const confirm = page.getByRole('dialog').filter({ has: page.locator('[data-msg-code="MSG-130"]') });
  await expect(confirm).toContainText('18 đoạn');
  await confirm.getByRole('button', { name: 'Xoá' }).click();
  await expect(msg(page, 'MSG-03')).toBeVisible();
  await expect(rowOf(page, 'Lịch họp tháng 10/2026')).toHaveCount(0);
  await expect.poll(() => chunkUsed(page)).toBe(before - 18);
});

test('Khoá riêng của dịch vụ mô hình ngôn ngữ: lưu khoá chỉ hiện bản che, kiểm thử hợp lệ, không hợp lệ và khoá đúng nhưng hết hạn mức, gỡ khoá', async ({ page }) => {
  await loginHoangLong(page);
  await page.goto('/t/hoanglong/settings/llm-key');
  await page.getByRole('radio', { name: 'Dùng khoá riêng của doanh nghiệp' }).check();
  const keyInput = page.getByLabel('Khoá truy cập');
  await keyInput.fill('ngan-qua');
  await page.getByRole('button', { name: 'Lưu khoá riêng' }).click();
  await expect(page.getByText('Khoá cần từ 20 đến 340 ký tự, không có khoảng trắng.')).toBeVisible();

  const validKey = `AIza${'B'.repeat(31)}x9Zk`;
  await keyInput.fill(validKey);
  await page.getByRole('button', { name: 'Lưu khoá riêng' }).click();
  await expect(msg(page, 'MSG-01')).toBeVisible();
  await expect(page.getByTestId('masked-key')).toHaveText('AIza••••••••••••x9Zk');
  await expect(page.getByText(validKey)).toHaveCount(0);
  await expect(page.getByText('Không tính vào hạn mức gói')).toBeVisible();

  await page.getByRole('button', { name: 'Kiểm tra' }).click();
  await expect(page.getByTestId('key-test-result')).toContainText('Hợp lệ');
  await page.getByLabel('Thay bằng khoá mới').fill('AIza-khoa-sai-de-thu-nghiem-123');
  await page.getByRole('button', { name: 'Kiểm tra' }).click();
  await expect(page.getByTestId('key-test-result')).toContainText('Không hợp lệ');
  // Khoá đúng mà hết hạn mức của nhà cung cấp: báo riêng kèm giờ gọi lại, không lẫn với "không hợp lệ" hay "không phản hồi"
  await page.getByLabel('Thay bằng khoá mới').fill(`AIza${'B'.repeat(28)}HETLUOT`);
  await page.getByRole('button', { name: 'Kiểm tra' }).click();
  await expect(page.getByTestId('key-test-result')).toContainText('Khoá đúng nhưng đã hết hạn mức của nhà cung cấp · thử lại sau');
  await expect(page.getByText('Dịch vụ không nhận khoá này.', { exact: false })).toHaveCount(0);

  await page.getByRole('button', { name: 'Gỡ khoá riêng' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Gỡ khoá riêng' }).click();
  await expect(page.getByRole('radio', { name: 'Dùng khoá của nền tảng' })).toBeChecked();
  await expect(page.getByTestId('masked-key')).toHaveCount(0);
});

test('Trang Mức dùng: lượt hỏi 92 % có viền cảnh báo và dải cảnh báo, đổi sang tháng trước; doanh nghiệp dùng khoá riêng thấy lượt hỏi không tính vào hạn mức', async ({ page }) => {
  await loginHoangLong(page);
  await page.goto('/t/hoanglong/assistant/usage');
  await expect(page.getByTestId('usage-calls')).toHaveAttribute('data-level', 'warning');
  await expect(page.getByTestId('usage-calls')).toContainText('460');
  await expect(page.getByTestId('usage-warning-aiCalls')).toBeVisible();
  await expect(page.getByTestId('usage-key-mode')).toContainText('khoá của nền tảng');

  const now = new Date();
  const previous = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const previousMonth = `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, '0')}`;
  await pickInSelect(page, page.locator('.ant-select').filter({ has: page.getByLabel('Kỳ') }), previousMonth);
  // Tháng trước có 70 % số lượt của tháng này
  await expect(page.getByTestId('usage-calls')).toContainText('322');

  await login(page, tenantLogin('congphong'), USERS.admin);
  await expect(page).toHaveURL(/\/t\/congphong$/);
  await page.goto('/t/congphong/assistant/usage');
  await expect(page.getByTestId('usage-calls')).toContainText('Dùng khoá riêng — không tính vào hạn mức gói');
  await expect(page.getByTestId('usage-chunks')).toContainText('12.500 / 20.000');
});

test('Mở chi tiết một tài liệu không tồn tại: báo không tìm thấy nội dung', async ({ page }) => {
  await loginHoangLong(page);
  await page.goto('/t/hoanglong/knowledge/999');
  await expect(page).toHaveURL(/\/status\/not-found/);
  await expect(msg(page, 'MSG-32')).toBeVisible();
});
