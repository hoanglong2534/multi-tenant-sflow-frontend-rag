/**
 * Rà soát toàn bộ giao diện điện thoại: đi qua mọi màn của danh mục màn (`config/screens.ts`) thay vì chọn tay. Màn dùng cho
 * điện thoại: ở 360, 390, 768 px không cuộn ngang, không có dải báo, mọi nút và ô nhập cao ít nhất 44 px. Màn chỉ dành cho
 * máy tính: hẹp hơn 1280 px có dải báo khuyên dùng máy tính, từ 1280 px không có. Thêm các popup xử lý đơn và popup nguồn
 * trích dẫn ở 360 và 768 px (ca của từng nhóm màn đã kiểm chúng ở 390 px). Chạy ở project `edge-phone`.
 */
import { expect, test, type Page } from '@playwright/test';

import { SCREEN_CODES, screenOf, type ScreenCode } from '../../src/config/screens';
import { PLATFORM_ADMIN, USERS } from '../fixtures/accounts';
import { expectFullScreenDialog, expectNoHorizontalScroll, expectNoSmallTouchTargets, PHONE_WIDTHS } from '../fixtures/responsive';
import { login, tenantLogin } from '../fixtures/session';
import { loginBcPhong, openTicket } from '../fixtures/tickets';

/** Vùng dữ liệu mở màn: trang công khai, khu quản trị nền tảng, hai doanh nghiệp mẫu (Hoàng Long có trợ lý ảo). */
type Area = 'public' | 'admin' | 'bcphong' | 'hoanglong';

/** Một tuyến cụ thể của một màn, đã điền tham số. */
interface ScreenVisit {
  code: ScreenCode;
  url: string;
}

/** Giá trị điền vào tham số đường dẫn, theo tên tham số. */
type RouteParams = Record<string, string | number>;

/** Chiều cao khung nhìn khi đổi bề rộng. */
const VIEW_HEIGHT = 844;
/** Bề rộng nhỏ nhất không còn dải báo khuyên dùng máy tính. */
const DESKTOP_WIDTH = 1280;
/** Thời gian chờ một màn tải xong — Firefox lúc máy nặng có màn báo cáo cần quá 7 giây. */
const LOAD_TIMEOUT = 15_000;
/** Thời gian tối đa cho một ca quét nhiều màn. */
const SWEEP_TIMEOUT = 6 * 60_000;

/**
 * Tuyến không quét ở đây, kèm lý do. Trang đổi mật khẩu bắt buộc ở lần đăng nhập đầu chỉ mở được ngay sau lần đăng nhập đó;
 * trang sửa nháp và trang hiệu chỉnh chỉ người gửi đơn mở được — ca nhóm đơn từ đã kiểm hai trang này bằng đúng người gửi.
 */
const SKIPPED_ROUTES = ['first-login/change-password', 'tickets/:ticketId/edit', 'tickets/:ticketId/revise'];

const desktopNotice = (page: Page) => page.getByTestId('desktop-only-notice');
const actionArea = (page: Page) => page.getByTestId('ticket-actions');
const openMenu = (page: Page) => page.locator('.ant-dropdown-menu:visible');

/** Vùng dữ liệu của một tuyến: màn trợ lý ảo mở ở Hoàng Long, màn doanh nghiệp còn lại ở BC Phong. */
function areaOf(code: ScreenCode, tree: 'public' | 'admin' | 'tenant'): Area {
  if (tree !== 'tenant') return tree;
  return screenOf(code).access?.module === 'ai' ? 'hoanglong' : 'bcphong';
}

/** Mọi tuyến của các màn thoả `wanted` trong một vùng dữ liệu, đã điền tham số; bỏ các tuyến ở danh sách không quét. */
function visitsOf(area: Area, params: RouteParams, wanted: (code: ScreenCode) => boolean): ScreenVisit[] {
  const visits: ScreenVisit[] = [];
  for (const code of SCREEN_CODES) {
    if (!wanted(code)) continue;
    for (const route of screenOf(code).routes) {
      if (areaOf(code, route.tree) !== area) continue;
      if (SKIPPED_ROUTES.includes(route.path)) continue;
      const prefix = route.tree === 'admin' ? '/admin' : `/t/${area}`;
      const pattern = route.tree === 'public' ? route.path : `${prefix}${route.path ? `/${route.path}` : ''}`;
      const url = pattern.replace(/:([A-Za-z]+)/g, (_match, name: string) => {
        const value = params[name];
        if (value === undefined) throw new Error(`Thiếu giá trị tham số "${name}" cho tuyến ${pattern} (${code})`);
        return String(value);
      });
      visits.push({ code, url });
    }
  }
  return visits;
}

/** Đăng nhập vào vùng dữ liệu (trang công khai thì không) và đọc khoá mẫu từ dữ liệu mock để điền tham số đường dẫn. */
async function enterArea(page: Page, area: Area): Promise<RouteParams> {
  const common = { tenantCode: 'bcphong', token: 'lien-ket-het-han', kind: 'not-found', invoiceNo: 'HD-202610-0001' };
  if (area === 'public') return common;
  if (area === 'admin') {
    await login(page, '/login', PLATFORM_ADMIN);
    await expect(page).toHaveURL(/\/admin$/);
  } else {
    await login(page, tenantLogin(area), USERS.admin);
    await expect(page).toHaveURL(new RegExp(`/t/${area}$`));
  }
  const sample = await page.evaluate((tenantCode) => {
    type Row = { id: number; status?: string; workflowId?: number; code?: string };
    const probe = (window as unknown as { __sflowDebug: { db(): { master: Record<string, Row[]>; tenantDbs: Record<string, Record<string, Row[]>> } } }).__sflowDebug;
    const { master, tenantDbs } = probe.db();
    const tenant = tenantDbs[tenantCode] ?? {};
    const first = (rows: Row[] | undefined, match: (row: Row) => boolean = () => true) => rows?.find(match)?.id ?? 0;
    const step = tenant.workflowSteps?.[0];
    return {
      packageId: first(master.packages),
      tenantId: first(master.tenants, (row) => row.code === 'bcphong'),
      invoiceId: first(master.invoices),
      roleId: first(tenant.roles),
      userId: first(tenant.users),
      formId: first(tenant.formTemplates, (row) => row.status === 'PUBLISHED'),
      workflowId: step?.workflowId ?? 0,
      stepId: step?.id ?? 0,
      ticketId: first(tenant.tickets, (row) => row.status === 'PENDING'),
      documentId: first(tenant.knowledgeDocuments),
    };
  }, area === 'admin' ? 'bcphong' : area);
  return { ...common, tenantCode: area === 'admin' ? 'bcphong' : area, ...sample };
}

/** Mở một tuyến rồi chờ dữ liệu tải xong; trang không được chuyển đi chỗ khác (không quyền, không tìm thấy). */
async function openVisit(page: Page, visit: ScreenVisit) {
  await page.goto(visit.url);
  await expect(page.locator('.ant-skeleton, .ant-spin-spinning')).toHaveCount(0, { timeout: LOAD_TIMEOUT });
  expect(new URL(page.url()).pathname, `${visit.code} ${visit.url} bị chuyển trang`).toBe(visit.url);
}

/** Quét các màn dùng cho điện thoại của một vùng dữ liệu ở ba bề rộng; trả số tuyến đã quét. */
async function sweepPhoneScreens(page: Page, area: Area): Promise<number> {
  const visits = visitsOf(area, await enterArea(page, area), (code) => screenOf(code).mobile === true);
  for (const visit of visits) {
    await page.setViewportSize({ width: PHONE_WIDTHS[0], height: VIEW_HEIGHT });
    await openVisit(page, visit);
    for (const width of PHONE_WIDTHS) {
      await test.step(`${visit.code} ${visit.url} ở ${width} px`, async () => {
        await page.setViewportSize({ width, height: VIEW_HEIGHT });
        await expectNoHorizontalScroll(page);
        await expect(desktopNotice(page)).toHaveCount(0);
        // Vùng chạm 44 px chỉ áp cho điện thoại; từ 768 px nút trở về cỡ máy tính
        if (width < 768) await expectNoSmallTouchTargets(page);
      });
    }
  }
  return visits.length;
}

/** Quét các màn chỉ dành cho máy tính của một vùng dữ liệu: 390 px có dải báo, 1280 px không; trả số tuyến đã quét. */
async function sweepDesktopScreens(page: Page, area: Area): Promise<number> {
  const visits = visitsOf(area, await enterArea(page, area), (code) => screenOf(code).mobile !== true);
  for (const visit of visits) {
    await test.step(`${visit.code} ${visit.url}`, async () => {
      await page.setViewportSize({ width: 390, height: VIEW_HEIGHT });
      await openVisit(page, visit);
      await expect(desktopNotice(page)).toBeVisible();
      await page.setViewportSize({ width: DESKTOP_WIDTH, height: VIEW_HEIGHT });
      await expect(desktopNotice(page)).toHaveCount(0);
    });
  }
  return visits.length;
}

/**
 * Popup đang mở nằm gọn trong màn: điện thoại thì phủ trọn bề ngang, nội dung popup không cuộn ngang, nút đủ lớn; máy tính
 * bảng thì popup không lấn ra ngoài khung nhìn.
 */
async function expectDialogFits(page: Page, width: number) {
  const dialog = width < 768 ? await expectFullScreenDialog(page) : page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= width, `popup rộng ${box?.width} px ở khung ${width} px`).toBe(true);
  const content = dialog.locator('.ant-modal-content');
  const overflow = await content.evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(overflow, 'nội dung popup cuộn ngang').toBeLessThanOrEqual(0);
  await expectNoHorizontalScroll(page);
  if (width < 768) await expectNoSmallTouchTargets(page);
}

/** Mở một thao tác xử lý đơn: nút nằm thẳng trên khối hành động, không thì trong menu "Thêm". */
async function openTicketAction(page: Page, name: string) {
  const direct = actionArea(page).getByRole('button', { name: new RegExp(`(^| )${name}$`) });
  if (await direct.isVisible()) {
    await direct.tap();
    return;
  }
  await actionArea(page).getByRole('button', { name: /(^| )Thêm$/ }).tap();
  await openMenu(page).getByRole('menuitem', { name }).tap();
}

/** Đóng popup đang mở bằng nút huỷ của nó và chờ popup tắt hẳn. */
async function closeDialog(page: Page, buttonName: string) {
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: buttonName, exact: true }).tap();
  await expect(dialog).toBeHidden();
}

test.describe('Màn dùng cho điện thoại', () => {
  test.describe.configure({ timeout: SWEEP_TIMEOUT });

  test('Trang đăng nhập, quên và đặt lại mật khẩu, trang trạng thái, thanh toán hoá đơn: không cuộn ngang ở 360, 390, 768 px, không có dải báo, nút và ô nhập đủ lớn để chạm', async ({
    page,
  }) => {
    expect(await sweepPhoneScreens(page, 'public')).toBeGreaterThan(0);
  });

  test('Khu quản trị nền tảng — đổi mật khẩu, thông báo, trang trạng thái: không cuộn ngang ở ba bề rộng, không có dải báo, nút đủ lớn để chạm', async ({
    page,
  }) => {
    expect(await sweepPhoneScreens(page, 'admin')).toBeGreaterThan(0);
  });

  test('Khu doanh nghiệp — bảng điều khiển, hồ sơ, thông báo, nhóm màn đơn từ: không cuộn ngang ở ba bề rộng, không có dải báo, nút đủ lớn để chạm', async ({
    page,
  }) => {
    expect(await sweepPhoneScreens(page, 'bcphong')).toBeGreaterThan(0);
  });

  test('Trợ lý ảo — hỏi đáp, lịch sử hỏi đáp: không cuộn ngang ở ba bề rộng, không có dải báo, nút đủ lớn để chạm', async ({ page }) => {
    expect(await sweepPhoneScreens(page, 'hoanglong')).toBeGreaterThan(0);
  });
});

test.describe('Màn chỉ dành cho máy tính', () => {
  test.describe.configure({ timeout: SWEEP_TIMEOUT });

  test('Mọi màn quản trị nền tảng: ở 390 px có dải báo khuyên dùng máy tính và vẫn mở được, từ 1280 px không có dải', async ({ page }) => {
    expect(await sweepDesktopScreens(page, 'admin')).toBeGreaterThan(0);
  });

  test('Mọi màn quản trị doanh nghiệp, mẫu đơn, quy trình, báo cáo: ở 390 px có dải báo và vẫn mở được, từ 1280 px không có dải', async ({ page }) => {
    expect(await sweepDesktopScreens(page, 'bcphong')).toBeGreaterThan(0);
  });

  test('Mọi màn quản lý kho tri thức và mức dùng trợ lý: ở 390 px có dải báo và vẫn mở được, từ 1280 px không có dải', async ({ page }) => {
    expect(await sweepDesktopScreens(page, 'hoanglong')).toBeGreaterThan(0);
  });
});

test('Popup xử lý đơn ở 360 và 768 px: duyệt, từ chối, yêu cầu hiệu chỉnh, chuyển tiếp, xin chuyển việc nằm gọn trong màn, không cuộn ngang, nút đủ lớn trên điện thoại', async ({
  page,
}) => {
  await loginBcPhong(page, USERS.manager);
  for (const width of [360, 768]) {
    await page.setViewportSize({ width, height: VIEW_HEIGHT });
    await openTicket(page, 21);
    for (const action of ['Duyệt', 'Từ chối', 'Yêu cầu hiệu chỉnh', 'Chuyển tiếp', 'Xin chuyển việc']) {
      await test.step(`${action} ở ${width} px`, async () => {
        await openTicketAction(page, action);
        await expectDialogFits(page, width);
        await closeDialog(page, 'Huỷ');
      });
    }
  }
});

test('Popup thu hồi đơn của người gửi ở 360 và 768 px nằm gọn trong màn, không cuộn ngang', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  for (const width of [360, 768]) {
    await page.setViewportSize({ width, height: VIEW_HEIGHT });
    await openTicket(page, 21);
    await openTicketAction(page, 'Thu hồi đơn');
    await expectDialogFits(page, width);
    await closeDialog(page, 'Huỷ');
  }
});

test('Popup nguồn trích dẫn của trợ lý ở 360 và 768 px nằm gọn trong màn, không cuộn ngang, nút Mở tài liệu gốc đủ lớn trên điện thoại', async ({ page }) => {
  await login(page, tenantLogin('hoanglong'), USERS.staff);
  await expect(page).toHaveURL(/\/t\/hoanglong$/);
  const sessionId = await page.evaluate(() => {
    const probe = (window as unknown as { __sflowDebug: { db(): { tenantDbs: Record<string, { chatSessions: { id: number; title: string | null }[] }> } } }).__sflowDebug;
    return probe.db().tenantDbs.hoanglong?.chatSessions.find((chat) => chat.title === 'Nghỉ phép năm')?.id ?? 0;
  });
  for (const width of [360, 768]) {
    await page.setViewportSize({ width, height: VIEW_HEIGHT });
    await page.goto(`/t/hoanglong/assistant?session=${sessionId}`);
    const sourceLine = page.getByTestId('answer-sources').first().getByRole('button').first();
    await sourceLine.tap();
    await expectDialogFits(page, width);
    await expect(page.getByRole('dialog').getByTestId('source-excerpt')).toBeVisible();
    await closeDialog(page, 'Đóng');
  }
});
