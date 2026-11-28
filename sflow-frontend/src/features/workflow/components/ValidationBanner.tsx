/**
 * Dải cảnh báo "chưa đủ điều kiện xuất bản" ở đầu trang các bước và trang sơ đồ: liệt kê từng mục kiểm chưa đạt, cập nhật
 * ngay sau mỗi lần sửa (kết quả kiểm được làm mới cùng dữ liệu quy trình). Không có mục nào chưa đạt thì không hiện gì.
 */
import { Alert } from 'antd';
import { useTranslation } from 'react-i18next';

import type { WorkflowStep, WorkflowValidation } from '../types/workflow';
import { failedChecks, failText } from '../utils/checkMessages';

/** Props của `ValidationBanner`. */
interface ValidationBannerProps {
  /** Kết quả kiểm; `undefined` khi chưa có hoặc người xem không được kiểm. */
  validation: WorkflowValidation | undefined;
  /** Các bước — để dựng câu báo theo bước. */
  steps: WorkflowStep[];
  /** Tiêu đề dải, ví dụ "Chưa đủ điều kiện xuất bản". */
  title: string;
}

/** Dải liệt kê các mục kiểm chưa đạt. */
export function ValidationBanner({ validation, steps, title }: ValidationBannerProps) {
  const { t } = useTranslation('e_workflow');
  const failed = validation ? failedChecks(validation.checks) : [];
  if (failed.length === 0) return null;
  return (
    <Alert
      type="warning"
      showIcon
      data-testid="validation-banner"
      message={title}
      description={
        <ul style={{ margin: 0, paddingInlineStart: 20 }}>
          {failed.map((check) => (
            <li key={`${check.no}-${check.stepId ?? 'all'}`}>{failText(check, steps, t)}</li>
          ))}
        </ul>
      }
    />
  );
}
