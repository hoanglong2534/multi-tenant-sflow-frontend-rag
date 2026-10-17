/**
 * Khối "So sánh hai phiên bản" ở trang lịch sử phiên bản: chọn hai phiên bản khác nhau, tải cấu trúc của từng bản rồi liệt
 * kê trường thêm (+), xoá (−), sửa (~ trước → sau), kèm câu nhắc đơn tạo theo bản cũ vẫn giữ đúng cấu trúc cũ.
 */
import { Alert, Flex, Select, Spin, theme, Typography } from 'antd';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { currentLanguage } from '@/lib/i18n/i18n';
import { numberToDate } from '@/lib/forms/fieldRules';
import type { FieldType } from '@/types/enums';
import { formatDate } from '@/utils/format/dateTime';
import { formatNumber } from '@/utils/format/number';

import { useFormTemplate } from '../api/formQueries';
import type { FormVersion } from '../types/form';
import { diffForms, type DiffValue, type PropertyChange } from '../utils/formDiff';

/** Props của `VersionCompare`. */
interface VersionCompareProps {
  /** Mọi phiên bản cùng mã, mới nhất trước. */
  versions: FormVersion[];
  /** Phiên bản cũ đang chọn. */
  olderId: number;
  /** Phiên bản mới đang chọn. */
  newerId: number;
  /** Đổi cặp phiên bản. */
  onChange: (olderId: number, newerId: number) => void;
}

/** Viết một giá trị thuộc tính cho người đọc: trống → "—", có/không, số có phân cách, mốc ngày dạng `dd/MM/yyyy`. */
function readableValue(change: PropertyChange, value: DiffValue, fieldType: FieldType, t: TFunction): string {
  if (value === null || value === '') return '—';
  if (typeof value === 'boolean') return value ? t('common:yes') : t('common:no');
  if (change.property === 'fieldType') return t(`d_form:fieldType.${String(value)}`);
  const isDateBound = fieldType === 'DATE' && (change.property === 'minValue' || change.property === 'maxValue');
  if (isDateBound && typeof value === 'number') return formatDate(numberToDate(value));
  if (typeof value === 'number') return formatNumber(value, currentLanguage(), Number.isInteger(value) ? 0 : 2);
  return value;
}

/** Khối so sánh hai phiên bản. */
export function VersionCompare({ versions, olderId, newerId, onChange }: VersionCompareProps) {
  const { t } = useTranslation(['d_form', 'common']);
  const { token } = theme.useToken();
  const older = useFormTemplate(olderId);
  const newer = useFormTemplate(newerId);
  const options = versions.map((version) => ({ value: version.id, label: `v${version.version}` }));
  const olderVersion = versions.find((version) => version.id === olderId);
  const isSame = olderId === newerId;

  let body;
  if (isSame) {
    body = <Alert type="warning" showIcon message={t('versions.sameVersion')} />;
  } else if (older.isLoading || newer.isLoading || !older.data || !newer.data) {
    body = <Spin size="small" />;
  } else {
    const diff = diffForms(older.data.fields, newer.data.fields);
    const nothing = diff.added.length + diff.removed.length + diff.changed.length === 0;
    body = (
      <Flex vertical gap={token.marginXS} data-testid="version-diff">
        {diff.added.map((field) => (
          <Typography.Text key={`add-${field.fieldKey}`} data-testid="diff-added">
            <strong style={{ color: token.colorSuccess }}>+</strong> {t('versions.added', { label: field.fieldLabel, key: field.fieldKey, type: t(`fieldType.${field.fieldType}`) })}
          </Typography.Text>
        ))}
        {diff.changed.flatMap((item) =>
          item.changes.map((change) => (
            <Typography.Text key={`change-${item.field.fieldKey}-${change.property}`} data-testid="diff-changed">
              <strong style={{ color: token.colorWarning }}>~</strong>{' '}
              {t('versions.changed', {
                label: item.field.fieldLabel,
                property: t(`versions.property.${change.property}`),
                before: readableValue(change, change.before, item.field.fieldType, t),
                after: readableValue(change, change.after, item.field.fieldType, t),
              })}
            </Typography.Text>
          )),
        )}
        {diff.removed.length > 0 ? (
          diff.removed.map((field) => (
            <Typography.Text key={`remove-${field.fieldKey}`} data-testid="diff-removed">
              <strong style={{ color: token.colorError }}>−</strong> {t('versions.removed', { label: field.fieldLabel, key: field.fieldKey })}
            </Typography.Text>
          ))
        ) : (
          <Typography.Text type="secondary">− {t('versions.noneRemoved')}</Typography.Text>
        )}
        {nothing ? <Typography.Text type="secondary">{t('versions.noDifference')}</Typography.Text> : null}
        <Alert
          type="info"
          showIcon
          style={{ marginTop: token.marginXS }}
          message={t('versions.ticketNote', { n: olderVersion?.ticketCount ?? 0, version: older.data.version, fields: older.data.fields.length })}
        />
      </Flex>
    );
  }

  return (
    <Flex vertical gap={token.margin}>
      <Flex gap={token.marginSM} align="center" wrap>
        <Typography.Text>{t('versions.compareFrom')}</Typography.Text>
        <Select<number> aria-label={t('versions.olderVersion')} value={olderId} options={options} style={{ width: 100 }} onChange={(id) => onChange(id, newerId)} />
        <Typography.Text>→</Typography.Text>
        <Select<number> aria-label={t('versions.newerVersion')} value={newerId} options={options} style={{ width: 100 }} onChange={(id) => onChange(olderId, id)} />
      </Flex>
      {body}
    </Flex>
  );
}
