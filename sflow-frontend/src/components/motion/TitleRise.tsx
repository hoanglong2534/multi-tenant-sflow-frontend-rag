/**
 * Hiệu ứng tiêu đề trượt lên cả khối, cho tiêu đề không phải chữ thuần (tên kèm nhãn trạng thái) nên không tách theo từ được.
 * Dùng chung mặt nạ và nhịp với tiêu đề tách từ (lớp ở lib/motion/motion.css) để mọi tiêu đề trang vào màn giống nhau.
 * Khi tên trong tiêu đề đang bay từ danh sách sang (hiệu ứng phần tử chung) thì không trượt, để hai hiệu ứng không chồng nhau.
 */
import { useState, type AnimationEvent, type CSSProperties, type ReactNode } from 'react';

import { isSharedFlightPending } from '@/lib/motion';

/** Khối trượt là "từ" đầu tiên và duy nhất — không có trễ lệch nhịp. */
const SINGLE_BLOCK_STYLE = { '--sflow-split-index': 0 } as CSSProperties;

/** Tham số của tiêu đề trượt lên cả khối. */
interface TitleRiseProps {
  /** Nội dung tiêu đề (tên, nhãn trạng thái…). */
  children: ReactNode;
}

/** Nội dung tiêu đề trượt lên từ mặt nạ khi gắn, một lần. */
export function TitleRise({ children }: TitleRiseProps) {
  // Quyết một lần lúc gắn; chạy xong thì gỡ lớp để vẽ lại sau đó (đổi trạng thái, đổi ngôn ngữ) không chạy lại
  const [playing, setPlaying] = useState(() => !isSharedFlightPending());

  const handleAnimationEnd = (event: AnimationEvent<HTMLSpanElement>) => {
    // Bỏ qua hoạt cảnh nổi lên từ phần tử con (nhãn, biểu tượng)
    if (event.target === event.currentTarget) setPlaying(false);
  };

  return (
    <span className="sflow-split-mask">
      <span
        className={playing ? 'sflow-split-word sflow-split-play' : 'sflow-split-word'}
        style={SINGLE_BLOCK_STYLE}
        onAnimationEnd={playing ? handleAnimationEnd : undefined}
      >
        {children}
      </span>
    </span>
  );
}
