/**
 * Hàm kiểm dùng chung cho ca giao diện điện thoại (e2e/mobile/): trang không cuộn ngang, nút đủ lớn để chạm, chạy lại một
 * phép kiểm ở nhiều bề rộng màn.
 */
import { expect, type Locator, type Page } from '@playwright/test';

/** Ba bề rộng phải kiểm: điện thoại nhỏ, điện thoại phổ biến, máy tính bảng dọc. */
export const PHONE_WIDTHS = [360, 390, 768] as const;

/** Chiều cao màn khi đổi bề rộng — đủ dài để thấy phần đầu trang. */
const PHONE_HEIGHT = 844;

/** Cạnh nhỏ nhất của vùng chạm, điểm ảnh. */
export const MIN_TOUCH_SIZE = 44;

/** Trang không có thanh cuộn ngang: bề rộng nội dung không vượt bề rộng khung nhìn. */
export async function expectNoHorizontalScroll(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, `trang rộng ${scrollWidth} px, khung nhìn ${clientWidth} px`).toBeLessThanOrEqual(clientWidth);
}

/**
 * Phần tử đủ lớn để chạm: cao ít nhất 44 px (và rộng ít nhất 44 px với nút chỉ có biểu tượng).
 * Đo lặp tới khi đạt — vừa đổi khổ màn thì nút antd còn đang giãn dần chiều cao.
 */
export async function expectTouchTarget(target: Locator, { iconOnly = false } = {}) {
  await expect(target).toBeVisible();
  await expect.poll(async () => (await target.boundingBox())?.height ?? 0, { message: 'chiều cao vùng chạm' }).toBeGreaterThanOrEqual(MIN_TOUCH_SIZE);
  if (iconOnly) {
    await expect.poll(async () => (await target.boundingBox())?.width ?? 0, { message: 'bề rộng vùng chạm' }).toBeGreaterThanOrEqual(MIN_TOUCH_SIZE);
  }
}

/** Lần lượt đổi khung nhìn sang 360, 390, 768 px rồi chạy phép kiểm; xong trả về 390 px. */
export async function atPhoneWidths(page: Page, check: (width: number) => Promise<void>) {
  for (const width of PHONE_WIDTHS) {
    await page.setViewportSize({ width, height: PHONE_HEIGHT });
    await check(width);
  }
  await page.setViewportSize({ width: 390, height: PHONE_HEIGHT });
}
