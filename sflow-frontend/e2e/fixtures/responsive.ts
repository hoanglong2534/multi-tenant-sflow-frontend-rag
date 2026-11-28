/**
 * Hàm kiểm dùng chung cho ca giao diện điện thoại (e2e/mobile/): trang không cuộn ngang, nút đủ lớn để chạm, thanh nút dính
 * đáy màn, popup phủ trọn màn, chạy lại một phép kiểm ở nhiều bề rộng màn.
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

/**
 * Mọi nút, ô nhập, ô chọn, nút chuyển trang đang hiện trên trang đều cao ít nhất 44 px — quét cả trang thay vì chỉ định từng
 * nút. Ô nhập nằm trong khung bọc (ô mật khẩu, ô tìm có biểu tượng, ô chọn, ô ngày) thì đo khung bọc, vì người dùng chạm vào
 * khung. Hộp kiểm, nút chọn tròn và liên kết trong câu chữ (`data-inline-ref`) không tính. Popup đang mở thì chỉ đo trong
 * popup — phần trang phía sau bị lớp phủ che, không chạm được.
 */
export async function expectNoSmallTouchTargets(page: Page) {
  await expect
    .poll(
      () =>
        page.evaluate((minSize) => {
          const targets = 'button, a.ant-btn, input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), .ant-select-selector, .ant-picker, .ant-input-affix-wrapper, li.ant-pagination-item, .ant-radio-button-wrapper';
          const wrappers = '.ant-input-affix-wrapper, .ant-select-selector, .ant-picker, .ant-input-number, .ant-pagination-simple-pager';
          const small: string[] = [];
          const openDialog = Array.from(document.querySelectorAll('.ant-modal-wrap')).find((wrap) => getComputedStyle(wrap).display !== 'none');
          const scope = openDialog ?? document;
          for (const element of Array.from(scope.querySelectorAll(targets))) {
            if (element.tagName === 'INPUT' && element.parentElement?.closest(wrappers)) continue;
            if (element.closest('[data-inline-ref]')) continue;
            const box = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            const hidden = box.width === 0 || box.height === 0 || style.visibility === 'hidden' || Number(style.opacity) < 0.05;
            if (hidden || box.height >= minSize) continue;
            const name = element.getAttribute('aria-label') ?? element.textContent ?? element.getAttribute('placeholder') ?? '';
            small.push(`"${name.trim().slice(0, 40)}" cao ${Math.round(box.height)} px`);
          }
          return small;
        }, MIN_TOUCH_SIZE),
      { message: 'phần tử chạm được nhưng thấp hơn 44 px' },
    )
    .toEqual([]);
}

/** Lần lượt đổi khung nhìn sang 360, 390, 768 px rồi chạy phép kiểm; xong trả về 390 px. */
export async function atPhoneWidths(page: Page, check: (width: number) => Promise<void>) {
  for (const width of PHONE_WIDTHS) {
    await page.setViewportSize({ width, height: PHONE_HEIGHT });
    await check(width);
  }
  await page.setViewportSize({ width: 390, height: PHONE_HEIGHT });
}

/** Phần tử nằm sát mép dưới khung nhìn (thanh nút dính đáy màn): mép dưới lệch đáy màn không quá 2 px. */
export async function expectPinnedToBottom(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  const viewportHeight = page.viewportSize()?.height ?? 0;
  await expect
    .poll(async () => {
      const box = await target.boundingBox();
      return box ? Math.abs(box.y + box.height - viewportHeight) : Number.POSITIVE_INFINITY;
    }, { message: 'khoảng cách từ mép dưới thanh tới đáy màn' })
    .toBeLessThanOrEqual(2);
}

/** Popup đang mở phủ trọn bề ngang màn (popup toàn màn trên điện thoại); trả popup để kiểm tiếp. */
export async function expectFullScreenDialog(page: Page): Promise<Locator> {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const viewportWidth = page.viewportSize()?.width ?? 0;
  await expect.poll(async () => Math.round((await dialog.boundingBox())?.width ?? 0), { message: 'bề rộng popup' }).toBe(viewportWidth);
  return dialog;
}
