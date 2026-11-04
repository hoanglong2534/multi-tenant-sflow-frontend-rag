/** Sắc thái nhãn của bốn trạng thái yêu cầu tư vấn — dùng chung cho bảng và ngăn kéo chi tiết. */
import type { StatusTone } from '@/components/status/StatusTag';

import type { ContactRequestStatus } from '../types/contactRequest';

/** Mới xanh dương · đã liên hệ vàng · đã tạo doanh nghiệp xanh lá · không tiếp tục xám. */
export const CONTACT_REQUEST_STATUS_TONE: Record<ContactRequestStatus, StatusTone> = {
  NEW: 'info',
  CONTACTED: 'warning',
  CONVERTED: 'success',
  REJECTED: 'neutral',
};
