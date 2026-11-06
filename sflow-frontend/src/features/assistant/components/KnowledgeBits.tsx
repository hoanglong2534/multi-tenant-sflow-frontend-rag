/**
 * Các mẩu hiển thị nhỏ của kho tri thức, dùng ở bảng tài liệu, trang chi tiết và trang tải lên: nhãn trạng thái kèm giai
 * đoạn và lần thử, nhãn phạm vi được đọc, câu lỗi theo loại lỗi, dải cảnh báo hạn mức sắp chạm.
 */
import { Alert, Flex, Tag, theme, Typography } from 'antd';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { StatusTag } from '@/components/status/StatusTag';
import { DOC_STATUS_TONE } from '@/components/status/statusTones';
import { currentLanguage } from '@/lib/i18n/i18n';
import type { DocStatus } from '@/types/enums';
import { formatDateTime } from '@/utils/format/dateTime';
import { formatNumber } from '@/utils/format/number';

import type { KnowledgeFailure, KnowledgeProgress, KnowledgeScope } from '../types/knowledge';
import { failureMessageCode, isBusyStatus } from '../utils/knowledgeStatus';
import type { UsageWarning } from '../utils/usageWarnings';

/** Lần thử từ lần này trở đi mới hiện "lần thử k/3". */
const SHOW_ATTEMPT_FROM = 2;

/** Tên phạm vi được đọc, ví dụ "Toàn doanh nghiệp", "Khối Sản xuất (gồm đơn vị con)", "Vai trò Quản lý". */
function scopeText(t: TFunction, scope: KnowledgeScope): string {
  if (scope.scopeType === 'DEPARTMENT') {
    return scope.department ? t('i_assistant:scope.departmentName', { name: scope.department.name }) : t('i_assistant:scope.removed');
  }
  if (scope.scopeType === 'ROLE') {
    return scope.role ? t('i_assistant:scope.roleName', { name: scope.role.name }) : t('i_assistant:scope.removed');
  }
  return t('i_assistant:scope.ALL');
}

/** Nhãn phạm vi được đọc. */
export function ScopeTag({ scope }: { scope: KnowledgeScope }) {
  const { t } = useTranslation('i_assistant');
  return <Tag style={{ marginInlineEnd: 0, whiteSpace: 'normal' }}>{scopeText(t, scope)}</Tag>;
}

/** Props của `DocumentStatus`. */
interface DocumentStatusProps {
  /** Trạng thái xử lý. */
  status: DocStatus;
  /** Tiến trình đánh chỉ mục. */
  progress: KnowledgeProgress;
}

/** Nhãn trạng thái tài liệu, kèm giai đoạn đang chạy, lần thử (từ lần thứ 2) và giờ tự thử lại khi đang xử lý. */
export function DocumentStatus({ status, progress }: DocumentStatusProps) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const isRunning = isBusyStatus(status);
  const showAttempt = isRunning && progress.attempt >= SHOW_ATTEMPT_FROM;
  return (
    <Flex vertical gap={token.marginXXS} align="flex-start">
      <StatusTag tone={DOC_STATUS_TONE[status]}>{t(`status.${status}`)}</StatusTag>
      {isRunning && progress.stage ? (
        <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
          {t(`stage.${progress.stage}`)}
        </Typography.Text>
      ) : null}
      {showAttempt ? (
        <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
          {t('progress.attempt', { attempt: progress.attempt, max: progress.maxAttempts })}
          {progress.nextRetryAt ? ` · ${t('progress.retryAt', { time: formatDateTime(progress.nextRetryAt) })}` : null}
        </Typography.Text>
      ) : null}
    </Flex>
  );
}

/** Câu báo lỗi của tài liệu theo loại lỗi; lỗi hết lượt thử thì điền lý do bằng lời. */
export function FailureText({ failure }: { failure: KnowledgeFailure }) {
  const { t } = useTranslation('i_assistant');
  const params = failure.reason === 'RETRY_EXHAUSTED' ? { ...failure.params, lyDoBangNgonNguNghiepVu: t('runReason.SERVICE_BUSY') } : failure.params;
  const code = failureMessageCode(failure);
  if (code === null) return <>{t('failureFull.UNREADABLE', { tenTep: failure.params.tenTep ?? '' })}</>;
  return <MessageText code={code} params={params} />;
}

/** Props của `UsageWarningBanners`. */
interface UsageWarningBannersProps {
  /** Các hạn mức đã dùng từ 90 % trở lên. */
  warnings: UsageWarning[];
  /** Tên gói dịch vụ. */
  packageName: string;
  /** Liên kết kèm dải; `null` khi người xem không mở được trang đích. */
  link: { to: string; label: string } | null;
}

/** Mỗi hạn mức sắp chạm một dải cảnh báo: đã dùng bao nhiêu phần trăm và điều gì xảy ra khi đạt 100 %. */
export function UsageWarningBanners({ warnings, packageName, link }: UsageWarningBannersProps) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const language = currentLanguage();
  if (warnings.length === 0) return null;
  return (
    <Flex vertical gap={token.marginSM}>
      {warnings.map((warning) => (
        <Alert
          key={warning.metric}
          type="warning"
          showIcon
          data-testid={`usage-warning-${warning.metric}`}
          message={
            <MessageText
              code="MSG-134"
              params={{
                phanTram: warning.percent,
                tenChiSo: t(`warning.metric.${warning.metric}`),
                tenGoi: packageName,
                hienTai: formatNumber(warning.used, language),
                hanMuc: formatNumber(warning.limit, language),
                hauQua: t(`warning.consequence.${warning.metric}`),
              }}
            />
          }
          action={link ? <TransitionLink to={link.to}>{link.label}</TransitionLink> : null}
        />
      ))}
    </Flex>
  );
}
