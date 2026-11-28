/**
 * Tab Mức sử dụng của chi tiết doanh nghiệp: chọn tháng (mặc định tháng hiện tại), bảy thanh "đang dùng / hạn mức" — cảnh báo
 * từ 90 %, báo vượt khi quá 100 %. Hạn mức 0 ở trợ lý ảo, số đoạn tri thức → "Gói không bao gồm mô-đun trợ lý ảo". Số đoạn tri
 * thức chỉ là con số đếm — quản trị viên nền tảng không xem được nội dung tài liệu. Tháng chưa có số liệu → câu rỗng riêng.
 */
import { DatePicker, Empty, Flex, Skeleton, theme, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { QueryStateView } from '@/components/feedback/QueryStateView';
import { UsageBar } from '@/components/status/UsageBar';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatDateTime } from '@/utils/format/dateTime';
import { formatQuotaValue } from '@/utils/format/quota';

import { useTenantUsage } from '../api/platformQueries';
import { QUOTA_KEYS } from '../types/package';

import { AI_QUOTA_KEYS } from './quotaFormat';

/** Bề rộng tối đa của cột thanh mức dùng — thanh quá dài khó so sánh bằng mắt. */
const BARS_MAX_WIDTH = 640;

/** Tab Mức sử dụng của chi tiết doanh nghiệp. */
export function TenantUsageTab({ tenantId }: { tenantId: number }) {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const language = currentLanguage();
  const [month, setMonth] = useState<Dayjs>(dayjs());
  const usage = useTenantUsage(tenantId, month.format('YYYY-MM'));
  const metrics = usage.data?.metrics;
  const unlimited = t('quota.unlimited');

  return (
    <Flex vertical gap={token.margin}>
      <Flex align="center" gap={token.marginSM} wrap>
        <label htmlFor="usage-month">{t('detail.usage.month')}</label>
        <DatePicker
          id="usage-month"
          picker="month"
          format="MM/YYYY"
          allowClear={false}
          value={month}
          disabledDate={(current) => current.isAfter(dayjs(), 'month')}
          onChange={(value) => setMonth(value ?? dayjs())}
        />
        {usage.data?.updatedAt ? (
          <Typography.Text type="secondary">{t('detail.usage.updatedAt', { at: formatDateTime(usage.data.updatedAt) })}</Typography.Text>
        ) : null}
      </Flex>
      <QueryStateView isLoading={usage.isLoading} error={usage.error} onRetry={() => void usage.refetch()}>
        {usage.isFetching && !metrics ? <Skeleton active /> : null}
        {!usage.isFetching && !metrics ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('detail.usage.empty')} /> : null}
        {metrics ? (
          <Flex vertical gap={token.margin} style={{ maxWidth: BARS_MAX_WIDTH }}>
            {QUOTA_KEYS.map((key) => {
              const metric = metrics[key];
              return (
                <UsageBar
                  key={key}
                  label={t(`quota.label.${key}`)}
                  usedText={formatQuotaValue(key, metric.used, language, unlimited)}
                  limitText={metric.limit === null ? null : formatQuotaValue(key, metric.limit, language, unlimited)}
                  percent={metric.percent}
                  unlimitedText={unlimited}
                  isZeroLimit={metric.limit === 0}
                  zeroLimitText={AI_QUOTA_KEYS.includes(key) ? t('detail.usage.noAi') : undefined}
                  overText={t('detail.usage.over')}
                />
              );
            })}
          </Flex>
        ) : null}
      </QueryStateView>
    </Flex>
  );
}
