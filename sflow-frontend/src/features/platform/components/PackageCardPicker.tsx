/**
 * Chọn một gói dịch vụ dạng thẻ (02 SCR-14 mục d "Danh sách thẻ chọn một"): mỗi thẻ hiện đủ 7 hạn mức, mô-đun, giá, chu kỳ.
 * Chỉ nhận gói đang bán (FR-01 kịch bản 3). Là ô điều khiển của antd Form (nhận `value`, `onChange`).
 */
import { Card, Col, Flex, Row, Tag, theme, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { MODULE_CODES } from '@/config/modules';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatVnd } from '@/utils/format/number';

import { QUOTA_KEYS, type ServicePackage } from '../types/package';

import { formatQuotaValue } from './quotaFormat';

/** Props của `PackageCardPicker` — `value`, `onChange` do Form.Item truyền vào. */
interface PackageCardPickerProps {
  /** Các gói đang bán để chọn. */
  packages: ServicePackage[];
  /** Khoá gói đang chọn; `undefined` = chưa chọn. */
  value?: number;
  /** Chọn gói. */
  onChange?: (packageId: number) => void;
}

/** Lưới thẻ gói, bấm một thẻ để chọn. */
export function PackageCardPicker({ packages, value, onChange }: PackageCardPickerProps) {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const language = currentLanguage();
  const unlimited = t('quota.unlimited');

  return (
    <Row gutter={[token.margin, token.margin]} role="radiogroup" aria-label={t('provision.packageLabel')}>
      {packages.map((pkg) => {
        const selected = pkg.id === value;
        return (
          <Col xs={24} md={12} xl={8} key={pkg.id}>
            <Card
              role="radio"
              aria-checked={selected}
              tabIndex={0}
              hoverable
              onClick={() => onChange?.(pkg.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onChange?.(pkg.id);
                }
              }}
              style={{
                height: '100%',
                borderColor: selected ? token.colorPrimary : undefined,
                boxShadow: selected ? `0 0 0 ${token.lineWidthFocus}px ${token.colorPrimaryBorder}` : undefined,
              }}
            >
              <Flex vertical gap={token.marginXS}>
                <Typography.Text strong style={{ fontSize: token.fontSizeLG }}>
                  {pkg.packageName}
                </Typography.Text>
                <Typography.Text>
                  {formatVnd(pkg.price, language)} / {t('packages.months', { n: pkg.durationMonths })}
                </Typography.Text>
                <Flex gap={token.marginXXS} wrap>
                  {MODULE_CODES.filter((code) => pkg.features[code]).map((code) => (
                    <Tag key={code} bordered={false}>
                      {t(`common:module.${code}`)}
                    </Tag>
                  ))}
                </Flex>
                {QUOTA_KEYS.map((key) => (
                  <Flex key={key} justify="space-between" gap={token.marginSM}>
                    <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
                      {t(`quota.short.${key}`)}
                    </Typography.Text>
                    <Typography.Text style={{ fontSize: token.fontSizeSM }}>{formatQuotaValue(key, pkg[key], language, unlimited)}</Typography.Text>
                  </Flex>
                ))}
              </Flex>
            </Card>
          </Col>
        );
      })}
    </Row>
  );
}
