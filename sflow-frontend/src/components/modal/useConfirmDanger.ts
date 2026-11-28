/**
 * Hộp xác nhận cho thao tác nguy hiểm (xoá, khoá, huỷ, xoá hết): nút đồng ý màu đỏ kèm nút Huỷ — một chỗ cho mọi trang,
 * để các hộp xác nhận cùng kiểu nút và cùng chữ.
 */
import { App } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** Nội dung một hộp xác nhận thao tác nguy hiểm. */
export interface DangerConfirmOptions {
  /** Tiêu đề hộp. */
  title: ReactNode;
  /** Câu hỏi hoặc hậu quả cần người dùng đọc trước khi đồng ý. */
  content: ReactNode;
  /** Chữ nút đồng ý; bỏ trống thì là "Xoá". */
  okText?: string;
  /** Việc làm khi bấm đồng ý; trả Promise thì nút quay chờ tới khi xong rồi hộp mới đóng. */
  onOk: () => unknown;
}

/** Trả hàm mở hộp xác nhận thao tác nguy hiểm. */
export function useConfirmDanger(): (options: DangerConfirmOptions) => void {
  const { modal } = App.useApp();
  const { t } = useTranslation('common');
  return ({ title, content, okText, onOk }) => {
    modal.confirm({
      title,
      content,
      okText: okText ?? t('action.delete'),
      okButtonProps: { danger: true },
      cancelText: t('action.cancel'),
      onOk,
    });
  };
}
