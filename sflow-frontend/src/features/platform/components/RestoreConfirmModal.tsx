/**
 * Popup xác nhận hai bước trước khi phục hồi dữ liệu doanh nghiệp từ bản sao.
 *
 * Bước 1: nền cảnh báo đỏ — phục hồi GHI ĐÈ TOÀN BỘ dữ liệu hiện tại của doanh nghiệp bằng dữ liệu tại thời điểm sao lưu,
 * mọi thay đổi sau đó mất vĩnh viễn — kèm bảng so sánh số người dùng, đơn, tài liệu của hiện tại và của bản sao.
 * Bước 2: gõ lại khít mã doanh nghiệp + tích hộp *"Tôi đã sao lưu dữ liệu hiện tại trước khi phục hồi."* Nút *Phục hồi* chỉ
 * bật khi đủ cả hai. Thất bại → thông điệp cụ thể ngay trong popup.
 */
import { Alert, Button, Checkbox, Flex, Input, Modal, Table, theme, Typography } from 'antd';
import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { isMsgCode } from '@/config/messages';
import { isAppError } from '@/lib/api/envelope';
import { formatDateTime } from '@/utils/format/dateTime';

import type { DataSummary, RestoreInspection } from '../types/operations';

/** Doanh nghiệp đích của lần phục hồi. */
export interface RestoreTarget {
  /** Mã tenant — người dùng phải gõ lại khít mã này. */
  tenantCode: string;
  /** Tên doanh nghiệp. */
  tenantName: string;
}

/** Props của `RestoreConfirmModal`. */
interface RestoreConfirmModalProps {
  /** Doanh nghiệp đích; `null` = popup đóng. */
  target: RestoreTarget | null;
  /** Thông tin đọc từ tệp bản sao. */
  inspection: RestoreInspection | null;
  /** Đang gửi yêu cầu phục hồi. */
  loading: boolean;
  /** Lỗi của lần gửi gần nhất. */
  error: unknown;
  /** Bấm *Phục hồi* khi đủ hai điều kiện. */
  onConfirm: () => void;
  /** Đóng popup. */
  onCancel: () => void;
}

/** Một dòng của bảng so sánh: một loại số liệu, hiện tại và trong bản sao. */
interface CompareRow {
  /** Khoá dòng. */
  key: keyof DataSummary;
  /** Số liệu hiện tại; `null` khi máy chủ không trả. */
  current: number | null;
  /** Số liệu trong bản sao; `null` khi máy chủ không trả. */
  backup: number | null;
}

const RICH = { b: <strong /> };
/** Chữ hiện ở ô so sánh khi máy chủ không trả số liệu. */
const MISSING_COUNT_TEXT = '—';
/** Ba loại số liệu so sánh, theo thứ tự dòng trong bảng. */
const COMPARE_KEYS = ['users', 'tickets', 'documents'] as const;

/** Đọc một số liệu; máy chủ trả thiếu khối số liệu hoặc trả sai kiểu thì `null` thay vì làm vỡ popup. */
function readCount(summary: DataSummary | null | undefined, key: keyof DataSummary): number | null {
  const value = summary?.[key];
  return typeof value === 'number' ? value : null;
}

/** Dựng các dòng bảng so sánh từ thông tin đọc được của tệp bản sao. */
function toCompareRows(inspection: RestoreInspection | null): CompareRow[] {
  if (!inspection) return [];
  return COMPARE_KEYS.map((key) => ({
    key,
    current: readCount(inspection.currentSummary, key),
    backup: readCount(inspection.fileSummary, key),
  }));
}

/** Hiện một ô số liệu; không có số thì "—". */
function renderCount(value: number | null) {
  return value ?? MISSING_COUNT_TEXT;
}

/** Nội dung bên trong popup — dựng lại mỗi lần mở để hai bước, ô gõ mã, hộp tích về trạng thái đầu. */
function RestoreConfirmBody({ target, inspection, loading, error, onConfirm, onCancel }: RestoreConfirmModalProps & { target: RestoreTarget }) {
  const { t } = useTranslation(['a_platform', 'common']);
  const { token } = theme.useToken();
  const [step, setStep] = useState<1 | 2>(1);
  const [typedCode, setTypedCode] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const canRestore = typedCode === target.tenantCode && acknowledged;
  const appError = isAppError(error) && error.code && isMsgCode(error.code) ? error : null;

  const compareRows = toCompareRows(inspection);

  const footer =
    step === 1 ? (
      <Flex justify="flex-end" gap={token.marginSM}>
        <Button onClick={onCancel}>{t('common:action.cancel')}</Button>
        <Button type="primary" danger onClick={() => setStep(2)}>
          {t('common:action.continue')}
        </Button>
      </Flex>
    ) : (
      <Flex justify="flex-end" gap={token.marginSM}>
        <Button onClick={onCancel} disabled={loading}>
          {t('common:action.cancel')}
        </Button>
        <Button type="primary" danger loading={loading} disabled={!canRestore} onClick={onConfirm}>
          {t('backups.restore')}
        </Button>
      </Flex>
    );

  return (
    <Modal open title={t('backups.confirmTitle')} onCancel={onCancel} footer={footer} maskClosable={!loading} destroyOnHidden>
      <Flex vertical gap={token.margin}>
        <Alert
          type="error"
          showIcon
          message={
            <Trans
              ns="a_platform"
              i18nKey="backups.confirmWarning"
              values={{ ten: target.tenantName, thoiDiem: inspection ? formatDateTime(inspection.backedUpAt) : '' }}
              components={RICH}
            />
          }
        />
        {appError?.code && isMsgCode(appError.code) ? (
          <Alert type="error" showIcon message={<MessageText code={appError.code} params={appError.params} serverMessage={appError.serverMessage} />} />
        ) : null}
        {step === 1 ? (
          <Table<CompareRow>
            rowKey="key"
            size="small"
            pagination={false}
            dataSource={compareRows}
            columns={[
              { key: 'metric', title: t('backups.compare.metric'), render: (_value, row) => t(`backups.compare.${row.key}`) },
              { key: 'current', title: t('backups.compare.current'), render: (_value, row) => renderCount(row.current) },
              { key: 'backup', title: t('backups.compare.backup'), render: (_value, row) => renderCount(row.backup) },
            ]}
          />
        ) : (
          <Flex vertical gap={token.marginSM}>
            <label htmlFor="restore-confirm-code">
              <Trans ns="a_platform" i18nKey="backups.retypeCode" values={{ code: target.tenantCode }} components={RICH} />
            </label>
            <Input
              id="restore-confirm-code"
              autoComplete="off"
              spellCheck={false}
              value={typedCode}
              onChange={(event) => setTypedCode(event.target.value)}
            />
            <Checkbox checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)}>
              {t('backups.acknowledge')}
            </Checkbox>
            {typedCode && typedCode !== target.tenantCode ? (
              <Typography.Text type="danger">{t('backups.codeMismatch')}</Typography.Text>
            ) : null}
          </Flex>
        )}
      </Flex>
    </Modal>
  );
}

/** Popup xác nhận phục hồi. */
export function RestoreConfirmModal(props: RestoreConfirmModalProps) {
  if (!props.target) return null;
  return <RestoreConfirmBody {...props} target={props.target} />;
}
