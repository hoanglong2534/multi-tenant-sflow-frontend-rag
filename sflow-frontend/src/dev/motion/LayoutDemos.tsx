/**
 * Khu thử của trang demo chuyển động cho bốn hiệu ứng bố cục: phần tử chung danh sách → chi tiết, hiện lệch nhịp, danh sách
 * tự sắp xếp, hoạt cảnh trình diễn theo bước. Chỉ có khi chạy npm run dev; chữ viết thẳng tiếng Việt như phần còn lại của
 * trang demo.
 */
import { Button, Card, Flex, Space, Typography, theme } from 'antd';
import { useState } from 'react';

import { StatCard } from '@/components/data-table/StatCard';
import { AnimatedList } from '@/components/motion/AnimatedList';
import { StepSequence, type SequenceSegment, type SequenceStep } from '@/components/motion/StepSequence';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { useStaggerReveal } from '@/components/motion/useStaggerReveal';
import { formatNumber } from '@/utils/format/number';

/** Đường dẫn trang chi tiết mẫu (trang B của demo) kèm mục đang xem. */
export const DEMO_DETAIL_PATH = '/dev/motion/trang-b';

/** Ba mục mẫu cho khu thử phần tử chung. */
const SHARED_ITEMS = ['Công ty TNHH BC Phong', 'Công ty Cổ phần Hoàng Long', 'Công ty Công Phong'];

/** Khu thử phần tử chung: bấm tên ở danh sách thì tên bay lên tiêu đề chi tiết ở đầu trang B. */
export function SharedElementDemo() {
  return (
    <Flex vertical gap="small" align="flex-start">
      <Typography.Text type="secondary">Bấm một tên — tên bay lên dòng “Đang xem” ở đầu trang chi tiết mẫu.</Typography.Text>
      {SHARED_ITEMS.map((name) => (
        <TransitionLink key={name} to={`${DEMO_DETAIL_PATH}?item=${encodeURIComponent(name)}`} shared>
          {name}
        </TransitionLink>
      ))}
    </Flex>
  );
}

/** Lưới tám thẻ số hiện lệch nhịp — gắn lại để chạy lại. */
function StaggerGrid() {
  const { token } = theme.useToken();
  const gridRef = useStaggerReveal<HTMLDivElement>(true);
  return (
    <div ref={gridRef} style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 160px)', gap: token.margin }} data-testid="demo-stagger">
      {Array.from({ length: 8 }, (_, index) => (
        <StatCard key={index} label={`Thẻ ${index + 1}`} value={formatNumber((index + 1) * 37, 'vi')} />
      ))}
    </div>
  );
}

/** Khu thử hiện lệch nhịp. */
export function StaggerDemo() {
  const [round, setRound] = useState(0);
  return (
    <Flex vertical gap="small" align="flex-start">
      <StaggerGrid key={round} />
      <Button onClick={() => setRound((value) => value + 1)}>Phát lại</Button>
    </Flex>
  );
}

/** Khu thử danh sách tự sắp xếp: thêm, bớt, đảo thứ tự, lọc. */
export function AnimatedListDemo() {
  const { token } = theme.useToken();
  const [items, setItems] = useState([1, 2, 3, 4, 5]);
  const [evenOnly, setEvenOnly] = useState(false);
  const visible = evenOnly ? items.filter((item) => item % 2 === 0) : items;
  const nextId = Math.max(0, ...items) + 1;
  return (
    <Flex vertical gap="small" align="flex-start">
      <Space wrap>
        <Button onClick={() => setItems([nextId, ...items])}>Thêm lên đầu</Button>
        <Button onClick={() => setItems(items.slice(1))} disabled={items.length === 0}>
          Bớt mục đầu
        </Button>
        <Button onClick={() => setItems([...items].reverse())}>Đảo thứ tự</Button>
        <Button onClick={() => setEvenOnly(!evenOnly)}>{evenOnly ? 'Bỏ lọc' : 'Chỉ mục chẵn'}</Button>
      </Space>
      <AnimatedList
        items={visible}
        getKey={(item) => item}
        testId="demo-animated-list"
        style={{ display: 'flex', flexDirection: 'column', gap: token.marginXS, width: 280 }}
        renderItem={(item) => (
          <Card size="small" data-testid="demo-list-item">
            Mục số {item}
          </Card>
        )}
      />
    </Flex>
  );
}

/** Trạng thái đầu của sân khấu mẫu: hộp ở trái, chưa sáng. */
const SEQUENCE_INITIAL: SequenceSegment[] = [
  { target: '[data-part="box"]', keyframes: { x: 0, opacity: 1 } },
  { target: '[data-part="dot"]', keyframes: { opacity: 0, scale: 0.5 } },
];

/** Ba bước mẫu: dời hộp ra giữa, hiện chấm, dời hộp sang phải cùng lúc chấm mờ đi. */
const SEQUENCE_STEPS: SequenceStep[] = [
  { title: 'Ra giữa', description: 'Hộp dời ra giữa sân khấu.', segments: [{ target: '[data-part="box"]', keyframes: { x: 160 }, speed: 'reveal' }] },
  { title: 'Hiện chấm', description: 'Chấm hiện lên cạnh hộp.', segments: [{ target: '[data-part="dot"]', keyframes: { opacity: 1, scale: 1 } }] },
  {
    title: 'Sang phải',
    description: 'Hộp dời sang phải, cùng lúc chấm mờ đi (đoạn thứ hai bắt đầu cùng mốc với đoạn đầu).',
    segments: [
      { target: '[data-part="box"]', keyframes: { x: 320 }, speed: 'reveal' },
      { target: '[data-part="dot"]', keyframes: { opacity: 0 }, at: '<' },
    ],
  },
];

/** Chữ của nút và dòng đếm cho khu thử hoạt cảnh theo bước. */
const SEQUENCE_LABELS = {
  previous: 'Bước trước',
  next: 'Bước tiếp',
  restart: 'Xem lại từ đầu',
  counter: (current: number, total: number) => `Bước ${current}/${total}`,
};

/** Khu thử hoạt cảnh theo bước. */
export function StepSequenceDemo() {
  const { token } = theme.useToken();
  const stage = (
    <div style={{ position: 'relative', width: 420, height: 64 }}>
      <span data-part="box" style={{ position: 'absolute', left: 0, top: 12, width: 80, height: 40, borderRadius: token.borderRadiusLG, background: token.colorPrimary }} />
      <span data-part="dot" style={{ position: 'absolute', left: 260, top: 24, width: 16, height: 16, borderRadius: '50%', background: token.colorSuccess }} />
    </div>
  );
  return <StepSequence stage={stage} initial={SEQUENCE_INITIAL} steps={SEQUENCE_STEPS} labels={SEQUENCE_LABELS} testId="demo-sequence" />;
}
