/**
 * `test` và `expect` dùng cho mọi bộ kiểm thử đầu–cuối: như của Playwright, thêm một bước dựng ngữ cảnh trình duyệt — không
 * cho bấm vào phần tử antd đang trong hiệu ứng mở (hộp thoại phóng to dần, danh sách thả xuống hiện dần…). Mọi spec nhập
 * `test`, `expect` từ đây thay vì từ `@playwright/test`.
 */
import { test as base } from '@playwright/test';

export { expect } from '@playwright/test';

/** Các bước của hiệu ứng mở mà thư viện hiệu ứng của antd gắn thành lớp `<tên hiệu ứng>-appear-active`, `-enter-prepare`… */
const OPENING_STEP_CLASSES = ['appear', 'enter'].flatMap((phase) => ['prepare', 'start', 'active'].map((step) => `-${phase}-${step}`));

/**
 * Luật CSS chặn nhận chuột ở phần tử đang mở dần và mọi phần tử con (phần nội dung của hộp thoại antd tự bật lại nhận chuột
 * nên phải chặn cả phần tử con). Vì sao cần: Firefox giữ hộp đứng ở vị trí cuối, đủ cỡ vài khung hình rồi hiệu ứng mới chạy —
 * Playwright tưởng nút đã đứng yên nên nhấn chuột, hộp thu nhỏ lại để phóng to dần, lúc nhả chuột nút đã dời chỗ nên cú bấm
 * mất (đo trên Firefox: mất 19/180 lần; có luật này: 0/80). Khi bị chặn, Playwright thấy phần tử khác nằm trên nút và tự chờ
 * tới khi hiệu ứng xong. antd đã chặn sẵn như vậy ở chiều đóng; người dùng thật không bấm nhanh tới mức này nên luật chỉ đặt
 * trong kiểm thử.
 */
const BLOCK_CLICKS_WHILE_OPENING_CSS = `${OPENING_STEP_CLASSES.map((step) => `[class*="${step}"], [class*="${step}"] *`).join(', ')} { pointer-events: none !important; }`;

/**
 * Chèn luật CSS vào trang khi trang đọc xong mã HTML — hàm chạy trong trình duyệt ngay lúc tạo trang, khi đó trang chưa có
 * phần đầu để gắn thẻ `<style>`.
 */
function installClickGuard(css: string) {
  // Chỉ trang chính: hàm này chạy cả trong khung ẩn mà thư viện xuất PDF / ảnh dựng để chép trang, và trên Firefox chạy trong
  // khung đó thì việc xuất kẹt, tệp không bao giờ được tạo (đã thử: chỉ trang chính thì tải được tệp)
  if (window !== window.top) return;
  document.addEventListener(
    'DOMContentLoaded',
    () => {
      const style = document.createElement('style');
      style.textContent = css;
      document.head.appendChild(style);
    },
    { once: true },
  );
}

/** `test` của Playwright; mỗi ngữ cảnh trình duyệt (và mọi trang mở trong đó) đều cài sẵn luật chặn bấm lúc phần tử đang mở. */
export const test = base.extend({
  context: async ({ context }, use) => {
    await context.addInitScript(installClickGuard, BLOCK_CLICKS_WHILE_OPENING_CSS);
    await use(context);
  },
});
