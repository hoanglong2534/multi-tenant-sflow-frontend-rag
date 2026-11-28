/**
 * Câu báo của bảy mục kiểm trước khi xuất bản, theo ngôn ngữ giao diện: câu "chưa đạt" kèm số bước và câu "đã đạt" ngắn.
 * Dải cảnh báo ở trang các bước, sơ đồ và hộp xuất bản cùng dùng.
 */
import type { TFunction } from 'i18next';

import type { ValidationCheck, WorkflowStep } from '../types/workflow';

/** Mục kiểm vai trò hoặc bộ phận — câu báo tách theo cách xác định người xử lý của bước. */
const ROLE_OR_DEPARTMENT_CHECK = 6;

/** Câu báo một mục chưa đạt. */
export function failText(check: ValidationCheck, steps: WorkflowStep[], t: TFunction): string {
  const params = { n: check.stepOrder ?? '' };
  if (check.no === ROLE_OR_DEPARTMENT_CHECK) {
    const step = steps.find((candidate) => candidate.id === check.stepId);
    const key = step?.approverType === 'SPECIFIC_ROLE' ? 'fail6Role' : 'fail6Department';
    return t(`e_workflow:checks.${key}`, params);
  }
  return t(`e_workflow:checks.fail${check.no}`, params);
}

/** Câu ngắn của một mục đã đạt. */
export function passText(check: ValidationCheck, t: TFunction): string {
  return t(`e_workflow:checks.pass${check.no}`);
}

/** Các mục chưa đạt, theo số mục rồi theo thứ tự bước. */
export function failedChecks(checks: ValidationCheck[]): ValidationCheck[] {
  return checks.filter((check) => !check.passed).sort((a, b) => a.no - b.no || (a.stepOrder ?? 0) - (b.stepOrder ?? 0));
}
