/**
 * Khu thử của trang demo chuyển động cho ba hiệu ứng bố cục: phần tử chung danh sách → chi tiết, hiện lệch nhịp, danh sách
 * tự sắp xếp. Chỉ có khi chạy npm run dev; chữ viết thẳng tiếng Việt như phần còn lại của
 * trang demo.
 */
import { Button, Card, Flex, Space, Typography, theme } from 'antd';
import { useState } from 'react';

import { StatCard } from '@/components/data-table/StatCard';
import { AnimatedList } from '@/components/motion/AnimatedList';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { useStaggerReveal } from '@/components/motion/useStaggerReveal';
import { formatNumber } from '@/utils/format/number';

/** Đường dẫn trang chi tiết mẫu (trang B của demo) kèm mục đang xem. */
const DEMO_DETAIL_PATH = '/dev/motion/trang-b';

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
