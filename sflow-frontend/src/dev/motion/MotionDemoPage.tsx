/**
 * TRANG DEMO NGÔN NGỮ CHUYỂN ĐỘNG — /dev/motion, CHỈ có khi `npm run dev` (bị loại khỏi bản dựng, xem routes/devRoutes.tsx).
 * Chữ viết thẳng tiếng Việt vì đây là công cụ của nhóm phát triển, không phải màn của sản phẩm (không qua i18n).
 *
 * Mỗi hiệu ứng có: mã hiệu ứng, tên, chỗ dùng trong sản phẩm, cách dùng, khu thử. Hai công tắc chung:
 * giả lập giảm chuyển động (không phải đổi cài đặt hệ điều hành) và làm chậm ×5 để soi từng nhịp.
 */
import { ArrowRightOutlined, BellOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Descriptions,
  Flex,
  Form,
  Input,
  InputNumber,
  Segmented,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  theme,
  Typography,
} from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';

import { BrandMark } from '@/components/brand/BrandMark';
import { StatCard } from '@/components/data-table/StatCard';
import { CountUp } from '@/components/motion/CountUp';
import { SplitText } from '@/components/motion/SplitText';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import {
  antdMotionTokens,
  cubicBezier,
  motionDistance,
  motionDuration,
  motionStagger,
  replayBootSplash,
  setMotionTimeScale,
  setReducedMotionOverride,
  supportsScrollTimeline,
  supportsViewTransitions,
  useMotionPreferences,
  useScrolledFlag,
} from '@/lib/motion';

import { formatNumber, formatVnd } from '@/utils/format/number';

import { LAYER_NAMES, MOTION_EFFECTS, type MotionEffect } from './catalog';
import { AnimatedListDemo, SharedElementDemo, StaggerDemo, StepSequenceDemo } from './LayoutDemos';
import { ClipRevealDemo, DrawDemo } from './ShapeDemos';

const DEMO_BASE = '/dev/motion';
const DEMO_PAGE_B = '/dev/motion/trang-b';

function yesNo(value: boolean) {
  return value ? <Tag color="success">có</Tag> : <Tag>không</Tag>;
}

/** Bảng các nhịp chuyển động (thời lượng, đường cong) đang dùng. */
function TokenTable() {
  const rows = [
    ...Object.entries(motionDuration).map(([name, seconds]) => ({
      key: `d-${name}`,
      group: 'Thời lượng',
      name,
      value: `${seconds * 1000} ms`,
    })),
    { key: 'e-out', group: 'Đường cong', name: 'out (đi vào)', value: cubicBezier('out') },
    { key: 'e-inout', group: 'Đường cong', name: 'inOut (chuyển cảnh)', value: cubicBezier('inOut') },
    {
      key: 's-step',
      group: 'Lệch nhịp',
      name: 'step / max',
      value: `${motionStagger.step} s / ${motionStagger.max} s`,
    },
    {
      key: 'x-enter',
      group: 'Khoảng dịch',
      name: 'enter / micro / lift',
      value: `${motionDistance.enter} px / ${motionDistance.micro} px / ${motionDistance.lift} px`,
    },
    ...Object.entries(antdMotionTokens).map(([name, value]) => ({
      key: `a-${name}`,
      group: 'antd',
      name,
      value,
    })),
  ];
  return (
    <Table
      size="small"
      pagination={false}
      dataSource={rows}
      columns={[
        { title: 'Nhóm', dataIndex: 'group', width: 140 },
        {
          title: 'Token',
          dataIndex: 'name',
          render: (value: string) => <Typography.Text code>{value}</Typography.Text>,
        },
        { title: 'Giá trị', dataIndex: 'value' },
      ]}
    />
  );
}

/** Khối thử hiệu ứng chuyển màn: bấm để chuyển qua lại hai màn. */
function PageTransitionDemo() {
  const navigate = useAppNavigate();
  const { pathname } = useLocation();
  const onPageB = pathname.startsWith(DEMO_PAGE_B);
  return (
    <Flex vertical gap="small">
      <Typography.Text>
        Đang ở <Tag color="processing">{onPageB ? 'Trang B' : 'Trang A'}</Tag> — bấm để chuyển qua lại. Cả
        vùng nội dung đổi, thanh trên đứng yên.
      </Typography.Text>
      <Space>
        <Button type="primary" onClick={() => navigate(onPageB ? DEMO_BASE : DEMO_PAGE_B)}>
          Sang {onPageB ? 'Trang A' : 'Trang B'}
        </Button>
        <Button onClick={() => navigate(-1)}>Quay lại (đi theo lịch sử — dùng hiệu ứng CSS dự phòng)</Button>
      </Space>
    </Flex>
  );
}

/** Câu thử nhiều dấu chồng (dấu mũ + sắc/hỏi trên chữ hoa, dấu nặng) để soát mặt nạ có cắt dấu không. */
const SPLIT_SAMPLE = 'Ứng dụng quản lý quy trình — Ấn định, Kiểm duyệt, Hỗ trợ đặt hàng';

/** Khối thử tiêu đề tách từ: bấm để gắn lại tiêu đề và chạy lại hiệu ứng. */
function SplitTextDemo() {
  const [round, setRound] = useState(0);
  return (
    <Flex vertical gap="small" align="flex-start">
      <Typography.Title level={3} style={{ margin: 0 }} data-testid="demo-split">
        <SplitText key={round} text={SPLIT_SAMPLE} />
      </Typography.Title>
      <Button onClick={() => setRound((value) => value + 1)}>Phát lại</Button>
    </Flex>
  );
}

/** Khối thử số đếm: ba kiểu số (số, tiền, phần trăm); bấm để gắn lại và đếm lại. */
function CountUpDemo() {
  const [round, setRound] = useState(0);
  return (
    <Flex vertical gap="small" align="flex-start">
      <Space size="large" key={round} data-testid="demo-count">
        <Typography.Title level={3} style={{ margin: 0 }}>
          <CountUp value={1234567} format={(current) => formatNumber(current, 'vi')} />
        </Typography.Title>
        <Typography.Title level={3} style={{ margin: 0 }}>
          <CountUp value={25500000} format={(current) => formatVnd(current, 'vi')} />
        </Typography.Title>
        <Typography.Title level={3} style={{ margin: 0 }}>
          <CountUp value={87.5} format={(current) => `${formatNumber(current, 'vi', 1)}%`} />
        </Typography.Title>
      </Space>
      <Button onClick={() => setRound((value) => value + 1)}>Phát lại</Button>
    </Flex>
  );
}

/** Khối thử vi tương tác: thẻ bấm được, nút có mũi tên, liên kết gạch chân, nút lún khi nhấn, ô lỗi rung, hộp báo thành công. */
function MicroDemo() {
  const { token } = theme.useToken();
  const [activeCard, setActiveCard] = useState<number | null>(null);
  const [successRound, setSuccessRound] = useState(0);
  return (
    <Flex vertical gap={token.margin} data-testid="demo-micro">
      <Flex gap={token.margin} wrap>
        {[0, 1, 2].map((index) => (
          <div key={index} style={{ width: 200 }}>
            <StatCard
              label={`Thẻ bấm được ${index + 1}`}
              value={formatNumber((index + 1) * 128, 'vi')}
              active={activeCard === index}
              onClick={() => setActiveCard(activeCard === index ? null : index)}
              testId={`demo-lift-${index}`}
            />
          </div>
        ))}
      </Flex>
      <Flex gap={token.margin} align="center" wrap>
        <Button type="primary" icon={<ArrowRightOutlined className="sflow-btn-arrow" aria-hidden />} iconPosition="end">
          Nút chính có mũi tên
        </Button>
        <TransitionLink to={DEMO_BASE} underline>
          Liên kết gạch chân
        </TransitionLink>
        <Button type="text" shape="circle" className="sflow-press" icon={<BellOutlined />} aria-label="Nút lún khi nhấn" />
      </Flex>
      <Form layout="inline" onFinish={() => setSuccessRound((value) => value + 1)}>
        <Form.Item name="name" rules={[{ required: true, message: 'Nhập tên' }]}>
          <Input placeholder="Bỏ trống rồi bấm Kiểm tra" />
        </Form.Item>
        <Form.Item name="kind" rules={[{ required: true, message: 'Chọn loại' }]}>
          <Select placeholder="Loại" style={{ width: 160 }} options={[{ value: 'a', label: 'Loại A' }]} />
        </Form.Item>
        <Form.Item name="secret" rules={[{ required: true, message: 'Nhập mật khẩu' }]}>
          <Input.Password placeholder="Mật khẩu" />
        </Form.Item>
        <Form.Item name="amount" rules={[{ required: true, message: 'Nhập số tiền' }]}>
          <InputNumber placeholder="Số tiền" addonAfter="đ" />
        </Form.Item>
        <Form.Item name="day" rules={[{ required: true, message: 'Chọn ngày' }]}>
          <DatePicker placeholder="Ngày" />
        </Form.Item>
        <Form.Item name="note" rules={[{ required: true, message: 'Nhập ghi chú' }]}>
          <Input.TextArea placeholder="Ghi chú" showCount maxLength={50} rows={1} />
        </Form.Item>
        <Button htmlType="submit">Kiểm tra</Button>
      </Form>
      {successRound > 0 ? <Alert key={successRound} type="success" showIcon message="Đã lưu — biểu tượng bật nhẹ khi hộp hiện" /> : null}
    </Flex>
  );
}

/** Khối thử của một hiệu ứng trên trang demo, tuỳ theo mã hiệu ứng. */
function EffectDemo({ effect }: { effect: MotionEffect }) {
  if (effect.code === 'HU-01') return <PageTransitionDemo />;
  if (effect.code === 'HU-03') {
    return <Button onClick={() => replayBootSplash()}>Phát lại màn chờ (mô phỏng khởi động 1,1 giây)</Button>;
  }
  if (effect.code === 'HU-04') return <SplitTextDemo />;
  if (effect.code === 'HU-05') return <CountUpDemo />;
  if (effect.code === 'HU-12') return <MicroDemo />;
  if (effect.code === 'HU-02') return <SharedElementDemo />;
  if (effect.code === 'HU-06') return <StaggerDemo />;
  if (effect.code === 'HU-07') return <AnimatedListDemo />;
  if (effect.code === 'HU-08') return <DrawDemo />;
  if (effect.code === 'HU-09') return <ClipRevealDemo />;
  if (effect.code === 'HU-11') return <StepSequenceDemo />;
  if (effect.code === 'HU-10') {
    return (
      <Typography.Text>
        Cuộn trang xuống: thanh trên của trang này đổi sang nền kính mờ có bóng. Cách đang chạy:{' '}
        <Tag>{supportsScrollTimeline() ? 'CSS scroll-driven' : 'dự phòng JS (data-scrolled)'}</Tag>
      </Typography.Text>
    );
  }
  return (
    <Typography.Text type="secondary">
      Dựng ở tầng {effect.layer} — {LAYER_NAMES[effect.layer]}.
    </Typography.Text>
  );
}

/** Dòng "Đang xem" ở đầu trang chi tiết mẫu — đích của hiệu ứng phần tử chung (có khi địa chỉ mang `?item=`). */
function SharedDetailHeading() {
  const [searchParams] = useSearchParams();
  const item = searchParams.get('item');
  useEffect(() => {
    // Đích nằm ở đầu trang: về đầu trang ngay khi gắn để tên bay tới chỗ nhìn thấy được
    if (item) window.scrollTo(0, 0);
  }, [item]);
  if (!item) return null;
  return (
    <Card>
      <Typography.Title level={3} style={{ margin: 0 }}>
        Đang xem: <span data-shared-target="">{item}</span>
      </Typography.Title>
    </Card>
  );
}

/** Trang demo các hiệu ứng chuyển động. */
export function MotionDemoPage() {
  const { token } = theme.useToken();
  const preferences = useMotionPreferences();
  const headerRef = useRef<HTMLElement>(null);
  useScrolledFlag(headerRef);

  return (
    <div style={{ minHeight: '100vh', background: token.colorBgLayout }}>
      <header
        ref={headerRef}
        className="sflow-topbar sflow-vt-topbar"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 10,
          borderBottom: `${token.lineWidth}px ${token.lineType} ${token.colorBorder}`,
          paddingInline: token.paddingXL,
          paddingBlock: token.padding,
        }}
      >
        <Flex align="center" justify="space-between" gap={token.margin} wrap>
          <Flex align="center" gap={token.marginSM}>
            <BrandMark size="sm" />
            <Typography.Text strong>Ngôn ngữ chuyển động — trang demo</Typography.Text>
            <Tag>chỉ có khi npm run dev</Tag>
          </Flex>
          <Space size="large" wrap>
            <Space>
              <Switch
                checked={preferences.reduced}
                onChange={(checked) => setReducedMotionOverride(checked ? true : null)}
                aria-label="Giả lập giảm chuyển động"
              />
              <Typography.Text>Giả lập giảm chuyển động</Typography.Text>
            </Space>
            <Segmented
              value={preferences.timeScale}
              onChange={(value) => setMotionTimeScale(Number(value))}
              options={[
                { label: 'Tốc độ ×1', value: 1 },
                { label: 'Chậm ×5', value: 5 },
              ]}
            />
          </Space>
        </Flex>
      </header>

      <main className="sflow-vt-content">
        <PageContainer>
          <Flex vertical gap={token.marginLG}>
            <SharedDetailHeading />
            <Card title="Trình duyệt này">
              <Descriptions
                size="small"
                column={{ xs: 1, md: 2 }}
                items={[
                  {
                    key: 'vt',
                    label: 'View Transitions (HU-01)',
                    children: yesNo(supportsViewTransitions()),
                  },
                  {
                    key: 'sda',
                    label: 'CSS scroll-driven (HU-10)',
                    children: yesNo(supportsScrollTimeline()),
                  },
                  { key: 'reduced', label: 'Đang giảm chuyển động', children: yesNo(preferences.reduced) },
                  { key: 'hover', label: 'Có chuột thật (hover)', children: yesNo(preferences.canHover) },
                ]}
              />
            </Card>

            <Card title="Token — nguồn duy nhất: src/lib/motion/tokens.ts">
              <TokenTable />
            </Card>

            {MOTION_EFFECTS.map((effect) => (
              <Card
                key={effect.code}
                title={
                  <Space>
                    <Tag color={effect.ready ? 'success' : 'default'}>{effect.code}</Tag>
                    <span>{effect.name}</span>
                  </Space>
                }
                extra={
                  <Tag>
                    Tầng {effect.layer} · {LAYER_NAMES[effect.layer]}
                  </Tag>
                }
              >
                <Flex vertical gap="small">
                  <Typography.Text type="secondary">Dùng ở: {effect.usedAt}</Typography.Text>
                  <Typography.Text>Cách dùng: {effect.usage}</Typography.Text>
                  <div style={{ paddingTop: token.paddingXS }}>
                    <EffectDemo effect={effect} />
                  </div>
                </Flex>
              </Card>
            ))}
          </Flex>
        </PageContainer>
      </main>
    </div>
  );
}
