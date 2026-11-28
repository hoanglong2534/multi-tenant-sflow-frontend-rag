/**
 * Kiểm thử các chỗ dễ khó hiểu khi xử lý đơn: việc nằm ngoài tab "Chờ tôi xử lý" (hàng đợi chung, bước giao tay chờ mình
 * giao việc) được nhắc ngay trên tab; dòng đơn chưa có người giữ nói rõ đang chờ gì; "Duyệt nhanh" khi đơn không còn duyệt
 * được thì báo lý do; trang hiệu chỉnh nói trước gửi lại thì đơn về đâu và nút thoát không lẫn với nút huỷ đơn. Chạy trên
 * dữ liệu mock BC Phong: đơn 17 tạm ứng chờ trưởng phòng giao tay · 21 nghỉ phép chờ trưởng phòng duyệt · 22, 23 hỗ trợ kỹ
 * thuật ở hàng đợi chung · 15 tạm ứng chờ nhân viên hiệu chỉnh.
 */
import { expect, test } from '@playwright/test';

import { USERS } from '../fixtures/accounts';
import { loginBcPhong, mutateMockDb, ticketCodeOf } from '../fixtures/tickets';

test('Người trong nhóm hàng đợi mở tab Chờ tôi xử lý: dải nhắc số việc có thể nhận trong hàng đợi chung, bấm thì sang trang hàng đợi', async ({ page }) => {
  await loginBcPhong(page, 'hotro01');
  await page.goto('/t/bcphong/tickets?tab=assigned');
  await expect(page.getByTestId('reminder-queue')).toContainText('Có 2 việc trong hàng đợi chung bạn có thể nhận');
  await page.getByTestId('reminder-queue').getByRole('link', { name: 'Mở hàng đợi' }).click();
  await expect(page).toHaveURL(/\/t\/bcphong\/queue$/);
});

test('Trưởng phòng có bước giao tay chờ mình: dải nhắc trên tab Chờ tôi xử lý, bấm Xem các đơn thì danh sách chỉ còn các đơn đó và dòng đơn ghi rõ đang chờ trưởng đơn vị giao việc', async ({
  page,
}) => {
  await loginBcPhong(page, USERS.manager);
  await page.goto('/t/bcphong/tickets?tab=assigned');
  await expect(page.getByTestId('reminder-awaiting')).toContainText('đang chờ bạn giao việc');
  const code = await ticketCodeOf(page, 17);
  await page.getByTestId('reminder-awaiting').getByRole('button', { name: 'Xem các đơn' }).click();
  await expect(page).toHaveURL(/awaiting=1/);
  const row = page.getByTestId('ticket-row').filter({ hasText: code });
  await expect(row).toContainText('chờ trưởng đơn vị giao việc');
  await expect(page.getByTestId('reminder-awaiting')).toHaveCount(0);
});

test('Duyệt nhanh khi đơn vừa được giao cho người khác: báo không duyệt nhanh được kèm nút mở đơn, không im lặng', async ({ page }) => {
  await loginBcPhong(page, USERS.manager);
  await page.goto('/t/bcphong/tickets?tab=assigned');
  const code = await ticketCodeOf(page, 21);
  const row = page.getByTestId('ticket-row').filter({ hasText: code }).locator('xpath=ancestor::tr');
  await expect(row.getByTestId('quick-approve')).toBeVisible();
  // Như một người khác vừa đổi người giữ bước ở nơi khác — danh sách đang mở chưa biết
  await mutateMockDb(
    page,
    `const ticket = tenant.tickets.find((candidate) => candidate.id === 21);
     const admin = tenant.users.find((user) => user.username === 'admin');
     tenant.ticketSteps.find((step) => step.id === ticket.currentStepId).assigneeUserId = admin.id;`,
  );
  await row.getByTestId('quick-approve').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('quick-approve-unavailable')).toBeVisible();
  await dialog.getByRole('button', { name: 'Mở đơn' }).click();
  await expect(page).toHaveURL(/\/tickets\/21$/);
});

test('Trang hiệu chỉnh: nói trước gửi lại thì đơn về bước nào; nút thoát ghi Thoát, không trùng chữ Huỷ với nút huỷ đơn', async ({ page }) => {
  await loginBcPhong(page, USERS.staff);
  await page.goto('/t/bcphong/tickets/15/revise');
  await expect(page.getByTestId('revision-returns-to')).toContainText('Bấm Gửi lại thì đơn quay về bước');
  await expect(page.getByRole('button', { name: 'Thoát', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Huỷ', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Thoát', exact: true }).click();
  await expect(page).toHaveURL(/\/tickets\/15$/);
});
