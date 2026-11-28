/**
 * Hộp xác nhận lưu trữ một quy trình đang dùng: liệt kê trước các mẫu đơn đang gán quy trình (chúng giữ tham chiếu nhưng
 * không xuất bản lại được cho tới khi gán quy trình khác), rồi mới lưu trữ.
 */
import { Alert, Flex, List, Modal, Skeleton, theme, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';

import { useArchiveWorkflow, useAssignedForms } from '../api/workflowQueries';

/** Quy trình sắp lưu trữ. */
export interface ArchiveTarget {
  /** Khoá quy trình. */
  id: number;
  /** Tên quy trình. */
  workflowName: string;
}

/** Props của `ArchiveWorkflowModal`. */
interface ArchiveWorkflowModalProps {
  /** Quy trình cần lưu trữ; `null` = hộp đóng. */
  target: ArchiveTarget | null;
  /** Đóng hộp. */
  onClose: () => void;
}

/** Hộp xác nhận lưu trữ quy trình kèm danh sách mẫu đơn bị ảnh hưởng. */
export function ArchiveWorkflowModal({ target, onClose }: ArchiveWorkflowModalProps) {
  const { t } = useTranslation(['e_workflow', 'common']);
  const { token } = theme.useToken();
  const forms = useAssignedForms(target?.id ?? 0, target !== null);
  const archive = useArchiveWorkflow();

  // Lỗi (ví dụ quy trình vừa bị người khác lưu trữ) do bộ xử lý lỗi chung báo; hộp vẫn mở để người dùng đóng
  const confirm = () => {
    if (!target) return;
    archive.mutate(target.id, { onSuccess: onClose });
  };

  let formList;
  if (forms.isLoading) {
    formList = <Skeleton active paragraph={{ rows: 2 }} title={false} />;
  } else if (forms.error) {
    formList = <Alert type="error" showIcon message={<MessageText code="MSG-50" />} />;
  } else if ((forms.data ?? []).length === 0) {
    formList = <Typography.Text type="secondary">{t('list.archiveNoForms')}</Typography.Text>;
  } else {
    formList = (
      <>
        <Typography.Text strong>{t('list.archiveForms', { n: forms.data?.length ?? 0 })}</Typography.Text>
        <List
          size="small"
          bordered
          data-testid="archive-forms"
          dataSource={forms.data}
          renderItem={(form) => (
            <List.Item>
              {form.formName} ({form.formCode})
            </List.Item>
          )}
        />
      </>
    );
  }

  return (
    <Modal
      open={target !== null}
      title={t('list.archiveTitle', { name: target?.workflowName ?? '' })}
      okText={t('list.archiveOk')}
      cancelText={t('common:action.cancel')}
      okButtonProps={{ danger: true, disabled: forms.isLoading }}
      confirmLoading={archive.isPending}
      onOk={confirm}
      onCancel={onClose}
      destroyOnHidden
    >
      <Flex vertical gap={token.marginSM}>
        <Typography.Paragraph style={{ marginBottom: 0 }}>{t('list.archiveBody')}</Typography.Paragraph>
        {formList}
      </Flex>
    </Modal>
  );
}
