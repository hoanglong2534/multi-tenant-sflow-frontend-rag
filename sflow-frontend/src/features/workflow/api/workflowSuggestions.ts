/**
 * Nút "Dùng quy trình gợi ý" trên danh sách quy trình trống: tạo sẵn bốn quy trình mẫu (nghỉ phép, cấp thiết bị, tạm ứng,
 * hỗ trợ kỹ thuật) ở trạng thái nháp bằng chính các lời gọi tạo quy trình, thêm bước, đặt luật chọn. Bộ phận và vai trò dò
 * theo tên trong doanh nghiệp; không thấy thì bỏ bước đó và báo lại. Bước "người cụ thể" giao tạm cho người đang thao tác.
 * Chưa kèm điều kiện áp dụng vì điều kiện cần mẫu đơn đã gán quy trình.
 */
import type { TFunction } from 'i18next';

import { isAppError } from '@/lib/api/envelope';
import { orgDirectoryApi } from '@/lib/directory/orgDirectoryApi';
import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';
import { useSessionStore } from '@/lib/store/sessionStore';
import type { ApproverType, AssignmentRuleType, StepType } from '@/types/enums';
import type { DirectoryDepartment, DirectoryRole } from '@/types/directory';
import { normalizeText } from '@/utils/text/search';

import type { StepInput } from '../types/workflow';

import { workflowApi } from './workflowApi';

/** Người, vai trò, bộ phận một bước mẫu cần — dò theo tên trong doanh nghiệp. */
type StepTarget = { kind: 'none' } | { kind: 'currentUser' } | { kind: 'role'; nameKey: string } | { kind: 'department'; nameKey: string };

/** Một bước mẫu. */
interface SuggestedStep {
  /** Mã bước. */
  code: string;
  /** Loại bước. */
  type: StepType;
  /** Cách xác định người xử lý. */
  approver: ApproverType;
  /** Ngưỡng bậc khi theo cấp bậc. */
  rankLevel?: number;
  /** Người, vai trò hoặc bộ phận cần dò. */
  target: StepTarget;
  /** Luật chọn khi có thể nhiều người. */
  rule?: AssignmentRuleType;
  /** Thời hạn, giờ. */
  slaHours: number;
}

/** Một quy trình mẫu; tên quy trình và tên bước lấy từ bản dịch theo mã. */
interface SuggestedWorkflow {
  /** Mã quy trình. */
  code: string;
  /** Các bước theo thứ tự. */
  steps: SuggestedStep[];
}

const MANAGER_STEP: SuggestedStep = { code: 'TRUONG_DV_DUYET', type: 'APPROVAL', approver: 'DEPARTMENT_MANAGER', target: { kind: 'none' }, slaHours: 24 };

/** Bốn quy trình mẫu — cùng nhau dùng đủ năm cách xác định người xử lý và bốn luật chọn. */
const SUGGESTED_WORKFLOWS: SuggestedWorkflow[] = [
  {
    code: 'QT_NGHIPHEP',
    steps: [
      MANAGER_STEP,
      { code: 'BGD_DUYET', type: 'APPROVAL', approver: 'RANK_THRESHOLD', rankLevel: 2, target: { kind: 'none' }, rule: 'ROUND_ROBIN', slaHours: 48 },
      { code: 'NHANSU_LUU', type: 'TASK', approver: 'SPECIFIC_ROLE', target: { kind: 'role', nameKey: 'hr' }, rule: 'LOAD_BALANCING', slaHours: 72 },
    ],
  },
  {
    code: 'QT_CAPTHIETBI',
    steps: [
      MANAGER_STEP,
      { code: 'CNTT_THUC_HIEN', type: 'TASK', approver: 'DEPARTMENT_POOL', target: { kind: 'department', nameKey: 'it' }, rule: 'LOAD_BALANCING', slaHours: 72 },
    ],
  },
  {
    code: 'QT_TAMUNG',
    steps: [
      MANAGER_STEP,
      { code: 'KTT_DUYET', type: 'APPROVAL', approver: 'SPECIFIC_USER', target: { kind: 'currentUser' }, slaHours: 24 },
      { code: 'BGD_DUYET', type: 'APPROVAL', approver: 'RANK_THRESHOLD', rankLevel: 2, target: { kind: 'none' }, rule: 'MANUAL', slaHours: 48 },
      { code: 'KT_CHI_TIEN', type: 'TASK', approver: 'DEPARTMENT_POOL', target: { kind: 'department', nameKey: 'accounting' }, rule: 'ROUND_ROBIN', slaHours: 48 },
    ],
  },
  {
    code: 'QT_HOTROKT',
    steps: [
      { code: 'HOTRO_TIEP_NHAN', type: 'TASK', approver: 'DEPARTMENT_POOL', target: { kind: 'department', nameKey: 'support' }, rule: 'QUEUE', slaHours: 8 },
      { ...MANAGER_STEP, code: 'TRUONG_BP_NGHIEM_THU' },
    ],
  },
];

/** Kết quả tạo quy trình gợi ý. */
export interface SuggestionResult {
  /** Số quy trình đã tạo. */
  created: number;
  /** Tên các bước không tạo được vì doanh nghiệp chưa có bộ phận, vai trò tương ứng (kèm tên thứ còn thiếu). */
  skippedSteps: string[];
  /** Tên các quy trình không tạo được vì đã có mã trùng. */
  skippedWorkflows: string[];
}

/** Duỗi cây đơn vị thành danh sách phẳng. */
function flatten(tree: DirectoryDepartment[]): DirectoryDepartment[] {
  return tree.flatMap((node) => [node, ...flatten(node.children)]);
}

/** Tìm thứ có tên chứa từ khoá (không phân biệt hoa thường, dấu). */
function findByName<T>(items: T[], nameOf: (item: T) => string, keyword: string): T | undefined {
  const wanted = normalizeText(keyword);
  return items.find((item) => normalizeText(nameOf(item)).includes(wanted));
}

/** Danh mục tổ chức cần để dò người xử lý. */
interface Directory {
  /** Cây đơn vị của doanh nghiệp. */
  departments: DirectoryDepartment[];
  /** Các vai trò của doanh nghiệp. */
  roles: DirectoryRole[];
  /** Người đang thao tác — nhận tạm bước *một người cụ thể*. */
  currentUserId: number | null;
}

/**
 * Dựng thân bước từ bước mẫu; trả `null` khi doanh nghiệp chưa có bộ phận, vai trò cần — kèm tên thứ còn thiếu.
 * @returns `input` để gửi lên, hoặc `missing` = tên thứ còn thiếu.
 */
function buildStepInput(step: SuggestedStep, name: string, directory: Directory, t: TFunction): { input: StepInput } | { missing: string } {
  const input: StepInput = {
    stepName: name,
    stepCode: step.code,
    stepType: step.type,
    approverType: step.approver,
    approverRankLevel: step.rankLevel ?? null,
    approverUserId: null,
    approverRoleId: null,
    handlingDepartmentId: null,
    fallbackUserId: null,
    slaHours: step.slaHours,
  };
  const { target } = step;
  if (target.kind === 'currentUser') {
    if (directory.currentUserId === null) return { missing: t('e_workflow:suggestions.someone') };
    input.approverUserId = directory.currentUserId;
  }
  if (target.kind === 'role') {
    const roleName = t(`e_workflow:suggestions.lookup.${target.nameKey}`);
    const role = findByName(directory.roles, (item) => item.roleName, roleName);
    if (!role) return { missing: t('e_workflow:suggestions.missingRole', { name: roleName }) };
    input.approverRoleId = role.id;
  }
  if (target.kind === 'department') {
    const departmentName = t(`e_workflow:suggestions.lookup.${target.nameKey}`);
    const department = findByName(directory.departments, (item) => item.deptName, departmentName);
    if (!department) return { missing: t('e_workflow:suggestions.missingDepartment', { name: departmentName }) };
    input.handlingDepartmentId = department.id;
  }
  return { input };
}

/** Tạo một quy trình mẫu; bước thiếu bộ phận, vai trò thì bỏ qua và ghi vào `skippedSteps`. */
async function createOne(suggestion: SuggestedWorkflow, directory: Directory, t: TFunction, result: SuggestionResult): Promise<void> {
  const workflowName = t(`e_workflow:suggestions.${suggestion.code}.name`);
  let workflowId: number;
  try {
    const created = await workflowApi.createWorkflow({
      workflowCode: suggestion.code,
      workflowName,
      description: t(`e_workflow:suggestions.${suggestion.code}.description`),
    });
    workflowId = created.id;
  } catch (error) {
    // Mã đã có trong doanh nghiệp (ví dụ một quy trình đã lưu trữ) — bỏ qua quy trình này, báo lại; lỗi khác thì dừng hẳn
    if (!isAppError(error) || error.code !== 'MSG-61') throw error;
    result.skippedWorkflows.push(workflowName);
    return;
  }
  result.created += 1;
  for (const step of suggestion.steps) {
    const stepName = t(`e_workflow:suggestions.${suggestion.code}.steps.${step.code}`);
    const built = buildStepInput(step, stepName, directory, t);
    if ('missing' in built) {
      result.skippedSteps.push(t('e_workflow:suggestions.skippedStep', { workflow: workflowName, step: stepName, missing: built.missing }));
      continue;
    }
    const saved = await workflowApi.createStep(workflowId, built.input);
    if (step.rule) await workflowApi.setAssignmentRule(workflowId, saved.id, step.rule);
  }
}

/** Tạo bốn quy trình mẫu dạng nháp; trả số đã tạo và những gì phải bỏ qua. */
export function useCreateSuggestedWorkflows(t: TFunction) {
  const currentUserId = useSessionStore((state) => state.user?.id ?? null);
  return useAppMutation({
    mutationFn: async (): Promise<SuggestionResult> => {
      const [departments, roles] = await Promise.all([orgDirectoryApi.getDepartmentTree(), orgDirectoryApi.listRoles()]);
      const directory: Directory = { departments: flatten(departments), roles, currentUserId };
      const result: SuggestionResult = { created: 0, skippedSteps: [], skippedWorkflows: [] };
      for (const suggestion of SUGGESTED_WORKFLOWS) {
        await createOne(suggestion, directory, t, result);
      }
      return result;
    },
    invalidate: [queryKeys.workflows.all],
  });
}
