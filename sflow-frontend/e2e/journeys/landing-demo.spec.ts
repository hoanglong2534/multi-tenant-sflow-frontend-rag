/**
 * Kiểm thử phần demo sản phẩm và các phần mới của trang giới thiệu, trên máy tính: đủ sáu cảnh, chuyển cảnh bằng bàn phím,
 * duyệt / từ chối đơn mẫu, hỏi trợ lý mẫu, liên kết "Xem demo" mở đúng cảnh, chạy lại demo, tự sang cảnh kế và tắt tự chạy
 * khi giảm chuyển động, hộp đăng nhập dẫn sang đăng nhập quản trị nền tảng, hộp chính sách bảo mật.
 * Demo dùng dữ liệu giả trong trang, không gọi máy chủ.
 */
import type { Page } from '@playwright/test';

import { expect, test } from '../fixtures/test';

/** Sáu cảnh của demo, theo thứ tự: mã và tên trên thanh tab. */
const SCENES = [
  { key: 'form', name: 'Tạo mẫu đơn' },
  { key: 'workflow', name: 'Thiết lập quy trình' },
  { key: 'approval', name: 'Gửi và duyệt đơn' },
  { key: 'assign', name: 'Phân công tự động' },
  { key: 'assistant', name: 'Trợ lý ảo' },
  { key: 'report', name: 'Báo cáo' },
] as const;

/** Thời gian chờ cảnh đầu chạy xong kịch bản rồi tự sang cảnh kế, mili giây. */
const AUTO_ADVANCE_TIMEOUT = 20_000;

const demo = (page: Page) => page.getByTestId('landing-demo');
const tab = (page: Page, name: string) => demo(page).getByRole('tab', { name });

/** Mở trang giới thiệu và cuộn tới phần demo (demo chỉ tự chạy khi đang trên màn). */
async function openDemo(page: Page) {
  await page.goto('/');
  await demo(page).scrollIntoViewIfNeeded();
}

test('Phần demo có đủ sáu cảnh; chọn cảnh bằng chuột hay bằng phím mũi tên đều mở đúng cảnh trong khung cửa sổ giả có nhãn "Bản mô phỏng"', async ({
  page,
}) => {
  await openDemo(page);
  for (const scene of SCENES) {
    await expect(tab(page, scene.name)).toBeVisible();
  }
  await expect(demo(page).getByText('Bản mô phỏng — dữ liệu minh hoạ')).toBeVisible();

  await tab(page, 'Báo cáo').click();
  await expect(page.getByTestId('demo-scene-report')).toBeVisible();
  await expect(page.getByTestId('demo-scene-report')).toContainText('Số liệu minh hoạ');

  await tab(page, 'Tạo mẫu đơn').click();
  await tab(page, 'Tạo mẫu đơn').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(tab(page, 'Thiết lập quy trình')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('demo-scene-workflow')).toBeVisible();
});

test('Cảnh tạo mẫu đơn: bấm một kiểu trường thì trường đó thêm vào mẫu "Đơn xin nghỉ phép" và tự chạy dừng lại', async ({ page }) => {
  await openDemo(page);
  const scene = page.getByTestId('demo-scene-form');
  await scene.getByRole('button', { name: 'Thêm trường Số' }).click();
  await expect(scene.locator('.sl-form-field').filter({ hasText: 'Số' }).last()).toBeVisible();
  // Giảm chuyển động thì demo vốn không tự chạy — câu trạng thái nói lý do đó thay cho "Đã dừng tự chạy"
  await expect(demo(page).getByText(/Đã dừng tự chạy|Không tự chạy vì thiết bị bật giảm chuyển động/)).toBeVisible();
});

test('Cảnh duyệt đơn: bấm "Từ chối" thì đơn chuyển "Từ chối" và lịch sử ghi người từ chối; gửi lại đơn mới rồi duyệt đủ ba bước (nghỉ 5 ngày có bước Giám đốc) thì đơn "Đã duyệt"', async ({
  page,
}) => {
  await openDemo(page);
  await tab(page, 'Gửi và duyệt đơn').click();
  const scene = page.getByTestId('demo-scene-approval');
  const status = scene.getByTestId('demo-ticket-status');

  await scene.getByRole('button', { name: 'Từ chối' }).click();
  await expect(status).toHaveText('Từ chối');
  await expect(scene).toContainText('đã từ chối');

  await scene.getByRole('button', { name: 'Gửi lại một đơn mới' }).click();
  await expect(status).toHaveText('Chờ duyệt');
  for (let step = 0; step < 3; step += 1) {
    await scene.getByRole('button', { name: /Duyệt$/ }).click();
  }
  await expect(status).toHaveText('Đã duyệt');
  await expect(scene).toContainText('Lê Hoàng Nam (Giám đốc) đã duyệt');
});

test('Cảnh quy trình đổi số ngày nghỉ thì cảnh duyệt đơn bớt bước Giám đốc: nghỉ 2 ngày chỉ cần hai lượt duyệt', async ({ page }) => {
  await openDemo(page);
  await tab(page, 'Thiết lập quy trình').click();
  const slider = page.getByTestId('demo-scene-workflow').getByRole('slider');
  await slider.focus();
  // Thanh trượt bắt đầu ở 5 ngày; lùi ba nấc về 2 ngày
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('demo-scene-workflow')).toContainText('Đơn nghỉ 2 ngày cần 2 bước duyệt, bỏ qua Giám đốc.');

  await tab(page, 'Gửi và duyệt đơn').click();
  const scene = page.getByTestId('demo-scene-approval');
  await scene.getByRole('button', { name: 'Từ chối' }).click();
  await scene.getByRole('button', { name: 'Gửi lại một đơn mới' }).click();
  await scene.getByRole('button', { name: /Duyệt$/ }).click();
  await scene.getByRole('button', { name: /Duyệt$/ }).click();
  await expect(scene.getByTestId('demo-ticket-status')).toHaveText('Đã duyệt');
  await expect(scene).toContainText('Bỏ qua');
});

test('Cảnh phân công: đổi sang "Chia đều" thì đơn đầu giao cho người đứng đầu danh sách dù đang giữ nhiều việc nhất', async ({ page }) => {
  await openDemo(page);
  await tab(page, 'Phân công tự động').click();
  const scene = page.getByTestId('demo-scene-assign');
  await scene.getByRole('button', { name: 'Làm lại' }).click();
  await scene.getByText('Chia đều').click();
  await scene.getByRole('button', { name: 'Thêm đơn mới' }).click();
  await expect(scene.getByTestId('demo-assign-reason')).toContainText('NP-202611-0013 → Vũ Thị Lan: tới lượt theo vòng');
  await scene.getByText('Cân tải').click();
  await expect(scene.getByTestId('demo-assign-reason')).toContainText('NP-202611-0013 → Đặng Văn Minh: đang giữ ít việc nhất');
});

test('Cảnh trợ lý ảo: chọn câu hỏi mẫu về nghỉ ốm thì trợ lý trả lời kèm số trích dẫn và mở đúng tệp quy chế, tô sáng đoạn được trích', async ({
  page,
}) => {
  await openDemo(page);
  await tab(page, 'Trợ lý ảo').click();
  const scene = page.getByTestId('demo-scene-assistant');
  await scene.getByRole('button', { name: 'Nghỉ ốm cần giấy tờ gì?' }).click();
  await expect(scene.getByTestId('demo-assistant-answer')).toContainText('bảo hiểm xã hội', { timeout: 10_000 });
  await expect(scene.getByRole('button', { name: 'Mở nguồn trích dẫn: Quy-che-nghi-phep.pdf' })).toBeVisible();
  await expect(scene.getByTestId('demo-assistant-file')).toHaveText('Quy-che-nghi-phep.pdf');
  await expect(scene.locator('mark')).toContainText('Điều 9.');
});

test('Liên kết "Xem demo" ở thẻ tính năng mở đúng cảnh; thẻ dữ liệu tách riêng mở câu hỏi về bảo mật ở phần hỏi đáp', async ({ page }) => {
  await page.goto('/');
  const assistantCard = page.getByTestId('feature-card').filter({ hasText: 'Trợ lý ảo theo tài liệu nội bộ' });
  await assistantCard.getByRole('button', { name: /Xem demo/ }).click();
  await expect(tab(page, 'Trợ lý ảo')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('demo-scene-assistant')).toBeInViewport();

  const isolationCard = page.getByTestId('feature-card').filter({ hasText: 'Dữ liệu tách riêng từng doanh nghiệp' });
  await isolationCard.getByRole('button', { name: /Xem về bảo mật dữ liệu/ }).click();
  await expect(page.getByText(/Mỗi doanh nghiệp có một cơ sở dữ liệu riêng với tài khoản truy cập riêng/)).toBeVisible();
});

test('Tự chạy: cảnh đầu chạy xong thì tự sang cảnh kế; bấm vào cửa sổ thì dừng tự chạy, "Chạy lại demo" bật lại', async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openDemo(page);
  await expect(demo(page).getByText('Đang tự chạy')).toBeVisible();
  await expect(tab(page, 'Thiết lập quy trình')).toHaveAttribute('aria-selected', 'true', { timeout: AUTO_ADVANCE_TIMEOUT });

  await page.getByTestId('demo-scene-workflow').click();
  await expect(demo(page).getByText('Đã dừng tự chạy')).toBeVisible();
  await page.getByTestId('demo-replay').click();
  await expect(demo(page).getByText('Đang tự chạy')).toBeVisible();
});

test('Giảm chuyển động: demo không tự chạy, báo lý do, cảnh hiện ngay trạng thái cuối và có nút đi từng bước', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDemo(page);
  await expect(demo(page).getByText('Không tự chạy vì thiết bị bật giảm chuyển động')).toBeVisible();
  const scene = page.getByTestId('demo-scene-form');
  await expect(scene.locator('.sl-form-field')).toHaveCount(4);
  await scene.getByRole('button', { name: /Bước trước/ }).click();
  await expect(scene.locator('.sl-form-field')).toHaveCount(3);
  await expect(scene).toContainText('Bước 3/4');
});

test('Hộp đăng nhập có liên kết sang trang đăng nhập quản trị nền tảng; chân trang mở hộp chính sách bảo mật (bản nháp)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('contentinfo').getByRole('button', { name: 'Chính sách bảo mật' }).click();
  const privacy = page.getByRole('dialog', { name: 'Chính sách bảo mật' });
  await expect(privacy).toContainText('Bản nháp');
  await expect(privacy).toContainText('sflow@gmail.com');
  await privacy.getByRole('button', { name: 'Đã hiểu' }).click();
  await expect(privacy).toBeHidden();

  await page.getByTestId('landing-open-login').click();
  await page.getByTestId('landing-login').getByRole('link', { name: 'Đăng nhập quản trị nền tảng' }).click();
  await expect(page).toHaveURL(/\/login$/);
});
