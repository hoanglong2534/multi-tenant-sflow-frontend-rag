/**
 * Trang CỔNG THANH TOÁN GIẢ `/dev/mock-gateway` — chỉ có khi chạy `npm run dev` ở chế độ mock, thay VNPay sandbox để thử
 * đủ các nhánh của trang thanh toán → trang kết quả và chi tiết hoá đơn mà không cần mạng. Bị loại khỏi bản dựng production
 * cùng toàn bộ `src/dev`. Mỗi nút giả lập một kết quả của cổng: cổng gọi ngược máy chủ trước, rồi trình duyệt quay về trang
 * kết quả thanh toán.
 */
import { Alert, Button, Card, Descriptions, Flex, theme, Typography } from 'antd';
import { useSearchParams } from 'react-router-dom';

import { simulateGateway, SLOW_IPN_MS, type GatewayOutcome } from '@/testing/mocks/mockGateway';

/** Các nút kết quả và câu giải thích — trang dev, chỉ viết tiếng Việt, không qua i18n. */
const OUTCOMES: { outcome: GatewayOutcome; label: string; hint: string; danger?: boolean }[] = [
  { outcome: 'SUCCESS', label: 'Thanh toán thành công', hint: 'Cổng gọi ngược hợp lệ ngay → hoá đơn PAID, gia hạn.' },
  { outcome: 'FAILED', label: 'Thất bại / khách huỷ', hint: 'Mã 24 → giao dịch FAILED, hoá đơn FAILED, cho trả lại.', danger: true },
  {
    outcome: 'SLOW_SUCCESS',
    label: 'Thành công, gọi ngược chậm',
    hint: `Cổng gọi ngược sau ${SLOW_IPN_MS / 1000} giây → SCR-20 "đang đối soát", tải lại thì thành công.`,
  },
  { outcome: 'BAD_SIGNATURE', label: 'Gọi ngược sai chữ ký', hint: 'Giao dịch SUSPICIOUS, hoá đơn không đổi, cảnh báo ở SCR-18.', danger: true },
  { outcome: 'AMOUNT_MISMATCH', label: 'Số tiền lệch', hint: 'Giao dịch SUSPICIOUS, hoá đơn giữ "đang xử lý", không gia hạn.', danger: true },
];
/** Bề rộng tối đa của thẻ cổng giả, px. */
const CARD_MAX_WIDTH = 560;

/** Trang cổng thanh toán giả. */
export function MockGatewayPage() {
  const { token } = theme.useToken();
  const [search] = useSearchParams();
  const amount = Number(search.get('vnp_Amount') ?? 0) / 100;

  // Chuyển trang thật như khi rời một cổng bên ngoài
  const choose = (outcome: GatewayOutcome) => window.location.assign(simulateGateway(search, outcome));

  return (
    <Flex justify="center" style={{ minHeight: '100vh', padding: token.paddingXL, background: token.colorBgLayout }}>
      <Card title="Cổng thanh toán giả lập (chỉ khi phát triển)" style={{ width: '100%', maxWidth: CARD_MAX_WIDTH }}>
        <Flex vertical gap={token.margin}>
          <Alert type="warning" showIcon message="Không phải VNPay — trang này chỉ có khi chạy npm run dev ở chế độ mock." />
          <Descriptions
            column={1}
            size="small"
            items={[
              { key: 'ref', label: 'Mã giao dịch', children: <Typography.Text code>{search.get('vnp_TxnRef')}</Typography.Text> },
              { key: 'info', label: 'Nội dung', children: search.get('vnp_OrderInfo') },
              { key: 'amount', label: 'Số tiền', children: `${amount.toLocaleString('vi-VN')} VND` },
              { key: 'bank', label: 'Ngân hàng', children: search.get('vnp_BankCode') ?? 'Chọn tại cổng' },
            ]}
          />
          {OUTCOMES.map((item) => (
            <Flex key={item.outcome} vertical gap={token.marginXXS}>
              <Button type={item.outcome === 'SUCCESS' ? 'primary' : 'default'} danger={item.danger} block onClick={() => choose(item.outcome)}>
                {item.label}
              </Button>
              <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
                {item.hint}
              </Typography.Text>
            </Flex>
          ))}
        </Flex>
      </Card>
    </Flex>
  );
}
