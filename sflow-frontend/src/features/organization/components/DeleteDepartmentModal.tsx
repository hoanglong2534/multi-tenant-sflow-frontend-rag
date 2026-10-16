/**
 * Hộp xoá đơn vị của trang Sơ đồ tổ chức, có hai dạng: còn nhân viên hoặc đơn vị con thì là hộp TỪ CHỐI (nêu hai con số,
 * liên kết sang danh sách nhân viên đã lọc và nút mở nhánh con, chỉ có nút "Đã hiểu"); không còn ràng buộc thì là hộp
 * xác nhận xoá. Hai con số đọc sẵn từ cây đơn vị nên không phải hỏi máy chủ trước.
 */
import { Button, Flex, Modal, theme, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { useNotify } from '@/components/feedback/useNotify';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';

import { useDeleteDepartment } from '../api/organizationQueries';
import type { DepartmentNode } from '../types/organization';

/** Props của `DeleteDepartmentModal`. */
interface DeleteDepartmentModalProps {
  /** Đơn vị định xoá; `null` = hộp đóng. */
  department: DepartmentNode | null;
  /** `true` khi được xem danh sách nhân viên — hiện liên kết sang danh sách đã lọc. */
  canViewUsers: boolean;
  /** Đóng hộp. */
  onClose: () => void;
  /** Bấm "Xem đơn vị con" — trang mở nhánh của đơn vị này trên cây. */
  onShowChildren: (department: DepartmentNode) => void;
}

/** Hộp từ chối hoặc xác nhận xoá đơn vị. */
export function DeleteDepartmentModal({ department, canViewUsers, onClose, onShowChildren }: DeleteDepartmentModalProps) {
  const { t } = useTranslation(['c_org', 'common']);
  const { token } = theme.useToken();
  const notify = useNotify();
  const deleteDepartment = useDeleteDepartment();
  const screenPath = useTenantScreenPath();

  if (!department) return null;
  const isBlocked = department.memberCount > 0 || department.childCount > 0;

  const confirmDelete = () => {
    deleteDepartment.mutate(department.id, {
      onSuccess: () => {
        notify.show({ code: 'MSG-03', params: { tenDoiTuong: t('deptDelete.deletedName', { name: department.deptName }) } });
        onClose();
      },
    });
  };

  if (isBlocked) {
    return (
      <Modal
        open
        title={t('deptDelete.blockedTitle')}
        onCancel={onClose}
        footer={
          <Button type="primary" onClick={onClose}>
            {t('common:action.understood')}
          </Button>
        }
      >
        <Flex vertical gap={token.margin}>
          <Typography.Paragraph style={{ marginBottom: 0 }}>
            <MessageText code="MSG-77" params={{ ten: department.deptName, n: department.memberCount, m: department.childCount }} />
          </Typography.Paragraph>
          <Flex gap={token.margin} wrap>
            {canViewUsers && department.memberCount > 0 ? (
              <TransitionLink to={`${screenPath('SCR-35')}?departmentId=${department.id}`}>{t('deptDelete.viewMembers')}</TransitionLink>
            ) : null}
            {department.childCount > 0 ? (
              <Button
                type="link"
                style={{ padding: 0 }}
                onClick={() => {
                  onShowChildren(department);
                  onClose();
                }}
              >
                {t('deptDelete.viewChildren')}
              </Button>
            ) : null}
          </Flex>
        </Flex>
      </Modal>
    );
  }

  return (
    <Modal
      open
      title={t('deptDelete.confirmTitle', { name: department.deptName })}
      onCancel={onClose}
      onOk={confirmDelete}
      okText={t('common:action.delete')}
      okButtonProps={{ danger: true, loading: deleteDepartment.isPending }}
      cancelText={t('common:action.cancel')}
    >
      <Typography.Paragraph style={{ marginBottom: 0 }}>{t('deptDelete.confirmBody')}</Typography.Paragraph>
    </Modal>
  );
}
