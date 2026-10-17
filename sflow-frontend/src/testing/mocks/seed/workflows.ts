/**
 * Seed quy trình và mẫu đơn mẫu của BC Phong theo bốn quy trình mẫu của tài liệu yêu cầu (nghỉ phép, cấp thiết bị, tạm ứng,
 * hỗ trợ kỹ thuật) — cùng nhau dùng đủ hai loại bước, năm cách xác định người xử lý và bốn luật chọn. Thêm một quy trình nháp
 * còn thiếu luật chọn, chưa mẫu đơn nào gán (để thấy hộp kiểm trước khi xuất bản báo lỗi) và một quy trình đã lưu trữ.
 * Người, vai trò, bộ phận tra theo tên đăng nhập, mã — phải chạy sau khi đã thêm người của BC Phong.
 */
import type { ApproverType, AssignmentRuleType, ConditionOperator, FieldType, StepType, WorkflowStatus } from '@/types/enums';

import type { MockFieldRules, MockWorkflow, TenantDb } from '../model';

/** Mốc tạo của dữ liệu mẫu. */
const SEEDED_AT = '2026-09-02T02:00:00Z';

/** Ràng buộc rỗng — trường không giới hạn gì. */
const NO_RULES: MockFieldRules = { minValue: null, maxValue: null, minLength: null, maxLength: null };

/** Mô tả gọn một trường mẫu đơn khi seed. */
interface FieldSeed {
  key: string;
  label: string;
  type: FieldType;
  options?: string[];
  rules?: Partial<MockFieldRules>;
}

/** Mô tả gọn một mẫu đơn khi seed: mã, tên, loại, mã quy trình gán, các trường. */
interface FormSeed {
  code: string;
  name: string;
  type: 'APPROVAL' | 'SERVICE';
  workflowCode: string;
  fields: FieldSeed[];
}

/** Một vế điều kiện khi seed; các vế nối bằng VÀ. */
interface ConditionSeed {
  field: string;
  operator: ConditionOperator;
  value: string;
}

/** Mô tả gọn một bước khi seed — người, vai trò, bộ phận ghi bằng tên đăng nhập, mã vai trò, mã đơn vị. */
interface StepSeed {
  code: string;
  name: string;
  type: StepType;
  approver: ApproverType;
  rankLevel?: number;
  username?: string;
  roleCode?: string;
  departmentCode?: string;
  rule?: AssignmentRuleType;
  slaHours?: number;
  conditions?: ConditionSeed[];
}

/** Mô tả gọn một quy trình khi seed. */
interface WorkflowSeed {
  code: string;
  name: string;
  description: string;
  status: WorkflowStatus;
  steps: StepSeed[];
}

/** Lý do nghỉ — trường chữ dài dùng chung cho các mẫu đơn. */
const REASON_FIELD: FieldSeed = { key: 'ly_do', label: 'Lý do', type: 'TEXTAREA', rules: { maxLength: 1000 } };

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

const FORMS: FormSeed[] = [
  {
    code: 'NGHIPHEP',
    name: 'Đơn xin nghỉ phép',
    type: 'APPROVAL',
    workflowCode: 'QT_NGHIPHEP',
    fields: [
      { key: 'so_ngay', label: 'Số ngày nghỉ', type: 'NUMBER', rules: { minValue: 1, maxValue: 60 } },
      { key: 'loai_nghi', label: 'Loại nghỉ phép', type: 'SELECT', options: ['Nghỉ phép năm', 'Nghỉ ốm', 'Nghỉ không lương'] },
      { key: 'tu_ngay', label: 'Nghỉ từ ngày', type: 'DATE' },
      REASON_FIELD,
    ],
  },
  {
    code: 'NGHIPHEP_TT',
    name: 'Đơn xin nghỉ của thực tập sinh',
    type: 'APPROVAL',
    workflowCode: 'QT_NGHIPHEP',
    fields: [{ key: 'so_ngay', label: 'Số ngày nghỉ', type: 'NUMBER', rules: { minValue: 1, maxValue: 60 } }, REASON_FIELD],
  },
  {
    code: 'CAPTHIETBI',
    name: 'Yêu cầu cấp thiết bị',
    type: 'SERVICE',
    workflowCode: 'QT_CAPTHIETBI',
    fields: [
      { key: 'loai_thiet_bi', label: 'Loại thiết bị', type: 'SELECT', options: ['Máy tính xách tay', 'Màn hình', 'Chuột, bàn phím'] },
      { key: 'so_luong', label: 'Số lượng', type: 'NUMBER', rules: { minValue: 1, maxValue: 20 } },
      REASON_FIELD,
    ],
  },
  {
    code: 'TAMUNG',
    name: 'Đề nghị tạm ứng',
    type: 'APPROVAL',
    workflowCode: 'QT_TAMUNG',
    fields: [
      { key: 'so_tien', label: 'Số tiền (đồng)', type: 'NUMBER', rules: { minValue: 100_000, maxValue: 500_000_000 } },
      { key: 'muc_dich', label: 'Mục đích', type: 'TEXTAREA', rules: { maxLength: 1000 } },
      { key: 'ngay_can', label: 'Ngày cần tiền', type: 'DATE' },
    ],
  },
  {
    code: 'HOTROKT',
    name: 'Yêu cầu hỗ trợ kỹ thuật',
    type: 'SERVICE',
    workflowCode: 'QT_HOTROKT',
    fields: [
      { key: 'muc_do', label: 'Mức độ', type: 'SELECT', options: ['Thường', 'Nghiêm trọng'] },
      { key: 'mo_ta', label: 'Mô tả sự cố', type: 'TEXTAREA', rules: { maxLength: 2000 } },
      { key: 'can_gap', label: 'Cần xử lý gấp', type: 'CHECKBOX' },
      { key: 'anh_chup', label: 'Ảnh chụp màn hình', type: 'FILE' },
    ],
  },
];

/** Tra khoá theo một danh sách có mã; không thấy là seed hỏng — báo rõ cái gì thiếu. */
function idOf<T extends { id: number }>(items: T[], matches: (item: T) => boolean, what: string): number {
  const found = items.find(matches);
  if (!found) throw new Error(`Seed quy trình hỏng: không tìm thấy ${what}`);
  return found.id;
}

/** Thêm một quy trình kèm các bước và điều kiện; trả về bản ghi quy trình. */
function addWorkflow(db: TenantDb, seed: WorkflowSeed, adminId: number): MockWorkflow {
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

/** Thêm một mẫu đơn (phiên bản 1, đang dùng) kèm các trường. */
function addForm(db: TenantDb, seed: FormSeed): void {
  db.seq.formTemplate += 1;
  const formId = db.seq.formTemplate;
  db.formTemplates.push({
    id: formId,
    formCode: seed.code,
    formName: seed.name,
    formType: seed.type,
    version: 1,
    workflowId: idOf(db.workflows, (workflow) => workflow.workflowCode === seed.workflowCode, `quy trình ${seed.workflowCode}`),
    status: 'PUBLISHED',
  });
  seed.fields.forEach((field, index) => {
    db.seq.formField += 1;
    db.formFields.push({
      id: db.seq.formField,
      formId,
      fieldKey: field.key,
      fieldLabel: field.label,
      fieldType: field.type,
      orderIndex: index + 1,
      options: field.options ?? null,
      rules: { ...NO_RULES, ...field.rules },
    });
  });
}

/** Thêm toàn bộ quy trình và mẫu đơn mẫu vào vùng dữ liệu của BC Phong. */
export function seedWorkflows(db: TenantDb): void {
  const adminId = idOf(db.users, (user) => user.username === 'admin', 'tài khoản quản trị');
  WORKFLOWS.forEach((seed) => addWorkflow(db, seed, adminId));
  FORMS.forEach((seed) => addForm(db, seed));
}
