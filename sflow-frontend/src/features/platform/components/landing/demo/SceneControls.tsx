/**
 * Phần dùng chung của các cảnh demo: kiểu tham số mỗi cảnh nhận và hàng nút "Bước trước / Bước tiếp" hiện khi người xem
 * bật giảm chuyển động (kịch bản không tự chạy, người xem tự đi từng bước).
 */
import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';

import type { SceneTimeline } from './useDemoPlayer';

/** Tham số mọi cảnh demo nhận từ phần demo. */
export interface SceneProps {
  /** `true` = kịch bản của cảnh được tự chạy. */
  playing: boolean;
  /** `true` = người xem bật giảm chuyển động. */
  reduced: boolean;
  /** Báo phần demo cảnh đã chạy xong kịch bản. */
  onDone: () => void;
}

/** Hàng nút đi từng bước của kịch bản — chỉ hiện khi giảm chuyển động. */
export function StepControls({ timeline, reduced }: { timeline: SceneTimeline; reduced: boolean }) {
  const { t } = useTranslation('a_platform');
  if (!reduced || timeline.total <= 1) return null;
  return (
    <div className="sl-step-controls">
      <Button size="small" icon={<LeftOutlined />} onClick={timeline.back} disabled={timeline.step === 0}>
        {t('landing.demo.stepBack')}
      </Button>
      <span className="sl-muted" aria-live="polite">
        {t('landing.demo.stepOf', { step: timeline.step, total: timeline.total })}
      </span>
      <Button size="small" onClick={timeline.forward} disabled={timeline.step >= timeline.total}>
        {t('landing.demo.stepForward')} <RightOutlined />
      </Button>
    </div>
  );
}
