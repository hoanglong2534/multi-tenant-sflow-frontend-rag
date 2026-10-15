/**
 * Ô "Trạng thái lần chạy" của trang Nâng cấp cấu trúc dữ liệu: chưa chạy · chờ · đang chạy · xong kèm *trước → sau* và thời
 * gian · lỗi kèm kịch bản lỗi và khối gập chứa thông điệp đầy đủ. Mỗi dòng một chỉ báo riêng — không dùng thanh tiến trình
 * chung, vì người dùng cần biết đang ở doanh nghiệp nào.
 */
import { Button, Collapse, Flex, Spin, theme, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { StatusTag } from '@/components/status/StatusTag';
import { SCHEMA_UPGRADE_STATUS_TONE } from '@/components/status/statusTones';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatNumber } from '@/utils/format/number';

import type { SchemaUpgradeRow } from '../types/operations';

const MS_PER_SECOND = 1_000;
/** Bề rộng tối đa của khối thông điệp lỗi — câu dài khó đọc khi trải hết cột. */
const ERROR_TEXT_MAX_WIDTH = 420;

/** Props của `UpgradeResultCell`. */
interface UpgradeResultCellProps {
  /** Dòng kết quả gần nhất của tenant; `null` khi chưa có. */
  run: SchemaUpgradeRow | null;
  /** `true` khi tenant đã được gửi đi chạy nhưng máy chủ chưa bắt đầu tới — hiện "Chờ". */
  queued: boolean;
  /** Bấm "Chạy lại" trên dòng lỗi; bỏ trống thì không hiện nút. */
  onRetry?: () => void;
  /** Khoá nút "Chạy lại" khi đang có lần chạy khác. */
  retryDisabled: boolean;
}

/** Ô kết quả nâng cấp của một tenant. */
export function UpgradeResultCell({ run, queued, onRetry, retryDisabled }: UpgradeResultCellProps) {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();

  if (queued) {
    return <StatusTag tone="neutral">{t('upgrades.result.queued')}</StatusTag>;
  }
  if (!run) {
    return <Typography.Text type="secondary">{t('upgrades.result.never')}</Typography.Text>;
  }
  if (run.status === 'RUNNING') {
    return (
      <Flex align="center" gap={token.marginXS}>
        <Spin size="small" />
        <StatusTag tone={SCHEMA_UPGRADE_STATUS_TONE.RUNNING}>{t('upgrades.result.running')}</StatusTag>
      </Flex>
    );
  }

  const seconds = formatNumber((run.durationMs ?? 0) / MS_PER_SECOND, currentLanguage(), 1);
  if (run.status === 'SUCCESS') {
    return (
      <StatusTag tone={SCHEMA_UPGRADE_STATUS_TONE.SUCCESS}>
        {t('upgrades.result.success', { from: run.fromVersion ?? '—', to: run.toVersion ?? run.targetVersion, seconds })}
      </StatusTag>
    );
  }

  return (
    <Flex vertical gap={token.marginXXS} align="flex-start" data-upgrade-failed="true">
      <StatusTag tone={SCHEMA_UPGRADE_STATUS_TONE.FAILED}>
        {t('upgrades.result.failed', { script: run.failedScript ?? t('upgrades.result.noScript') })}
      </StatusTag>
      <Collapse
        ghost
        size="small"
        items={[
          {
            key: 'detail',
            label: t('upgrades.errorDetail'),
            children: (
              <Typography.Paragraph style={{ marginBottom: 0, maxWidth: ERROR_TEXT_MAX_WIDTH }}>
                {run.errorMessage}
                <br />
                <Typography.Text type="secondary">{t('upgrades.keptVersion', { version: run.fromVersion ?? '—' })}</Typography.Text>
              </Typography.Paragraph>
            ),
          },
        ]}
      />
      {onRetry ? (
        <Button size="small" danger disabled={retryDisabled} onClick={onRetry}>
          {t('upgrades.retry')}
        </Button>
      ) : null}
    </Flex>
  );
}
