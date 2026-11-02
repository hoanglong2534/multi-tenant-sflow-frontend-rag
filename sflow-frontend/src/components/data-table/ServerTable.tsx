/**
 * Bảng phân trang Ở MÁY CHỦ dùng chung cho các màn danh sách:
 * chân bảng "Tổng N bản ghi ‹ 1 2 3 › [20 ▾] dòng/trang" · đang tải khung xương · lỗi "Không tải được dữ liệu" kèm Thử lại
 * (giữ bộ lọc) · hai câu rỗng tách bạch — chưa có dữ liệu, và rỗng do bộ lọc kèm nút Xoá bộ lọc.
 * Cột có `sorter: true` sắp ở máy chủ: bảng báo lên `onSortChange` dạng `truong,asc|desc`.
 * `staggerRows` bật hiệu ứng các hàng hiện lệch nhịp ở lần nạp đầu (chuyển trang, lọc sau đó không chạy lại).
 * Trên điện thoại chân bảng bỏ ô chọn số dòng mỗi trang và dùng dạng phân trang gọn để vừa một hàng. Hẹp hơn khổ máy tính
 * thì bảng nhiều cột tự cuộn ngang trong khung, trang không cuộn ngang.
 */
import { Button, Result, Skeleton, Table, type TableProps } from 'antd';
import type { SorterResult } from 'antd/es/table/interface';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { EmptyState } from '@/components/feedback/EmptyState';
import { MessageText } from '@/components/feedback/MessageText';
import { useStaggerReveal } from '@/components/motion/useStaggerReveal';
import { isMobileScreen, screenOfPathname } from '@/config/screens';
import { useViewport } from '@/hooks/useViewport';
import { isAppError } from '@/lib/api/envelope';
import { PAGE_SIZES, type Page } from '@/lib/api/pagination';

/** Props của `ServerTable`; nhận thêm mọi props của antd Table trừ phần dữ liệu và phân trang (bảng tự lo). */
interface ServerTableProps<T> extends Omit<TableProps<T>, 'dataSource' | 'pagination' | 'loading' | 'onChange'> {
  /** Trang dữ liệu máy chủ trả về; `undefined` khi chưa tải xong lần đầu. */
  page: Page<T> | undefined;
  /** Đang tải (lần đầu hoặc chuyển trang). */
  loading: boolean;
  /** Lỗi tải gần nhất, nếu có. */
  error: unknown;
  /** Bấm "Thử lại" ở trạng thái lỗi. */
  onRetry: () => void;
  /** Người dùng chuyển trang hoặc đổi cỡ trang; `page` đếm từ 0. */
  onPageChange: (page: number, size: number) => void;
  /** Câu rỗng khi chưa có dữ liệu — riêng từng màn. */
  emptyText: ReactNode;
  /** Đang có bộ lọc khác mặc định — để chọn câu "rỗng do bộ lọc". */
  isFiltered: boolean;
  /** Bấm "Xoá bộ lọc" ở trạng thái rỗng do bộ lọc. */
  onClearFilters: () => void;
  /**
   * Người dùng bấm tiêu đề cột có `sorter: true`; nhận `truong,asc|desc` theo `key` của cột, `undefined` khi bỏ sắp.
   * Bỏ trống ở màn không cho sắp theo cột.
   */
  onSortChange?: (sort: string | undefined) => void;
  /** `true` = các hàng hiện lệch nhịp ở lần nạp đầu. */
  staggerRows?: boolean;
}

/** Bộ chọn hàng dữ liệu của bảng antd (bỏ hàng đo cột ẩn và hàng rỗng). */
const DATA_ROW_SELECTOR = '.ant-table-tbody > tr.ant-table-row';

/** Đổi lựa chọn sắp của antd thành chuỗi `truong,asc|desc` mà máy chủ nhận; bỏ sắp → `undefined`. */
function toSortParam<T>(sorter: SorterResult<T> | SorterResult<T>[]): string | undefined {
  const single = Array.isArray(sorter) ? sorter[0] : sorter;
  if (!single?.order || single.columnKey === undefined) {
    return undefined;
  }
  const direction = single.order === 'ascend' ? 'asc' : 'desc';
  return `${String(single.columnKey)},${direction}`;
}

/** Bảng antd có sẵn phân trang ở máy chủ, khung xương khi tải, trạng thái lỗi và hai trạng thái rỗng. */
export function ServerTable<T extends object>(props: ServerTableProps<T>) {
  const { page, loading, error, onRetry, onPageChange, emptyText, isFiltered, onClearFilters, onSortChange, staggerRows = false, ...tableProps } = props;
  const { t } = useTranslation('common');
  const rowsRef = useStaggerReveal<HTMLDivElement>(staggerRows && page !== undefined, { selector: DATA_ROW_SELECTOR });
  const { isPhone, isBelowDesktop } = useViewport();
  const { pathname } = useLocation();
  const screen = screenOfPathname(pathname);
  const isPhoneLayout = isPhone && screen !== null && isMobileScreen(screen);
  // Hẹp hơn khổ máy tính: bảng nhiều cột tự cuộn ngang trong khung của nó thay vì đẩy cả trang cuộn ngang. Trừ màn dùng cho
  // điện thoại đang ở khổ điện thoại (trang tự dựng bảng thẻ một cột, chữ phải xuống dòng), trang đã tự đặt `scroll`, và bảng
  // cố định bề rộng cột.
  const scrollInsideTable = isBelowDesktop && !isPhoneLayout && tableProps.scroll === undefined && tableProps.tableLayout !== 'fixed';

  if (error && !page) {
    return (
      <Result
        status="warning"
        title={<MessageText code="MSG-50" reference={isAppError(error) ? error.reference : null} />}
        extra={<Button onClick={onRetry}>{t('action.retry')}</Button>}
      />
    );
  }
  if (loading && !page) {
    return <Skeleton active paragraph={{ rows: 6 }} />;
  }

  const filteredEmpty = (
    <EmptyState
      description={t('table.emptyFiltered')}
      action={<Button onClick={onClearFilters}>{t('action.clearFilters')}</Button>}
    />
  );
  const noDataEmpty = <EmptyState description={emptyText} />;
  const hasRows = page !== undefined && page.meta.totalElements > 0;

  return (
    <div ref={rowsRef}>
      <Table<T>
        {...tableProps}
        scroll={scrollInsideTable ? { x: 'max-content' } : tableProps.scroll}
        dataSource={page?.items ?? []}
        loading={loading}
        locale={{ emptyText: isFiltered ? filteredEmpty : noDataEmpty }}
        pagination={
          hasRows
            ? {
                current: page.meta.page + 1,
                pageSize: page.meta.size,
                total: page.meta.totalElements,
                showSizeChanger: !isPhone,
                // Điện thoại: dạng gọn "‹ 2 / 9 ›" — dãy số trang với nút 44 px không vừa một hàng ở 360 px
                simple: isPhone,
                pageSizeOptions: PAGE_SIZES.map(String),
                showTotal: (total) => t('table.total', { n: total }),
              }
            : false
        }
        onChange={(pagination, _filters, sorter, extra) => {
          if (extra.action === 'sort') {
            onSortChange?.(toSortParam(sorter));
            return;
          }
          const nextSize = pagination.pageSize ?? page?.meta.size ?? PAGE_SIZES[0];
          const sizeChanged = nextSize !== page?.meta.size;
          // Đổi cỡ trang thì về trang đầu, tránh đứng ở trang không còn tồn tại
          const nextPage = sizeChanged ? 0 : (pagination.current ?? 1) - 1;
          onPageChange(nextPage, nextSize);
        }}
      />
    </div>
  );
}
