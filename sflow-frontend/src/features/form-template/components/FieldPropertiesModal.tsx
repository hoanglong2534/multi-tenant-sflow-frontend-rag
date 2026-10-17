/**
 * Hộp "Thuộc tính và ràng buộc của trường" mở bằng nút sửa trên thẻ trường — cùng nội dung với cột phải của trình dựng, cho
 * màn hình hẹp hoặc khi muốn sửa rộng rãi hơn. Áp dụng thì đổi trường trên bố cục và đóng hộp; Huỷ thì bỏ thay đổi.
 */
import { Modal } from 'antd';
import { useTranslation } from 'react-i18next';

import type { FieldProperty } from '@/lib/forms/fieldRules';

import type { FieldReference } from '../types/form';
import type { DraftField } from '../utils/fieldDraft';

import { FieldPropertiesForm } from './FieldPropertiesForm';

/** Bề rộng hộp — đủ cho hai ô nhỏ nhất, lớn nhất đứng cạnh nhau. */
const MODAL_WIDTH = 560;

/** Props của `FieldPropertiesModal`. */
interface FieldPropertiesModalProps {
  /** Trường đang sửa; `null` = hộp đóng. */
  field: DraftField | null;
  /** Mã của các trường khác — để báo trùng. */
  otherKeys: ReadonlySet<string>;
  /** Điều kiện quy trình đang dùng trường. */
  references: FieldReference[];
  /** Ô đang bị máy chủ báo sai. */
  serverErrors: FieldProperty[];
  /** Áp dụng thay đổi. */
  onApply: (field: DraftField) => void;
  /** Đóng hộp không đổi gì. */
  onClose: () => void;
}

/** Hộp sửa thuộc tính và ràng buộc của một trường. */
export function FieldPropertiesModal({ field, otherKeys, references, serverErrors, onApply, onClose }: FieldPropertiesModalProps) {
  const { t } = useTranslation('d_form');
  return (
    <Modal open={field !== null} title={t('field.modalTitle', { name: field?.fieldLabel ?? '' })} footer={null} onCancel={onClose} width={MODAL_WIDTH} destroyOnHidden>
      {field ? (
        <FieldPropertiesForm
          field={field}
          otherKeys={otherKeys}
          references={references}
          serverErrors={serverErrors}
          onApply={(updated) => {
            onApply(updated);
            onClose();
          }}
          onCancel={onClose}
        />
      ) : null}
    </Modal>
  );
}
