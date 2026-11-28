/**
 * Seed quy trình, mẫu đơn và đơn mẫu nhỏ cho Hoàng Long — doanh nghiệp có kho tri thức — để trợ lý ảo tra cứu được đơn
 * thật và khối "Tài liệu liên quan" ở trang soạn đơn, chi tiết đơn có thứ để gợi ý: hai lĩnh vực, hai quy trình, hai mẫu
 * đơn (nghỉ phép khớp tài liệu "Quy chế nghỉ phép 2026"; mua sắm khớp tài liệu đang chờ xử lý nên chưa gợi ý được), bốn
 * đơn của `nhanvien` ở bốn tình trạng. Dựng bằng chính bộ máy gửi đơn; phải chạy sau khi đã có người dùng của Hoàng Long.
 */
import type { MockTicketValue, TenantDb } from '../model';
import { vietnamDateOf } from '../mockServer';
import { activeAdminIds } from '../rbac';

import { seedFormCatalog, type CategorySeed, type FormSeed } from './forms';
import { seedTicket, type TicketSeed } from './tickets';
import { addWorkflow, type WorkflowSeed } from './workflows';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Mốc tạo quy trình và mẫu đơn. */
const SEEDED_AT = '2026-09-05T02:00:00Z';

const WORKFLOWS: WorkflowSeed[] = [
  {
    code: 'QT_NGHIPHEP',
    name: 'Duyệt nghỉ phép',
    description: 'Trưởng đơn vị của người gửi duyệt.',
    status: 'PUBLISHED',
    steps: [{ code: 'TRUONG_DV_DUYET', name: 'Trưởng đơn vị duyệt', type: 'APPROVAL', approver: 'DEPARTMENT_MANAGER', slaHours: 24 }],
  },
  {
    code: 'QT_MUASAM',
    name: 'Duyệt mua sắm',
    description: 'Trưởng đơn vị duyệt, rồi Giám đốc duyệt.',
    status: 'PUBLISHED',
    steps: [
      { code: 'TRUONG_DV_DUYET', name: 'Trưởng đơn vị duyệt', type: 'APPROVAL', approver: 'DEPARTMENT_MANAGER', slaHours: 24 },
      { code: 'GIAM_DOC_DUYET', name: 'Giám đốc duyệt', type: 'APPROVAL', approver: 'SPECIFIC_USER', username: 'admin', slaHours: 48 },
    ],
  },
];

const CATEGORIES: CategorySeed[] = [
  { code: 'NHANSU', name: 'Nhân sự', icon: 'team', description: 'Nghỉ phép, làm thêm giờ.' },
  { code: 'MUASAM', name: 'Mua sắm', icon: 'shopping', description: 'Đề nghị mua vật tư, thiết bị.' },
];

const FORMS: FormSeed[] = [
  {
    code: 'NGHIPHEP',
    name: 'Đơn xin nghỉ phép',
    description: 'Nghỉ phép năm, nghỉ ốm, nghỉ việc riêng.',
    categoryCode: 'NHANSU',
    type: 'APPROVAL',
    workflowCode: 'QT_NGHIPHEP',
    versions: [
      {
        status: 'PUBLISHED',
        createdAt: SEEDED_AT,
        fields: [
          { key: 'loai_nghi', label: 'Loại nghỉ phép', type: 'SELECT', options: ['Nghỉ phép năm', 'Nghỉ ốm', 'Nghỉ việc riêng'], rules: { isRequired: true } },
          { key: 'so_ngay', label: 'Số ngày nghỉ', type: 'NUMBER', rules: { isRequired: true, minValue: 1, maxValue: 30 } },
          { key: 'tu_ngay', label: 'Nghỉ từ ngày', type: 'DATE', rules: { isRequired: true } },
          { key: 'ly_do', label: 'Lý do', type: 'TEXTAREA', rules: { maxLength: 1000 } },
        ],
      },
    ],
  },
  {
    code: 'MUASAM',
    name: 'Đề nghị mua sắm',
    description: 'Mua vật tư, thiết bị phục vụ sản xuất.',
    categoryCode: 'MUASAM',
    type: 'APPROVAL',
    workflowCode: 'QT_MUASAM',
    versions: [
      {
        status: 'PUBLISHED',
        createdAt: SEEDED_AT,
        fields: [
          { key: 'mat_hang', label: 'Mặt hàng', type: 'TEXT', rules: { isRequired: true, maxLength: 200 } },
          { key: 'so_tien', label: 'Số tiền dự kiến (đồng)', type: 'NUMBER', rules: { isRequired: true, minValue: 1 } },
          { key: 'ly_do', label: 'Lý do', type: 'TEXTAREA', rules: { maxLength: 1000 } },
        ],
      },
    ],
  },
];

/** Giá trị đơn nghỉ phép bắt đầu sau `startInDays` ngày. */
function leave(now: number, days: number, startInDays: number, reason: string): Record<string, MockTicketValue> {
  return { loai_nghi: 'Nghỉ phép năm', so_ngay: days, tu_ngay: vietnamDateOf(now + startInDays * DAY_MS), ly_do: reason };
}

/** Bốn đơn của `nhanvien`: đã duyệt, bị từ chối, đang chờ Giám đốc, đang chờ trưởng đơn vị. */
function ticketSeeds(now: number): TicketSeed[] {
  return [
    {
      creator: 'nhanvien',
      form: 'NGHIPHEP',
      values: leave(now, 1, -10, 'Đưa con đi khám bệnh.'),
      hoursAgo: 14 * 24,
      actions: [{ kind: 'approve', hoursAgo: 13 * 24, comment: 'Đồng ý.' }],
    },
    {
      creator: 'nhanvien',
      form: 'MUASAM',
      values: { mat_hang: 'Máy khoan cầm tay', so_tien: 4_500_000, ly_do: 'Máy cũ hỏng mô-tơ.' },
      hoursAgo: 6 * 24,
      actions: [{ kind: 'reject', hoursAgo: 5 * 24, comment: 'Kho còn máy dự phòng, nhận tại kho.' }],
    },
    {
      creator: 'nhanvien',
      form: 'MUASAM',
      values: { mat_hang: 'Găng tay bảo hộ chịu nhiệt (50 đôi)', so_tien: 7_200_000, ly_do: 'Bổ sung cho ca hàn tháng tới.' },
      hoursAgo: 30,
      actions: [{ kind: 'approve', hoursAgo: 20, comment: 'Đồng ý, trình Giám đốc.' }],
    },
    { creator: 'nhanvien', form: 'NGHIPHEP', values: leave(now, 2, 5, 'Về quê dự đám cưới.'), hoursAgo: 5 },
  ];
}

/** Thêm quy trình, mẫu đơn và đơn mẫu vào vùng dữ liệu của Hoàng Long. */
export function seedHoangLongProcess(db: TenantDb, now = Date.now()): void {
  const adminId = activeAdminIds(db)[0];
  if (adminId === undefined) throw new Error('Seed Hoàng Long hỏng: chưa có tài khoản quản trị để làm người tạo quy trình');
  WORKFLOWS.forEach((seed) => addWorkflow(db, seed, adminId));
  seedFormCatalog(db, CATEGORIES, FORMS);
  const seeds = ticketSeeds(now).sort((a, b) => b.hoursAgo - a.hoursAgo);
  for (const seed of seeds) seedTicket(db, seed, now, adminId);
}
