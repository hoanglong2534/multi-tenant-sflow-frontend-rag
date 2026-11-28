/**
 * Màn chờ khởi động: chữ thương hiệu + thanh tiến trình theo bước thật (lib/motion/core/bootProgress.ts).
 * - Khởi động xong trước 300 ms thì không hiện gì — không nháy màn chờ cho có.
 * - Đã hiện thì giữ tối thiểu 400 ms, rồi mờ đi để lộ màn đầu tiên đã vẽ sẵn bên dưới.
 * - CSS thuần (motion.css), KHÔNG dùng thư viện Motion: màn chờ nằm trong gói tải đầu, thêm Motion vào đó làm chậm
 *   đúng lần tải mà màn chờ đang che. Giảm chuyển động: chỉ còn mờ dần, thanh tiến trình đổi tức thì.
 */
import { Flex, theme, Typography } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { BrandMark } from '@/components/brand/BrandMark';
import { bootSplashTiming, motionMs, useBootProgress } from '@/lib/motion';
import { layoutSize } from '@/lib/theme/tokens';

/** Giai đoạn của màn chờ: chưa hiện, đang hiện, đang mờ dần để tắt. */
type Phase = 'hidden' | 'visible' | 'leaving';

/** Lớp phủ màn chờ khởi động; tự ẩn khi khởi động xong. */
export function BootSplash() {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  const progress = useBootProgress();
  const [phase, setPhase] = useState<Phase>('hidden');
  const shownAt = useRef(0);

  useEffect(() => {
    if (progress.done) {
      if (phase === 'visible') {
        const remaining = Math.max(0, bootSplashTiming.minVisibleMs - (performance.now() - shownAt.current));
        const timer = setTimeout(() => setPhase('leaving'), remaining);
        return () => clearTimeout(timer);
      }
      if (phase === 'leaving') {
        const timer = setTimeout(() => setPhase('hidden'), motionMs('ui'));
        return () => clearTimeout(timer);
      }
      return;
    }
    if (phase !== 'hidden') return;
    const timer = setTimeout(() => {
      shownAt.current = performance.now();
      setPhase('visible');
    }, bootSplashTiming.showAfterMs);
    return () => clearTimeout(timer);
  }, [progress.done, progress.run, phase]);

  if (phase === 'hidden') return null;
  const percent = Math.round(progress.ratio * 100);

  return (
    <div
      className="sflow-boot"
      data-leaving={phase === 'leaving'}
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: token.zIndexPopupBase * 2,
        background: token.colorBgLayout,
      }}
    >
      <Flex vertical align="center" justify="center" gap={token.marginLG} style={{ height: '100%' }}>
        <div className="sflow-boot-brand">
          <BrandMark size="lg" />
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-label={t('boot.loading')}
          style={{
            width: layoutSize.bootProgressWidth,
            height: layoutSize.bootProgressHeight,
            borderRadius: token.borderRadiusXS,
            background: token.colorFillSecondary,
            overflow: 'hidden',
          }}
        >
          <div
            className="sflow-boot-progress"
            style={{
              width: '100%',
              height: '100%',
              background: token.colorPrimary,
              transform: `scaleX(${progress.ratio})`,
            }}
          />
        </div>
        <Typography.Text type="secondary">{t('boot.loading')}</Typography.Text>
      </Flex>
    </div>
  );
}
