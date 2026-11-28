/**
 * Dựng các câu tóm tắt một bước theo ngôn ngữ giao diện: ai xử lý (gộp cả cách xác định nhóm và luật chọn), điều kiện áp
 * dụng (ví dụ `so_ngay > 3 VÀ loai_nghi = Nghỉ ốm`), thời hạn. Trang các bước, sơ đồ và hộp kiểm xuất bản cùng dùng.
 */
import type { TFunction } from 'i18next';

import type { ApproverType } from '@/types/enums';

import type { StepCondition, WorkflowStep } from '../types/workflow';

/**
 * Cách xác định này có thể ra nhiều hơn một người không — có thì bắt buộc chọn luật chọn. Trưởng đơn vị và người cụ thể
 * luôn ra đúng một người; ba cách còn lại có thể nhiều khi nhân sự thay đổi, dù hôm nay chỉ có một người thoả.
 */
export function mayResolveMany(approverType: ApproverType): boolean {
  return approverType === 'RANK_THRESHOLD' || approverType === 'SPECIFIC_ROLE' || approverType === 'DEPARTMENT_POOL';
}

/** Câu "ai xử lý" theo chiều xác định nhóm, chưa kèm luật chọn. */
export function approverText(step: WorkflowStep, t: TFunction): string {
  switch (step.approverType) {
    case 'DEPARTMENT_MANAGER':
      return t('e_workflow:summary.manager');
    case 'RANK_THRESHOLD':
      return t('e_workflow:summary.rank', { n: step.approverRankLevel ?? '?' });
    case 'SPECIFIC_USER':
      return step.approverUser ? step.approverUser.name : t('e_workflow:summary.userMissing');
    case 'SPECIFIC_ROLE':
      return step.approverRole ? t('e_workflow:summary.role', { name: step.approverRole.name }) : t('e_workflow:summary.roleMissing');
    case 'DEPARTMENT_POOL':
      return step.handlingDepartment
        ? t('e_workflow:summary.department', { name: step.handlingDepartment.name })
        : t('e_workflow:summary.departmentMissing');
  }
}

/** Câu "ai xử lý" đầy đủ: thêm luật chọn khi nhóm có thể nhiều người, hoặc nhắc chưa chọn luật. */
export function handlerSummary(step: WorkflowStep, t: TFunction): string {
  const who = approverText(step, t);
  if (!mayResolveMany(step.approverType)) return who;
  if (!step.assignmentRuleType) return t('e_workflow:summary.ruleMissing', { who });
  return t('e_workflow:summary.withRule', { who, rule: t(`e_workflow:rule.${step.assignmentRuleType}`) });
}

/** Hiện một giá trị so sánh: hộp kiểm đổi `true`/`false` thành "có"/"không", còn lại giữ nguyên. */
function displayValue(condition: StepCondition, t: TFunction): string {
  if (condition.value === 'true') return t('e_workflow:summary.yes');
  if (condition.value === 'false') return t('e_workflow:summary.no');
  return condition.value;
}

/** Câu điều kiện dạng đọc được, ví dụ `so_ngay > 3 VÀ loai_nghi = Nghỉ ốm`; không có điều kiện → "(luôn áp dụng)". */
export function conditionSummary(conditions: StepCondition[], t: TFunction): string {
  if (conditions.length === 0) return t('e_workflow:summary.always');
  return conditions
    .map((condition, index) => {
      const clause = `${condition.fieldKey} ${t(`e_workflow:operatorSymbol.${condition.operator}`)} ${displayValue(condition, t)}`;
      if (index === 0) return clause;
      return `${t(`e_workflow:logic.${condition.logicOperator ?? 'AND'}`)} ${clause}`;
    })
    .join(' ');
}

/** Câu thời hạn: "24 giờ" hoặc "không đặt hạn". */
export function slaSummary(slaHours: number | null, t: TFunction): string {
  return slaHours === null ? t('e_workflow:summary.noSla') : t('e_workflow:summary.sla', { n: slaHours });
}
