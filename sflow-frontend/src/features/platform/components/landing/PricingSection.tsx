/**
 * Bảng giá trên trang giới thiệu: mỗi gói đang bán một thẻ (giá, mô-đun, hạn mức), nút "Chọn gói này" điền gói vào form
 * đăng ký tư vấn. Không tải được bảng giá thì chỉ báo một dòng — khách vẫn gửi được yêu cầu tư vấn.
 */
import { Alert, Button, Card, Col, Flex, Row, Skeleton, Tag, theme, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { MODULE_CODES } from '@/config/modules';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatVnd } from '@/utils/format/number';
import { formatQuotaValue } from '@/utils/format/quota';

import { usePublicPackages } from '../../api/contactRequestQueries';
import { QUOTA_KEYS } from '../../types/package';

/** Số thẻ khung xương hiện trong lúc tải. */
const SKELETON_CARDS = 3;

/** Props của `PricingSection`. */
interface PricingSectionProps {
  /** Bấm "Chọn gói này" trên một thẻ. */
  onChoose: (packageId: number) => void;
}

/** Khối bảng giá các gói đang bán. */
export function PricingSection({ onChoose }: PricingSectionProps) {
  const { t } = useTranslation(['a_platform', 'common']);
  const { token } = theme.useToken();
  const packages = usePublicPackages();
  const language = currentLanguage();
  const unlimited = t('quota.unlimited');

  if (packages.isError) {
    return <Alert type="warning" showIcon message={t('landing.pricingError')} />;
  }
  if (packages.isLoading) {
    return (
      <Row gutter={[token.margin, token.margin]}>
        {Array.from({ length: SKELETON_CARDS }, (_value, index) => (
          <Col xs={24} md={8} key={index}>
            <Card>
              <Skeleton active />
            </Card>
          </Col>
        ))}
      </Row>
    );
  }

  return (
    <Row gutter={[token.margin, token.margin]}>
      {(packages.data ?? []).map((pkg) => (
        <Col xs={24} md={8} key={pkg.id}>
          <Card style={{ height: '100%' }} data-testid="pricing-card">
            <Flex vertical gap={token.marginSM} style={{ height: '100%' }}>
              <Typography.Title level={4} style={{ margin: 0 }}>
                {pkg.packageName}
              </Typography.Title>
              {pkg.description ? <Typography.Text type="secondary">{pkg.description}</Typography.Text> : null}
              <Typography.Text strong style={{ fontSize: token.fontSizeHeading4, color: token.colorPrimary }}>
                {t('landing.perCycle', { price: formatVnd(pkg.price, language), months: pkg.durationMonths })}
              </Typography.Text>
              <Flex gap={token.marginXXS} wrap>
                {MODULE_CODES.filter((code) => pkg.features[code]).map((code) => (
                  <Tag key={code} bordered={false}>
                    {t(`common:module.${code}`)}
                  </Tag>
                ))}
              </Flex>
              <Flex vertical gap={token.marginXXS} style={{ flex: 1 }}>
                {QUOTA_KEYS.map((key) => (
                  <Flex key={key} justify="space-between" gap={token.marginSM}>
                    <Typography.Text type="secondary">{t(`quota.short.${key}`)}</Typography.Text>
                    <Typography.Text>{formatQuotaValue(key, pkg[key], language, unlimited)}</Typography.Text>
                  </Flex>
                ))}
              </Flex>
              <Button type="primary" ghost block onClick={() => onChoose(pkg.id)}>
                {t('landing.choosePackage')}
              </Button>
            </Flex>
          </Card>
        </Col>
      ))}
    </Row>
  );
}
