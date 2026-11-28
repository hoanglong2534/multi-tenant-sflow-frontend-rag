/** Mẫu trạng thái rỗng dùng chung: hình minh hoạ tự vẽ nét, câu mô tả, nút hành động (nếu có). */
import { Empty } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { drawIndexStyle } from '@/lib/motion';
import { palette } from '@/lib/theme/tokens';

/** Bề rộng, chiều cao hình minh hoạ, điểm ảnh — cỡ hình rỗng mặc định của antd. */
const IMAGE_WIDTH = 64;
const IMAGE_HEIGHT = 48;

/** Hình khay trống: viền khay và hai tờ giấy tự vẽ lần lượt khi hiện (giảm chuyển động: hiện dần). */
function EmptyTrayImage() {
  return (
    <svg
      viewBox="0 0 64 48"
      width={IMAGE_WIDTH}
      height={IMAGE_HEIGHT}
      fill="none"
      stroke={palette.borderStrong}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="sflow-draw-play"
      aria-hidden="true"
      data-testid="empty-image"
    >
      <path className="sflow-draw" pathLength={1} d="M20 22 V8 a2 2 0 0 1 2 -2 h16 l6 6 v10" style={drawIndexStyle(0)} />
      <path className="sflow-draw" pathLength={1} d="M26 14 h10 M26 19 h12" style={drawIndexStyle(1)} />
      <path className="sflow-draw" pathLength={1} d="M6 30 L14 20 H50 L58 30 V40 a2 2 0 0 1 -2 2 H8 a2 2 0 0 1 -2 -2 Z" style={drawIndexStyle(2)} />
      <path className="sflow-draw" pathLength={1} d="M6 30 H22 a10 6 0 0 0 20 0 H58" style={drawIndexStyle(3)} />
    </svg>
  );
}

/** Khối "chưa có dữ liệu" kèm câu mô tả và nút hành động tuỳ chọn. */
export function EmptyState({ description, action }: { description?: ReactNode; action?: ReactNode }) {
  const { t } = useTranslation('common');
  return (
    <Empty image={<EmptyTrayImage />} styles={{ image: { height: IMAGE_HEIGHT } }} description={description ?? t('feedback.empty')}>
      {action}
    </Empty>
  );
}
