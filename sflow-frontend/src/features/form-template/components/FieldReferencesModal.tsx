/**
 * Hộp cảnh báo trước khi xoá một trường đang được điều kiện quy trình tham chiếu: liệt kê từng điều kiện (quy trình · bước ·
 * điều kiện) và hậu quả. Ba lựa chọn: vẫn xoá (điều kiện sẽ bị đánh dấu lỗi ở trang điều kiện), sửa điều kiện trước (mở
 * trang điều kiện của bước đầu tiên), huỷ.
 */
import { Alert, Button, Modal, Table, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import type { FieldReference } from '../types/form';
import { conditionText } from '../utils/conditionText';
import type { DraftField } from '../utils/fieldDraft';

/** Props của `FieldReferencesModal`. */
interface FieldReferencesModalProps {
  /** Trường định xoá; `null` = hộp đóng. */
  field: DraftField | null;
  /** Điều kiện đang tham chiếu trường. */
  references: FieldReference[];
  /** Bấm "Vẫn xoá". */
  onDeleteAnyway: () => void;
  /** Bấm "Sửa điều kiện trước" — mở trang điều kiện của điều kiện đầu tiên. */
  onEditConditions: (reference: FieldReference) => void;
  /** Đóng hộp không xoá. */
  onClose: () => void;
}

/** Hộp cảnh báo trường đang bị điều kiện quy trình tham chiếu. */
export function FieldReferencesModal({ field, references, onDeleteAnyway, onEditConditions, onClose }: FieldReferencesModalProps) {
  const { t } = useTranslation(['d_form', 'common']);
  const first = references[0];
  return (
    <Modal
      open={field !== null}
      title={t('references.title')}
      onCancel={onClose}
      width={640}
      destroyOnHidden
      footer={[
        <Button key="cancel" onClick={onClose}>
          {t('common:action.cancel')}
        </Button>,
        <Button key="edit" disabled={!first} onClick={() => first && onEditConditions(first)}>
          {t('references.editFirst')}
        </Button>,
        <Button key="delete" danger type="primary" onClick={onDeleteAnyway}>
          {t('references.deleteAnyway')}
        </Button>,
      ]}
    >
      <Typography.Paragraph>{t('references.intro', { label: field?.fieldLabel ?? '', key: field?.fieldKey ?? '', n: references.length })}</Typography.Paragraph>
      <Table<FieldReference>
        size="small"
        pagination={false}
        rowKey={(row) => `${row.stepId}-${row.condition.fieldKey}-${row.condition.value}`}
        dataSource={references}
        columns={[
          { key: 'workflow', title: t('references.workflow'), render: (_value, row) => row.workflowName },
          { key: 'step', title: t('references.step'), render: (_value, row) => t('references.stepText', { n: row.stepOrder, name: row.stepName }) },
          { key: 'condition', title: t('references.condition'), render: (_value, row) => <code>{conditionText(row.condition, t)}</code> },
        ]}
      />
      <Alert type="warning" showIcon style={{ marginTop: 16 }} message={t('references.warning')} />
    </Modal>
  );
}
