/**
 * Ô kép *đã dùng/hạn mức* kèm phần trăm của bảng giám sát tài nguyên: dưới 90 % bình thường · từ 90 % cảnh báo 🟠 ·
 * trên 100 % vượt 🔴 — cùng ngưỡng với thanh `UsageBar` ở chi tiết doanh nghiệp. Hạn mức 0 hiện `—` (gói không có mô-đun đó).
 */
import { Flex, theme, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { USAGE_WARNING_PERCENT } from '@/components/status/UsageBar';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatQuotaValue } from '@/utils/format/quota';

import type { QuotaKey } from '../types/package';
import type { UsageMetric } from '../types/tenant';


const FULL_PERCENT = 100;

/** Props của `UsageCell`. */
interface UsageCellProps {
  /** Hạn mức đang hiện — để định dạng dung lượng kèm "GB". */
  quotaKey: QuotaKey;
  /** Cặp hạn mức / đã dùng / phần trăm. */
  metric: UsageMetric;
}

/** Một ô hạn mức trong bảng giám sát. */
export function UsageCell({ quotaKey, metric }: UsageCellProps) {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  if (metric.limit === 0) {
    return (
      <Typography.Text type="secondary" aria-label={t('monitoring.notIncluded')}>
        —
      </Typography.Text>
    );
  }
  const language = currentLanguage();
  const unlimited = t('quota.unlimited');
  const usedText = formatQuotaValue(quotaKey, metric.used, language, unlimited);
  const limitText = metric.limit === null ? '∞' : formatQuotaValue(quotaKey, metric.limit, language, unlimited);
  const isOver = metric.percent !== null && metric.percent > FULL_PERCENT;
  const isNear = metric.percent !== null && metric.percent >= USAGE_WARNING_PERCENT;

  let percentType: 'danger' | 'warning' | 'secondary' = 'secondary';
  let marker = '';
  // Mức của ô để kiểm thử, công cụ trợ năng đọc được: ok · near · over
  let level = 'ok';
  if (isOver) {
    percentType = 'danger';
    marker = '🔴 ';
    level = 'over';
  } else if (isNear) {
    percentType = 'warning';
    marker = '🟠 ';
    level = 'near';
  }

  return (
    <Flex vertical style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }} data-usage-level={level}>
      <span>
        {usedText}/{limitText}
      </span>
      {metric.percent !== null ? (
        <Typography.Text type={percentType} strong={isOver || isNear} style={{ fontSize: token.fontSizeSM }}>
          {marker}
          {metric.percent}%
        </Typography.Text>
      ) : null}
    </Flex>
  );
}
