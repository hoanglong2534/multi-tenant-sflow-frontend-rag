/**
 * SCR-16-M1 · Cảnh báo hiện trạng vượt hạn mức gói mới · FR-04 · BR-08 · EP-03-22
 * Mở từ SCR-16 khi gói định chuyển có hạn mức thấp hơn mức đang dùng: bảng *Hạn mức · Đang dùng · Gói mới cho phép* cho từng
 * hạn mức bị vượt, kèm lời giải thích hệ quả (không thêm được mới cho tới khi giảm xuống; dữ liệu hiện có không bị xoá).
 * Phải tích *Tôi hiểu và vẫn muốn đổi gói* mới bấm được *Vẫn đổi gói*; *Chọn gói khác* đóng popup, bỏ gói vừa chọn.
 */
import { Button, Checkbox, Flex, Modal, Table, theme, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { currentLanguage } from '@/lib/i18n/i18n';

import type { ExceededQuota } from '../types/tenant';

import { formatQuotaValue } from './quotaFormat';

/** Props của `PackageOverLimitModal`. */
interface PackageOverLimitModalProps {
  /** Đang mở. */
  open: boolean;
  /** Tên gói định chuyển. */
  packageName: string;
  /** Các hạn mức bị vượt. */
  exceeded: ExceededQuota[];
  /** Bấm *Vẫn đổi gói* (đã tích xác nhận). */
  onConfirm: () => void;
  /** Bấm *Chọn gói khác* hoặc đóng. */
  onChooseAnother: () => void;
}

/** Popup cảnh báo đổi sang gói có hạn mức thấp hơn mức đang dùng. */
export function PackageOverLimitModal({ open, packageName, exceeded, onConfirm, onChooseAnother }: PackageOverLimitModalProps) {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const language = currentLanguage();
  const [understood, setUnderstood] = useState(false);

  useEffect(() => {
    if (open) setUnderstood(false);
  }, [open]);

  return (
    <Modal
      open={open}
      title={t('overLimit.title', { ten: packageName })}
      onCancel={onChooseAnother}
      destroyOnHidden
      footer={
        <Flex justify="flex-end" gap={token.marginSM}>
          <Button onClick={onChooseAnother}>{t('overLimit.chooseAnother')}</Button>
          <Button type="primary" danger disabled={!understood} onClick={onConfirm}>
            {t('overLimit.confirm')}
          </Button>
        </Flex>
      }
    >
      <Flex vertical gap={token.margin}>
        <Table<ExceededQuota>
          size="small"
          pagination={false}
          rowKey="limit"
          dataSource={exceeded}
          columns={[
            { key: 'limit', title: t('overLimit.column.quota'), render: (_value, row) => t(`quota.label.${row.limit}`) },
            { key: 'used', title: t('overLimit.column.used'), render: (_value, row) => formatQuotaValue(row.limit, row.used, language, '') },
            {
              key: 'new',
              title: t('overLimit.column.allowed'),
              render: (_value, row) => {
                const over = formatQuotaValue(row.limit, row.used - row.newLimit, language, '');
                return `${formatQuotaValue(row.limit, row.newLimit, language, '')} → ${t('overLimit.over', { n: over })}`;
              },
            },
          ]}
        />
        <Typography.Text>{t('overLimit.consequence')}</Typography.Text>
        <Checkbox checked={understood} onChange={(event) => setUnderstood(event.target.checked)}>
          {t('overLimit.understand')}
        </Checkbox>
      </Flex>
    </Modal>
  );
}
