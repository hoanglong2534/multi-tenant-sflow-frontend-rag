/**
 * Kiểm thử chuyển động tầng 2 (Chữ): tiêu đề tách từ trượt lên từ mặt nạ, và con số đếm từ 0 lên khi vào khung nhìn.
 * Chạy ở cả hai project (thường và `*-reduced-motion`); ca nào phụ thuộc chế độ thì tự đọc chế độ đang chạy.
 * Điều cốt lõi ở mọi ca: chữ của tiêu đề và số cuối cùng luôn đúng, giảm chuyển động thì không trượt, không đếm.
 */
import type { Page } from '@playwright/test';

import { TENANTS, USERS } from '../fixtures/accounts';
import { login, prefersReducedMotion, tenantLogin, waitForMotionSettled } from '../fixtures/session';
import { expect, test } from '../fixtures/test';

/** Ghi lại tên mọi hoạt cảnh CSS bắt đầu trên các từ của tiêu đề tách từ — gắn trước khi trang tải. */
async function recordSplitAnimations(page: Page) {
  await page.addInitScript(() => {
    const store = window as unknown as { __splitAnimations: string[] };
    store.__splitAnimations = [];
    document.addEventListener(
      'animationstart',
      (event) => {
        if ((event.target as Element).classList.contains('sflow-split-word')) store.__splitAnimations.push(event.animationName);
      },
      true,
    );
  });
}

/** Ghi lại việc có ô số nào từng chạy hiệu ứng đếm (thuộc tính `data-counting` từng xuất hiện) — gắn trước khi trang tải. */
async function recordCounting(page: Page) {
  await page.addInitScript(() => {
    const store = window as unknown as { __countingSeen: boolean };
    store.__countingSeen = false;
    new MutationObserver(() => {
      if (document.querySelector('[data-counting]')) store.__countingSeen = true;
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-counting'] });
  });
}

const splitAnimations = (page: Page) =>
  page.evaluate(() => (window as unknown as { __splitAnimations: string[] }).__splitAnimations);
const countingSeen = (page: Page) => page.evaluate(() => (window as unknown as { __countingSeen: boolean }).__countingSeen);

test('Khẩu hiệu màn đăng nhập: đủ câu, mỗi từ trượt lên một lần (giảm chuyển động thì chỉ mờ dần); sang trang quên mật khẩu không chạy lại', async ({
  page,
}) => {
  await recordSplitAnimations(page);
  await page.goto(tenantLogin(TENANTS.bcphong.code));
  const tagline = page.getByRole('heading', { name: 'Tối ưu hoá quy trình làm việc' });
  await expect(tagline).toBeVisible();
  await expect(tagline).toHaveText('Tối ưu hoá quy trình làm việc');
  await waitForMotionSettled(page);

  const words = tagline.locator('.sflow-split-word');
  const wordCount = await words.count();
  expect(wordCount).toBe(7);
  const expected = (await prefersReducedMotion(page)) ? 'sflow-fade-in' : 'sflow-split-rise';
  expect(await splitAnimations(page)).toEqual(Array.from({ length: wordCount }, () => expected));
  // Chạy xong thì gỡ lớp chạy, chữ đứng yên ở vị trí cuối
  await expect(tagline.locator('.sflow-split-play')).toHaveCount(0);
  await expect(words.first()).toHaveCSS('transform', 'none');

  await page.getByRole('link', { name: 'Quên mật khẩu?' }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(page.getByRole('heading', { name: 'Tối ưu hoá quy trình làm việc' })).toBeVisible();
  await waitForMotionSettled(page);
  expect(await splitAnimations(page)).toHaveLength(wordCount);
});

test('Mặt nạ của tiêu đề tách từ chừa đủ chỗ cho dấu tiếng Việt phía trên và phía dưới chữ', async ({ page }) => {
  await page.goto('/dev/motion');
  const heading = page.getByTestId('demo-split');
  await expect(heading).toContainText('Ứng dụng quản lý quy trình');
  await waitForMotionSettled(page);

  const gaps = await heading.locator('.sflow-split-mask').evaluateAll((masks) =>
    masks.map((mask) => {
      const word = mask.firstElementChild as HTMLElement;
      const maskBox = mask.getBoundingClientRect();
      const wordBox = word.getBoundingClientRect();
      const fontSize = Number.parseFloat(getComputedStyle(word).fontSize);
      return { above: (wordBox.top - maskBox.top) / fontSize, below: (maskBox.bottom - wordBox.bottom) / fontSize };
    }),
  );
  expect(gaps.length).toBeGreaterThan(5);
  for (const gap of gaps) {
    expect(gap.above).toBeGreaterThanOrEqual(0.2);
    expect(gap.below).toBeGreaterThanOrEqual(0.1);
  }
});

test('Số đếm ở trang demo: kết thúc đúng số, tiền, phần trăm; trong lúc đếm ô số không hẹp lại; giảm chuyển động thì hiện ngay số cuối', async ({
  page,
}) => {
  await recordCounting(page);
  await page.goto('/dev/motion');
  const block = page.getByTestId('demo-count');
  await block.scrollIntoViewIfNeeded();
  const reduced = await prefersReducedMotion(page);

  if (!reduced) {
    // Lấy mẫu bề rộng ô số đầu tiên mỗi khung hình trong lúc đếm, so với bề rộng khi đã đếm xong
    await page.getByRole('button', { name: 'Phát lại', exact: true }).nth(1).click();
    const widths = await page.evaluate(
      () =>
        new Promise<number[]>((resolve) => {
          const samples: number[] = [];
          const sample = () => {
            const counting = document.querySelector('[data-testid="demo-count"] [data-counting]');
            if (counting) samples.push(counting.getBoundingClientRect().width);
            if (samples.length > 0 && !counting) resolve(samples);
            else requestAnimationFrame(sample);
          };
          sample();
        }),
    );
    const finalWidth = await block.locator('span[style]').first().evaluate((element) => element.getBoundingClientRect().width);
    expect(widths.length).toBeGreaterThan(3);
    for (const width of widths) expect(width).toBeGreaterThanOrEqual(finalWidth - 0.5);
  }

  await waitForMotionSettled(page);
  await expect(block).toContainText('1.234.567');
  await expect(block).toContainText('25.500.000');
  await expect(block).toContainText('87,5%');
  expect(await countingSeen(page)).toBe(!reduced);
});

test('Bảng điều khiển doanh nghiệp: lời chào đủ câu và trượt theo từ; thẻ số đếm lên (giảm chuyển động thì không); quay lại bảng điều khiển thì lời chào nhận focus', async ({
  page,
}) => {
  await recordCounting(page);
  await login(page, tenantLogin(TENANTS.bcphong.code), USERS.admin);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  const greeting = page.getByRole('heading', { name: /^Chào buổi .+, .+$/ });
  await expect(greeting).toBeVisible();
  expect(await greeting.locator('.sflow-split-word').count()).toBeGreaterThanOrEqual(3);
  await waitForMotionSettled(page);

  const departments = page.getByTestId('card-departments').locator('[data-stat-value]');
  await expect(departments).toHaveText(/^\d+$/);
  expect(await countingSeen(page)).toBe(!(await prefersReducedMotion(page)));

  await page.getByRole('menuitem', { name: 'Tổ chức' }).click();
  await page.getByRole('menuitem', { name: 'Sơ đồ tổ chức' }).click();
  await expect(page).toHaveURL(/\/org\/chart$/);
  await waitForMotionSettled(page);
  await page.getByRole('menuitem', { name: /Bảng điều khiển/ }).click();
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await waitForMotionSettled(page);
  await expect(page.getByRole('heading', { name: /^Chào buổi/ })).toBeFocused();
  await expect(departments).toHaveText(/^\d+$/);
});

/**
 * Ghi lại mọi hoạt cảnh CSS bắt đầu trên khối trượt của tiêu đề trang (kèm chữ của khối) — gắn trước khi trang tải.
 * Bản ghi nằm ở `sessionStorage` để còn qua các lần tải trang; `clearTitleAnimations` xoá trước mỗi bước.
 */
async function recordTitleAnimations(page: Page) {
  await page.addInitScript(() => {
    document.addEventListener(
      'animationstart',
      (event) => {
        const target = event.target as Element;
        if (!target.classList.contains('sflow-split-word') || !target.closest('[data-page-title]')) return;
        const records = JSON.parse(sessionStorage.getItem('__titleAnimations') ?? '[]') as { name: string; text: string }[];
        records.push({ name: event.animationName, text: target.textContent ?? '' });
        sessionStorage.setItem('__titleAnimations', JSON.stringify(records));
      },
      true,
    );
  });
}

const titleAnimations = (page: Page) =>
  page.evaluate(() => JSON.parse(sessionStorage.getItem('__titleAnimations') ?? '[]') as { name: string; text: string }[]);
const clearTitleAnimations = (page: Page) => page.evaluate(() => sessionStorage.removeItem('__titleAnimations'));

test('Tiêu đề mọi trang sau đăng nhập đều trượt lên: trang danh sách theo từng từ, trang chi tiết kèm nhãn trạng thái cả khối; mã đơn bay từ danh sách sang thì tiêu đề không trượt thêm', async ({
  page,
}) => {
  await recordTitleAnimations(page);
  await login(page, tenantLogin(TENANTS.bcphong.code), USERS.admin);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  const reduced = await prefersReducedMotion(page);
  const expected = reduced ? 'sflow-fade-in' : 'sflow-split-rise';

  // Trang danh sách mở thẳng: tiêu đề chữ thuần, mỗi từ một khối trượt
  await expect(page.getByRole('heading', { name: /^Chào buổi/ })).toBeVisible();
  await waitForMotionSettled(page);
  await clearTitleAnimations(page);
  await page.goto('/t/bcphong/tickets?tab=all');
  const title = page.locator('[data-page-title]');
  await expect(title).toHaveText('Danh sách đơn');
  await waitForMotionSettled(page);
  const listRecords = await titleAnimations(page);
  expect(listRecords.map((record) => record.text)).toEqual(['Danh', 'sách', 'đơn']);
  expect(listRecords.every((record) => record.name === expected)).toBe(true);
  await expect(title.locator('.sflow-split-play')).toHaveCount(0);

  // Trang chi tiết mở thẳng: mã đơn và các nhãn trượt chung một khối
  const codeLink = page.getByTestId('ticket-row').first().getByRole('link').first();
  const code = (await codeLink.textContent())?.trim() ?? '';
  const detailPath = (await codeLink.getAttribute('href')) ?? '';
  await clearTitleAnimations(page);
  await page.goto(detailPath);
  await expect(page.getByTestId('ticket-code')).toHaveText(code);
  await waitForMotionSettled(page);
  const detailRecords = await titleAnimations(page);
  expect(detailRecords).toHaveLength(1);
  expect(detailRecords[0]?.name).toBe(expected);
  expect(detailRecords[0]?.text).toContain(code);
  await expect(title.locator('.sflow-split-play')).toHaveCount(0);

  // Từ danh sách bấm sang: mã đơn bay sang tiêu đề (khi trình duyệt có View Transitions) nên khối tiêu đề không trượt nữa
  await page.goto('/t/bcphong/tickets?tab=all');
  await expect(title).toHaveText('Danh sách đơn');
  await waitForMotionSettled(page);
  await clearTitleAnimations(page);
  await page.getByTestId('ticket-row').first().getByRole('link').first().click();
  await expect(page.getByTestId('ticket-code')).toHaveText(code);
  await waitForMotionSettled(page);
  const flies = !reduced && (await page.evaluate(() => typeof document.startViewTransition === 'function'));
  expect(await titleAnimations(page)).toHaveLength(flies ? 0 : 1);
  await expect(page.locator('html')).not.toHaveAttribute('data-vt-shared-pending');
});
