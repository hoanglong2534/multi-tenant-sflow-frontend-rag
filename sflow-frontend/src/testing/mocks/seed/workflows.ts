/**
 * Seed quy trình mẫu của BC Phong theo bốn quy trình mẫu của tài liệu yêu cầu (nghỉ phép, cấp thiết bị, tạm ứng, hỗ trợ
 * kỹ thuật) — cùng nhau dùng đủ hai loại bước, năm cách xác định người xử lý và bốn luật chọn. Thêm một quy trình nháp còn
 * thiếu luật chọn, chưa mẫu đơn nào gán (để thấy hộp kiểm trước khi xuất bản báo lỗi) và một quy trình đã lưu trữ. Mẫu
 * đơn gán các quy trình này nằm ở forms.ts. Người, vai trò, bộ phận tra theo tên đăng nhập, mã — phải chạy sau khi đã thêm
 * người của BC Phong.
 */
import type { ApproverType, AssignmentRuleType, ConditionOperator, StepType, WorkflowStatus } from '@/types/enums';

import type { MockWorkflow, TenantDb } from '../model';

/** Mốc tạo của dữ liệu mẫu. */
const SEEDED_AT = '2026-09-02T02:00:00Z';

/** Một vế điều kiện khi seed; các vế nối bằng VÀ. */
export interface ConditionSeed {
  /** Mã trường của mẫu đơn được so. */
  field: string;
  /** Phép so. */
  operator: ConditionOperator;
  /** Giá trị so, dạng chuỗi. */
  value: string;
}

/** Mô tả gọn một bước khi seed — người, vai trò, bộ phận ghi bằng tên đăng nhập, mã vai trò, mã đơn vị. */
export interface StepSeed {
  /** Mã bước. */
  code: string;
  /** Tên bước. */
  name: string;
  /** Bước duyệt hay bước thực hiện. */
  type: StepType;
  /** Cách xác định nhóm người xử lý. */
  approver: ApproverType;
  /** Bậc chức danh khi xác định theo cấp bậc. */
  rankLevel?: number;
  /** Tên đăng nhập khi là một người cụ thể. */
  username?: string;
  /** Mã vai trò khi xác định theo vai trò. */
  roleCode?: string;
  /** Mã đơn vị khi xác định theo bộ phận phụ trách. */
  departmentCode?: string;
  /** Luật chọn một người khi nhóm có nhiều người. */
  rule?: AssignmentRuleType;
  /** Thời hạn xử lý, giờ. */
  slaHours?: number;
  /** Điều kiện áp dụng bước; không có = luôn áp dụng. */
  conditions?: ConditionSeed[];
}

/** Mô tả gọn một quy trình khi seed. */
export interface WorkflowSeed {
  /** Mã quy trình. */
  code: string;
  /** Tên quy trình. */
  name: string;
  /** Mô tả ngắn. */
  description: string;
  /** Trạng thái quy trình. */
  status: WorkflowStatus;
  /** Các bước theo thứ tự. */
  steps: StepSeed[];
}

const WORKFLOWS: WorkflowSeed[] = [
  {
    code: 'QT_NGHIPHEP',
    name: 'Duyệt nghỉ phép 3 cấp',
    description: 'Trưởng đơn vị duyệt mọi đơn; nghỉ trên 3 ngày cần Ban Giám đốc; trên 30 ngày Nhân sự lưu hồ sơ.',
    status: 'PUBLISHED',
    steps: [
      { code: 'TRUONG_DV_DUYET', name: 'Trưởng đơn vị duyệt', type: 'APPROVAL', approver: 'DEPARTMENT_MANAGER', slaHours: 24 },
      {
        code: 'BGD_DUYET',
        name: 'Ban Giám đốc duyệt',
        type: 'APPROVAL',
        approver: 'RANK_THRESHOLD',
        rankLevel: 2,
        rule: 'ROUND_ROBIN',
        slaHours: 48,
        conditions: [{ field: 'so_ngay', operator: 'GT', value: '3' }],
      },
      {
        code: 'NHANSU_LUU',
        name: 'Nhân sự lưu hồ sơ',
        type: 'TASK',
        approver: 'SPECIFIC_ROLE',
        roleCode: 'HR',
        rule: 'LOAD_BALANCING',
        slaHours: 72,
        conditions: [{ field: 'so_ngay', operator: 'GT', value: '30' }],
      },
    ],
  },
  {
    code: 'QT_CAPTHIETBI',
    name: 'Cấp thiết bị',
    description: 'Trưởng đơn vị duyệt, Phòng Công nghệ thông tin cấp thiết bị.',
    status: 'PUBLISHED',
    steps: [
      { code: 'TRUONG_DV_DUYET', name: 'Trưởng đơn vị duyệt', type: 'APPROVAL', approver: 'DEPARTMENT_MANAGER', slaHours: 24 },
      {
        code: 'CNTT_THUC_HIEN',
        name: 'Phòng Công nghệ thông tin cấp thiết bị',
        type: 'TASK',
        approver: 'DEPARTMENT_POOL',
        departmentCode: 'CNTT',
        rule: 'LOAD_BALANCING',
        slaHours: 72,
      },
    ],
  },
  {
    code: 'QT_TAMUNG',
    name: 'Đề nghị tạm ứng',
    description: 'Tạm ứng trên 20 triệu cần Ban Giám đốc duyệt; Phòng Kế toán chi tiền.',
    status: 'PUBLISHED',
    steps: [
      { code: 'TRUONG_DV_DUYET', name: 'Trưởng đơn vị duyệt', type: 'APPROVAL', approver: 'DEPARTMENT_MANAGER', slaHours: 24 },
      { code: 'KTT_DUYET', name: 'Kế toán trưởng duyệt', type: 'APPROVAL', approver: 'SPECIFIC_USER', username: 'ketoan.truong', slaHours: 24 },
      {
        code: 'BGD_DUYET',
        name: 'Ban Giám đốc duyệt',
        type: 'APPROVAL',
        approver: 'RANK_THRESHOLD',
        rankLevel: 2,
        rule: 'MANUAL',
        slaHours: 48,
        conditions: [{ field: 'so_tien', operator: 'GT', value: '20000000' }],
      },
      { code: 'KT_CHI_TIEN', name: 'Kế toán chi tiền', type: 'TASK', approver: 'DEPARTMENT_POOL', departmentCode: 'KT', rule: 'ROUND_ROBIN', slaHours: 48 },
    ],
  },
  {
    code: 'QT_HOTROKT',
    name: 'Yêu cầu hỗ trợ kỹ thuật',
    description: 'Đội hỗ trợ nhận việc từ hàng đợi chung; sự cố nghiêm trọng cần trưởng bộ phận nghiệm thu.',
    status: 'PUBLISHED',
    steps: [
      {
        code: 'HOTRO_TIEP_NHAN',
        name: 'Đội hỗ trợ tiếp nhận',
        type: 'TASK',
        approver: 'DEPARTMENT_POOL',
        departmentCode: 'HTKT',
        rule: 'QUEUE',
        slaHours: 8,
      },
      {
        code: 'TRUONG_BP_NGHIEM_THU',
        name: 'Trưởng bộ phận nghiệm thu',
        type: 'APPROVAL',
        approver: 'DEPARTMENT_MANAGER',
        slaHours: 24,
        conditions: [{ field: 'muc_do', operator: 'EQ', value: 'Nghiêm trọng' }],
      },
    ],
  },
  {
    code: 'QT_MUASAM',
    name: 'Đề xuất mua sắm',
    description: 'Bản nháp đang soạn — bước Kế toán chưa chọn luật chọn.',
    status: 'DRAFT',
    steps: [
      { code: 'TRUONG_DV_DUYET', name: 'Trưởng đơn vị duyệt', type: 'APPROVAL', approver: 'DEPARTMENT_MANAGER', slaHours: 24 },
      { code: 'KT_KIEM_TRA', name: 'Kế toán kiểm tra báo giá', type: 'TASK', approver: 'DEPARTMENT_POOL', departmentCode: 'KT' },
    ],
  },
  {
    code: 'QT_CONGTAC_CU',
    name: 'Duyệt công tác (bản cũ)',
    description: 'Đã thay bằng quy trình mới, giữ lại để tra cứu.',
    status: 'ARCHIVED',
    steps: [{ code: 'TRUONG_DV_DUYET', name: 'Trưởng đơn vị duyệt', type: 'APPROVAL', approver: 'DEPARTMENT_MANAGER', slaHours: 24 }],
  },
];

/** Tra khoá theo một danh sách có mã; không thấy là seed hỏng — báo rõ cái gì thiếu. */
function idOf<T extends { id: number }>(items: T[], matches: (item: T) => boolean, what: string): number {
  const found = items.find(matches);
  if (!found) throw new Error(`Seed quy trình hỏng: không tìm thấy ${what}`);
  return found.id;
}

/** Thêm một quy trình kèm các bước và điều kiện; trả về bản ghi quy trình. */
export function addWorkflow(db: TenantDb, seed: WorkflowSeed, adminId: number): MockWorkflow {
  db.seq.workflow += 1;
  const workflow: MockWorkflow = {
    id: db.seq.workflow,
    workflowCode: seed.code,
    workflowName: seed.name,
    description: seed.description,
    status: seed.status,
    createdBy: adminId,
    createdAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
  };
  db.workflows.push(workflow);

  seed.steps.forEach((step, index) => {
    db.seq.workflowStep += 1;
    const stepId = db.seq.workflowStep;
    db.workflowSteps.push({
      id: stepId,
      workflowId: workflow.id,
      stepOrder: index + 1,
      stepCode: step.code,
      stepName: step.name,
      stepType: step.type,
      approverType: step.approver,
      approverRankLevel: step.rankLevel ?? null,
      approverUserId: step.username ? idOf(db.users, (user) => user.username === step.username, `người ${step.username}`) : null,
      approverRoleId: step.roleCode ? idOf(db.roles, (role) => role.code === step.roleCode, `vai trò ${step.roleCode}`) : null,
      handlingDepartmentId: step.departmentCode
        ? idOf(db.departments, (department) => department.code === step.departmentCode, `đơn vị ${step.departmentCode}`)
        : null,
      assignmentRuleType: step.rule ?? null,
      lastAssignedUserId: null,
      fallbackUserId: null,
      slaHours: step.slaHours ?? null,
    });
    (step.conditions ?? []).forEach((condition, conditionIndex) => {
      db.seq.condition += 1;
      db.stepConditions.push({
        id: db.seq.condition,
        stepId,
        fieldKey: condition.field,
        operator: condition.operator,
        value: condition.value,
        logicOperator: conditionIndex === 0 ? null : 'AND',
        orderIndex: conditionIndex + 1,
      });
    });
  });
  return workflow;
}

/** Thêm toàn bộ quy trình mẫu vào vùng dữ liệu của BC Phong. */
export function seedWorkflows(db: TenantDb): void {
  const adminId = idOf(db.users, (user) => user.username === 'admin', 'tài khoản quản trị');
  WORKFLOWS.forEach((seed) => addWorkflow(db, seed, adminId));
}
