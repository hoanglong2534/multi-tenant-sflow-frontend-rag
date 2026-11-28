/**
 * Khung một khối của trang báo cáo, bảng điều khiển: thẻ có tiêu đề, khung xương khi đang tải, câu "Không tải được dữ liệu"
 * kèm nút Thử lại khi lỗi — chỉ khối đó, các khối khác vẫn hiện bình thường. Đổi bộ lọc thì số cũ còn trên màn nhưng
 * mờ đi, không bấm được cho tới khi số mới về.
 */
import { Spin } from 'antd';
import type { ReactNode } from 'react';

import { QueryStateView } from '@/components/feedback/QueryStateView';
import { SectionCard } from '@/components/page/SectionCard';

/** Props của `ReportBlock`. */
interface ReportBlockProps {
  /** Tiêu đề khối. */
  title?: ReactNode;
  /** Nút, liên kết phụ ở góc phải tiêu đề. */
  extra?: ReactNode;
  /** Đang tải lần đầu (chưa có số cũ để giữ). */
  isLoading: boolean;
  /**
   * Đang tải số liệu của bộ lọc mới, trên màn còn số của bộ lọc cũ (`isPlaceholderData` của truy vấn).
   * Khi đúng, nội dung mờ đi và không bấm được — liên kết trong khối đã mang bộ lọc mới, bấm lúc này sẽ ra danh sách
   * không khớp con số đang thấy.
   */
  isRefreshing?: boolean;
  /** Lỗi tải; có số cũ thì truyền `null` để giữ số cũ trên màn. */
  error: unknown;
  /** Tải lại khối. */
  onRetry: () => void;
  /** Khoá kiểm thử. */
  testId?: string;
  /** Nội dung khi đã có số liệu. */
  children: ReactNode;
}

/** Một khối báo cáo có trạng thái tải, lỗi riêng. */
export function ReportBlock({ title, extra, isLoading, isRefreshing = false, error, onRetry, testId, children }: ReportBlockProps) {
  return (
    <div data-testid={testId} aria-busy={isRefreshing} style={{ height: '100%' }}>
      <SectionCard title={title} extra={extra}>
        <QueryStateView isLoading={isLoading} error={error} onRetry={onRetry}>
          <Spin spinning={isRefreshing}>{children}</Spin>
        </QueryStateView>
      </SectionCard>
    </div>
  );
}
