/**
 * Khung hoạt cảnh trình diễn theo bước: một sân khấu (hình SVG hoặc HTML do nơi dùng vẽ) và các bước, mỗi bước là một chuỗi
 * đoạn chuyển động chạy chung một dòng thời gian (đoạn sau có thể chồng lên đoạn trước bằng mốc `at`). Người xem bấm
 * "Bước tiếp" mới chạy bước kế — không tự chạy, nên không cần nút tạm dừng. Lùi bước hoặc làm lại: sân khấu về trạng thái đầu
 * ngay rồi áp tức thì các bước trước đó. Dùng `useAnimate` của thư viện Motion; giảm chuyển động thì mọi đoạn áp ngay, không chạy.
 */
import { Button, Flex, Typography, theme } from 'antd';
import { useAnimate, type DOMKeyframesDefinition } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';

import { motionEase, motionSeconds, useMotionPreferences, type MotionSpeed } from '@/lib/motion';

/** Một đoạn chuyển động trên sân khấu. */
export interface SequenceSegment {
  /** Bộ chọn CSS của phần tử trong sân khấu, ví dụ `[data-part="packet"]`. */
  target: string;
  /** Giá trị đích (có thể nhiều mốc), ví dụ `{ opacity: 1, x: 120 }`. */
  keyframes: DOMKeyframesDefinition;
  /** Mốc bắt đầu trên dòng thời gian của bước: số giây, `"<"` (cùng lúc đoạn trước), `"-0.2"`…; bỏ trống = nối sau đoạn trước. */
  at?: number | string;
  /** Nhịp thời lượng của đoạn; mặc định `ui`. */
  speed?: MotionSpeed;
}

/** Một bước của hoạt cảnh. */
export interface SequenceStep {
  /** Tên bước, hiện cạnh "Bước n/N". */
  title: ReactNode;
  /** Câu giải thích điều đang xảy ra ở bước này. */
  description: ReactNode;
  /** Các đoạn chuyển động của bước. */
  segments: SequenceSegment[];
}

/** Chữ trên các nút và dòng đếm bước — nơi dùng đưa vào theo ngôn ngữ giao diện. */
export interface StepSequenceLabels {
  /** Nút lùi một bước. */
  previous: string;
  /** Nút sang bước kế. */
  next: string;
  /** Nút chạy lại từ đầu. */
  restart: string;
  /** Dòng đếm, ví dụ `(current, total) => "Bước 2/5"`. */
  counter: (current: number, total: number) => string;
}

/** Tham số của khung hoạt cảnh theo bước. */
interface StepSequenceProps {
  /** Sân khấu — các phần tử mang thuộc tính để đoạn chuyển động chọn tới. */
  stage: ReactNode;
  /**
   * Trạng thái đầu của sân khấu (áp ngay, không chạy) — cũng là trạng thái khi làm lại.
   * Giữ cùng tham chiếu giữa các lần vẽ (hằng cấp tệp hoặc `useMemo`): đổi tham chiếu là hoạt cảnh áp lại từ đầu bước.
   */
  initial: SequenceSegment[];
  /** Các bước theo thứ tự; đoạn của bước đầu chạy khi mở (để trống nếu bước đầu chỉ là lời dẫn). Giữ tham chiếu như `initial`. */
  steps: SequenceStep[];
  /** Chữ của nút và dòng đếm. */
  labels: StepSequenceLabels;
  /** Khoá cho kiểm thử. */
  testId?: string;
}

/** Hoạt cảnh trình diễn theo bước, người xem tự bấm sang bước kế. */
export function StepSequence({ stage, initial, steps, labels, testId }: StepSequenceProps) {
  const { token } = theme.useToken();
  const { reduced, timeScale } = useMotionPreferences();
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    // Áp lại từ đầu: trạng thái đầu rồi tức thì mọi bước trước — bước mới luôn bắt đầu từ trạng thái đúng, dù đi tới hay lùi
    const applyNow = (segment: SequenceSegment) => animate(segment.target, segment.keyframes, { duration: 0 });
    initial.forEach(applyNow);
    steps.slice(0, current).forEach((step) => step.segments.forEach(applyNow));

    const step = steps[current];
    if (!step) return undefined;
    if (reduced) {
      step.segments.forEach(applyNow);
      return undefined;
    }
    const controls = animate(
      step.segments.map((segment) => [
        segment.target,
        segment.keyframes,
        { duration: motionSeconds(segment.speed ?? 'ui', timeScale), ease: [...motionEase.out], at: segment.at },
      ]),
    );
    // Đổi bước khi đoạn còn chạy: dừng tại chỗ (không dùng complete() — nó ghi giá trị cuối của bước cũ một nhịp sau, đè
    // lên trạng thái vừa áp lại khi lùi bước)
    return () => controls.stop();
  }, [animate, current, initial, reduced, steps, timeScale]);

  const step = steps[current];
  const isLast = current === steps.length - 1;
  return (
    <Flex vertical gap={token.margin} data-testid={testId}>
      <div ref={scope} style={{ overflowX: 'auto' }}>
        {stage}
      </div>
      <Flex vertical gap={token.marginXXS} aria-live="polite" data-testid="sequence-caption">
        <Typography.Text strong>
          {labels.counter(current + 1, steps.length)} · {step?.title}
        </Typography.Text>
        <Typography.Text type="secondary">{step?.description}</Typography.Text>
      </Flex>
      <Flex gap={token.marginXS}>
        <Button disabled={current === 0} onClick={() => setCurrent((value) => value - 1)}>
          {labels.previous}
        </Button>
        {isLast ? (
          <Button type="primary" onClick={() => setCurrent(0)}>
            {labels.restart}
          </Button>
        ) : (
          <Button type="primary" onClick={() => setCurrent((value) => value + 1)}>
            {labels.next}
          </Button>
        )}
      </Flex>
    </Flex>
  );
}
