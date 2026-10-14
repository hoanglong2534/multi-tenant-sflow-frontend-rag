/**
 * SCR-12-M1 · Xác nhận ngừng bán gói dịch vụ · FR-01 · BR-03 · EP-03-05
 * Mở từ SCR-11 (nút *Ngừng bán*) và SCR-12 (bỏ chọn *Đang bán*). Không có ô nhập. Gói ngừng bán biến mất khỏi danh sách
 * chọn khi khởi tạo doanh nghiệp và khi đổi gói, nhưng doanh nghiệp đang dùng vẫn hoạt động bình thường.
 */
import { Modal } from 'antd';
import { Trans, useTranslation } from 'react-i18next';

/** Props của `StopSellingPackageModal`. */
interface StopSellingPackageModalProps {
  /** Đang mở. */
  open: boolean;
  /** Tên gói. */
  packageName: string;
  /** Số doanh nghiệp đang dùng gói. */
  tenantCount: number;
  /** Đang gửi yêu cầu. */
  loading?: boolean;
  /** Bấm *Ngừng bán*. */
  onConfirm: () => void;
  /** Bấm *Huỷ* hoặc đóng. */
  onCancel: () => void;
}

/** Popup xác nhận ngừng bán một gói. */
export function StopSellingPackageModal({ open, packageName, tenantCount, loading, onConfirm, onCancel }: StopSellingPackageModalProps) {
  const { t } = useTranslation('a_platform');
  return (
    <Modal
      open={open}
      title={t('stopSelling.title')}
      okText={t('stopSelling.confirm')}
      cancelText={t('common:action.cancel')}
      okButtonProps={{ danger: true, loading }}
      onOk={onConfirm}
      onCancel={onCancel}
      destroyOnHidden
    >
      <Trans ns="a_platform" i18nKey="stopSelling.body" values={{ ten: packageName, n: tenantCount }} components={{ b: <strong /> }} />
    </Modal>
  );
}
