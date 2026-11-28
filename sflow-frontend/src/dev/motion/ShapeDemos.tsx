/**
 * Khu thử của trang demo chuyển động cho hai hiệu ứng hình: vẽ nét SVG (dấu tích thành công, hình trạng thái rỗng, đường nối
 * của sơ đồ quy trình) và hé lộ bằng khung cắt. Mỗi khu có nút "Phát lại" — gắn lại thành phần để hiệu ứng chạy lại.
 * Chỉ có khi chạy npm run dev; chữ viết thẳng tiếng Việt như phần còn lại của trang demo.
 */
import { Button, Card, Flex, Typography, theme } from 'antd';
import { useState } from 'react';

import { BrandMark } from '@/components/brand/BrandMark';
import { FlowDiagram } from '@/components/diagram/FlowDiagram';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ClipReveal } from '@/components/motion/ClipReveal';
import { DrawnCheck, RESULT_ICON_SIZE } from '@/components/motion/DrawnCheck';

/** Ba bước mẫu cho sơ đồ quy trình thu nhỏ — bước 2 có điều kiện để có cả đường nét đứt "bỏ qua bước". */
const SAMPLE_STEPS = [
  { id: 'a', content: 'Bước 1 · Trưởng phòng duyệt', condition: null, skipLabel: '', ariaLabel: 'Bước 1' },
  { id: 'b', content: 'Bước 2 · Giám đốc duyệt', condition: 'Số tiền > 50 triệu', skipLabel: 'Không thoả → bỏ qua bước 2', ariaLabel: 'Bước 2' },
  { id: 'c', content: 'Bước 3 · Kế toán thực hiện', condition: null, skipLabel: '', ariaLabel: 'Bước 3' },
];

/** Khu thử vẽ nét: dấu tích cỡ lớn và cỡ chữ, hình trạng thái rỗng, sơ đồ quy trình thu nhỏ. */
export function DrawDemo() {
  const { token } = theme.useToken();
  const [round, setRound] = useState(0);
  return (
    <Flex vertical gap={token.margin} align="flex-start" data-testid="demo-draw">
      <Flex key={round} gap={token.marginLG} align="center" wrap>
        <DrawnCheck size={RESULT_ICON_SIZE} />
        <Typography.Text>
          <DrawnCheck /> Dấu tích cỡ chữ (biểu tượng của hộp báo thành công)
        </Typography.Text>
        <EmptyState description="Hình trạng thái rỗng tự vẽ" />
        <div>
          <FlowDiagram steps={SAMPLE_STEPS} startLabel="Bắt đầu" endLabel="Hoàn tất" passLabel="Thoả" drawEdges />
        </div>
      </Flex>
      <Button onClick={() => setRound((value) => value + 1)}>Phát lại</Button>
    </Flex>
  );
}

/** Khu thử hé lộ bằng khung cắt: một thẻ hiện từ dưới lên, phóng nhẹ rồi trôi một lượt. */
export function ClipRevealDemo() {
  const { token } = theme.useToken();
  const [round, setRound] = useState(0);
  return (
    <Flex vertical gap={token.margin} align="flex-start">
      <ClipReveal key={round} style={{ width: 320 }} testId="demo-clip">
        <Card>
          <Flex vertical align="center" gap={token.marginXS}>
            <BrandMark size="lg" />
            <Typography.Text type="secondary">Logo, hình minh hoạ hé lộ dần</Typography.Text>
          </Flex>
        </Card>
      </ClipReveal>
      <Button onClick={() => setRound((value) => value + 1)}>Phát lại</Button>
    </Flex>
  );
}
