/**
 * Kiểm thử hiệu ứng bố cục: phần tử chung danh sách → chi tiết (tên vừa bấm bay sang tiêu đề trang chi tiết), hiện lệch nhịp ở
 * lần nạp đầu (không chạy lại khi lọc), danh sách tự sắp xếp khi thêm, bớt, lọc, đảo thứ tự, và hoạt cảnh trình diễn cô lập
 * theo bước ở trang Kiểm chứng cô lập. Chạy ở cả hai project (thường và `*-reduced-motion`).
 */
import { expect, test, type Page } from '@playwright/test';

import { TENANTS, USERS } from '../fixtures/accounts';
import { login, prefersReducedMotion, tenantLogin, waitForMotionSettled } from '../fixtures/session';

/** Một lần chuyển màn có phần tử chung ghi lại được: chữ của phần tử nguồn, phần tử đích và tên chuyển cảnh của đích. */
interface SharedRecord {
  source: string | null;
  target: string | null;
  targetName: string | null;
}

/**
 * Theo dõi hiệu ứng phần tử chung — gắn trước khi trang tải: lúc bắt đầu chuyển cảnh ghi chữ của phần tử đang mang tên
 * `sflow-shared` (nguồn ở màn cũ); lúc trang gắn cờ `data-vt-shared` ghi chữ và tên chuyển cảnh đã tính của phần tử đích.
 */
async function recordSharedTransitions(page: Page) {
  await page.addInitScript(() => {
    const store = window as unknown as { __shared: { source: string | null; target: string | null; targetName: string | null }[] };
    store.__shared = [];
    const original = document.startViewTransition?.bind(document);
    if (original) {
      document.startViewTransition = ((update: () => void) => {
        const source = Array.from(document.querySelectorAll<HTMLElement>('*')).find((element) => element.style.viewTransitionName === 'sflow-shared');
        if (source) store.__shared.push({ source: source.textContent?.trim() ?? '', target: null, targetName: null });
        return original(update);
      }) as typeof document.startViewTransition;
    }
    // Script chạy trước khi có thẻ <html> — theo dõi cả tài liệu thay vì document.documentElement
    new MutationObserver(() => {
      const record = store.__shared[store.__shared.length - 1];
      if (!record || !document.documentElement.hasAttribute('data-vt-shared')) return;
      const target = document.querySelector<HTMLElement>('[data-shared-target]');
      record.target = target?.textContent?.trim() ?? null;
      record.targetName = target ? getComputedStyle(target).viewTransitionName : null;
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-vt-shared'] });
  });
}

const sharedRecords = (page: Page) => page.evaluate(() => (window as unknown as { __shared: SharedRecord[] }).__shared);
const supportsViewTransitions = (page: Page) => page.evaluate(() => typeof document.startViewTransition === 'function');

/**
 * Ghi lại các hoạt cảnh hiện lệch nhịp (gọi `Element.animate` với khung đầu mờ hẳn) — gắn trước khi trang tải.
 * Mỗi lần ghi độ trễ và việc có dịch chuyển hay không.
 */
async function recordStagger(page: Page) {
  await page.addInitScript(() => {
    const store = window as unknown as { __stagger: { delay: number; moves: boolean }[] };
    store.__stagger = [];
    const original = Element.prototype.animate;
    Element.prototype.animate = function (keyframes, options) {
      const first = Array.isArray(keyframes) ? (keyframes[0] as Record<string, unknown> | undefined) : undefined;
      if (first && first.opacity === 0 && typeof options === 'object') {
        store.__stagger.push({ delay: Number(options.delay ?? 0), moves: 'transform' in first });
      }
      return original.call(this, keyframes, options);
    };
  });
}

const staggerRecords = (page: Page) => page.evaluate(() => (window as unknown as { __stagger: { delay: number; moves: boolean }[] }).__stagger);

test('Danh sách đơn → chi tiết đơn: mã đơn vừa bấm bay sang mã đơn ở tiêu đề trang chi tiết; chuyển xong tên chuyển cảnh được gỡ (giảm chuyển động: chuyển màn thường, không bay)', async ({
  page,
}) => {
  await recordSharedTransitions(page);
  await login(page, tenantLogin(TENANTS.bcphong.code), USERS.admin);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await page.goto('/t/bcphong/tickets?tab=all');
  const codeLink = page.getByTestId('ticket-row').first().getByRole('link').first();
  const code = (await codeLink.textContent())?.trim() ?? '';
  await waitForMotionSettled(page);
  await codeLink.click();
  await expect(page.getByTestId('ticket-code')).toHaveText(code);
  await waitForMotionSettled(page);

  const reduced = await prefersReducedMotion(page);
  const records = await sharedRecords(page);
  if (reduced || !(await supportsViewTransitions(page))) {
    expect(records).toEqual([]);
  } else {
    expect(records).toEqual([{ source: code, target: code, targetName: 'sflow-shared' }]);
  }
  await expect(page.locator('html')).not.toHaveAttribute('data-vt-shared');
  expect(await page.getByTestId('ticket-code').evaluate((element) => getComputedStyle(element).viewTransitionName)).toBe('none');
});

test('Chọn mẫu đơn: lần nạp đầu các thẻ hiện lệch nhịp; tìm "phép" thì bớt thẻ không khớp, không chạy lệch nhịp lại; bấm "Tạo đơn" thì tên mẫu đơn bay sang tiêu đề trang soạn đơn', async ({
  page,
}) => {
  await recordStagger(page);
  await recordSharedTransitions(page);
  await login(page, tenantLogin(TENANTS.bcphong.code), USERS.admin);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await page.goto('/t/bcphong/tickets/new');
  const cards = page.getByTestId('catalog-form');
  await expect(cards.first()).toBeVisible();
  await waitForMotionSettled(page);
  const reduced = await prefersReducedMotion(page);

  const total = await cards.count();
  const afterLoad = await staggerRecords(page);
  const cardAnimations = afterLoad.slice(-total);
  expect(cardAnimations).toHaveLength(total);
  if (reduced) {
    expect(cardAnimations.every((record) => record.delay === 0 && !record.moves)).toBe(true);
  } else {
    expect(cardAnimations.every((record) => record.moves)).toBe(true);
    expect(cardAnimations[cardAnimations.length - 1].delay).toBeGreaterThan(cardAnimations[0].delay);
  }

  await page.getByPlaceholder('Tìm loại đơn: nghỉ phép, tạm ứng…').fill('phép');
  await expect.poll(() => cards.count()).toBeLessThan(total);
  await expect(cards.filter({ hasText: 'Đơn xin nghỉ phép' })).toHaveCount(1);
  await waitForMotionSettled(page);
  expect(await staggerRecords(page)).toHaveLength(afterLoad.length);
  // Thẻ còn lại đã trượt về chỗ mới, không còn phép biến đổi nào bám lại trên khung bọc
  for (const transform of await cards.evaluateAll((items) => items.map((item) => getComputedStyle(item.parentElement as Element).transform))) {
    expect(transform).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
  }

  const card = cards.filter({ hasText: 'Đơn xin nghỉ phép' }).first();
  await card.getByRole('button', { name: /Tạo đơn/ }).click();
  await expect(page.getByRole('heading', { name: /Đơn xin nghỉ phép/ })).toBeVisible();
  await waitForMotionSettled(page);
  const records = await sharedRecords(page);
  if (reduced || !(await supportsViewTransitions(page))) expect(records).toEqual([]);
  else expect(records).toEqual([{ source: 'Đơn xin nghỉ phép', target: 'Đơn xin nghỉ phép', targetName: 'sflow-shared' }]);
});

test('Trang demo — danh sách tự sắp xếp: thêm, bớt, lọc ra đúng số mục; đảo thứ tự thì các mục trượt về chỗ mới (giảm chuyển động: nhảy ngay), xong không còn gì bám lại', async ({
  page,
}) => {
  await page.goto('/dev/motion');
  const list = page.getByTestId('demo-animated-list');
  await list.scrollIntoViewIfNeeded();
  const items = list.getByTestId('demo-list-item');
  await expect(items).toHaveCount(5);
  const section = list.locator('xpath=..');
  const reduced = await prefersReducedMotion(page);

  await section.getByRole('button', { name: 'Thêm lên đầu' }).click();
  await expect(items).toHaveCount(6);
  await expect(items.first()).toHaveText('Mục số 6');
  await section.getByRole('button', { name: 'Bớt mục đầu' }).click();
  await expect(items).toHaveCount(5);
  await section.getByRole('button', { name: 'Chỉ mục chẵn' }).click();
  await expect(items).toHaveCount(2);
  await section.getByRole('button', { name: 'Bỏ lọc' }).click();
  await expect(items).toHaveCount(5);
  await waitForMotionSettled(page);

  // Bấm "Đảo thứ tự" rồi đọc phép biến đổi của mục đầu ở hai khung hình sau: đang trượt thì khác vị trí cuối
  const movingTransform = await section.getByRole('button', { name: 'Đảo thứ tự' }).evaluate(
    (button) =>
      new Promise<string>((resolve) => {
        (button as HTMLButtonElement).click();
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const first = document.querySelector('[data-testid="demo-animated-list"] > *');
            resolve(first ? getComputedStyle(first).transform : 'none');
          }),
        );
      }),
  );
  if (reduced) expect(movingTransform).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
  else expect(movingTransform).not.toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
  await expect(items.first()).toHaveText('Mục số 5');
  await waitForMotionSettled(page);
  for (const transform of await list.evaluate((root) => Array.from(root.children).map((child) => getComputedStyle(child).transform))) {
    expect(transform).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
  }
});

test('Kho tri thức: lần nạp đầu các hàng bảng hiện lệch nhịp; tìm theo tên thì bảng lọc lại mà không chạy lại hiệu ứng', async ({ page }) => {
  await recordStagger(page);
  await login(page, tenantLogin(TENANTS.hoanglong.code), USERS.admin);
  await expect(page).toHaveURL(/\/t\/hoanglong$/);
  await page.goto('/t/hoanglong/knowledge');
  const rows = page.locator('.ant-table-tbody > tr.ant-table-row');
  await expect(rows.first()).toBeVisible();
  await waitForMotionSettled(page);
  const rowCount = await rows.count();
  const afterLoad = await staggerRecords(page);
  expect(afterLoad.length).toBeGreaterThanOrEqual(rowCount);

  await page.getByPlaceholder('Tìm theo tên, mô tả').fill('quy');
  await expect.poll(() => rows.count()).toBeLessThan(rowCount);
  await waitForMotionSettled(page);
  expect(await staggerRecords(page)).toHaveLength(afterLoad.length);
});

test('Kiểm chứng cô lập (doanh nghiệp): hoạt cảnh trình diễn đi từng bước khi bấm "Bước tiếp"; lùi bước đưa sân khấu về đúng trạng thái; bước cuối có "Xem lại từ đầu"', async ({
  page,
}) => {
  await login(page, tenantLogin(TENANTS.bcphong.code), USERS.admin);
  await expect(page).toHaveURL(/\/t\/bcphong$/);
  await page.goto('/t/bcphong/isolation-check');
  const walkthrough = page.getByTestId('isolation-walkthrough');
  const caption = walkthrough.getByTestId('sequence-caption');
  const context = walkthrough.locator('[data-part="context"]');
  const opacityOf = (selector: string) => walkthrough.locator(selector).evaluate((element) => getComputedStyle(element).opacity);
  await expect(caption).toContainText('Bước 1/6 · Yêu cầu sắp gửi');
  await expect(walkthrough.getByRole('button', { name: 'Bước trước' })).toBeDisabled();
  await waitForMotionSettled(page);
  expect(await opacityOf('[data-part="context"]')).toBe('0');

  const next = walkthrough.getByRole('button', { name: 'Bước tiếp' });
  await next.click();
  await expect(caption).toContainText('Bước 2/6');
  await next.click();
  await expect(caption).toContainText('Bước 3/6 · Bộ lọc chỉ tin mã thông báo');
  await waitForMotionSettled(page);
  await expect.poll(() => context.evaluate((element) => getComputedStyle(element).opacity)).toBe('1');

  await walkthrough.getByRole('button', { name: 'Bước trước' }).click();
  await expect(caption).toContainText('Bước 2/6');
  await waitForMotionSettled(page);
  await expect.poll(() => context.evaluate((element) => getComputedStyle(element).opacity)).toBe('0');

  for (const label of ['Bước 3/6', 'Bước 4/6', 'Bước 5/6', 'Bước 6/6']) {
    await next.click();
    await expect(caption).toContainText(label);
  }
  await waitForMotionSettled(page);
  expect(await opacityOf('[data-part="lock"]')).toBe('1');
  await walkthrough.getByRole('button', { name: 'Xem lại từ đầu' }).click();
  await expect(caption).toContainText('Bước 1/6');
  await waitForMotionSettled(page);
  await expect.poll(() => opacityOf('[data-part="lock"]')).toBe('0');
  // Các khối kiểm chứng thật bên dưới vẫn chạy như trước
  await expect(page.getByTestId('isolation-verdict')).toHaveText('✓ KHỚP');
});
