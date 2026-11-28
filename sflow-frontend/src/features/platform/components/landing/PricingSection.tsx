/**
 * Bảng giá trên trang giới thiệu: mỗi gói đang bán một thẻ (giá một kỳ, giá quy đổi theo tháng, mô-đun có / không có, hạn
 * mức), "Gói Chuyên nghiệp" (mã PROFESSIONAL) nổi bật với nhãn "Phổ biến nhất". Nút "Chọn gói này" điền gói vào form đăng ký tư vấn.
 * Không tải được bảng giá thì chỉ báo một dòng — khách vẫn gửi được yêu cầu tư vấn.
 */
import { CheckOutlined, CloseOutlined } from '@ant-design/icons';
import { Alert, Button, Skeleton } from 'antd';
import { useTranslation } from 'react-i18next';

import { MODULE_CODES } from '@/config/modules';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatVnd } from '@/utils/format/number';
import { formatQuotaValue } from '@/utils/format/quota';

import { usePublicPackages } from '../../api/contactRequestQueries';
import { QUOTA_KEYS } from '../../types/package';

/** Số thẻ khung xương hiện trong lúc tải. */
const SKELETON_CARDS = 3;
/** Mã gói được đánh dấu "Phổ biến nhất". */
const POPULAR_PACKAGE_CODE = 'PROFESSIONAL';

/** Props của `PricingSection`. */
interface PricingSectionProps {
  /** Bấm "Chọn gói này" trên một thẻ. */
  onChoose: (packageId: number) => void;
}

/** Khối bảng giá các gói đang bán. */
export function PricingSection({ onChoose }: PricingSectionProps) {
  const { t } = useTranslation(['a_platform', 'common']);
  const packages = usePublicPackages();
  const language = currentLanguage();
  const unlimited = t('quota.unlimited');

  if (packages.isError) {
    return <Alert type="warning" showIcon message={t('landing.pricingError')} />;
  }
  if (packages.isLoading) {
    return (
      <div className="sl-grid sl-grid-3">
        {Array.from({ length: SKELETON_CARDS }, (_value, index) => (
          <div className="sl-card" key={index}>
            <Skeleton active />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="sl-grid sl-grid-3 sl-pricing">
      {(packages.data ?? []).map((pkg) => {
        const isPopular = pkg.packageCode === POPULAR_PACKAGE_CODE;
        const monthlyPrice = Math.round(pkg.price / Math.max(pkg.durationMonths, 1));
        return (
          <article key={pkg.id} className={`sl-card sl-price-card${isPopular ? ' is-popular' : ''}`} data-testid="pricing-card">
            {isPopular ? <span className="sl-popular-badge">{t('landing.pricing.popular')}</span> : null}
            <h3>{pkg.packageName}</h3>
            {pkg.description ? <p className="sl-muted">{pkg.description}</p> : null}
            <div className="sl-price">
              <strong>{formatVnd(pkg.price, language)}</strong>
              <span className="sl-muted"> / {t('landing.pricing.months', { count: pkg.durationMonths })}</span>
            </div>
            <div className="sl-price-monthly">{t('landing.pricing.perMonth', { price: formatVnd(monthlyPrice, language) })}</div>

            <ul className="sl-module-list">
              {MODULE_CODES.map((code) => {
                const enabled = pkg.features[code];
                return (
                  <li key={code} className={enabled ? undefined : 'is-off'}>
                    {enabled ? <CheckOutlined className="sl-icon-good" aria-hidden /> : <CloseOutlined className="sl-icon-off" aria-hidden />}
                    <span>{t(`common:module.${code}`)}</span>
                    <span className="sl-visually-hidden">{enabled ? t('landing.pricing.included') : t('landing.pricing.notIncluded')}</span>
                  </li>
                );
              })}
            </ul>

            <dl className="sl-quota-list">
              {QUOTA_KEYS.map((key) => (
                <div key={key}>
                  <dt>{t(`quota.short.${key}`)}</dt>
                  <dd>{formatQuotaValue(key, pkg[key], language, unlimited)}</dd>
                </div>
              ))}
            </dl>

            <Button type="primary" ghost={!isPopular} block size="large" onClick={() => onChoose(pkg.id)}>
              {t('landing.choosePackage')}
            </Button>
          </article>
        );
      })}
    </div>
  );
}
