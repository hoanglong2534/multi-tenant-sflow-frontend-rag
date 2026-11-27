/**
 * Chân trang của trình dựng mẫu đơn: số lỗi còn lại, nút Xem trước, Lưu, Xuất bản theo quyền và trạng thái.
 */
import { CheckCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { Button, Card, Flex, Space, theme, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { DisabledReason } from '@/components/feedback/DisabledReason';
import { duplicateFieldKeys } from '@/lib/forms/fieldRules';

import { type DraftField } from '../utils/fieldDraft';

/** Thanh dưới cùng: số trường, mã có trùng không, chỉ báo chưa lưu và các nút. */
export function BuilderFooter(props: {
  fields: DraftField[];
  dirty: boolean;
  saving: boolean;
  editable: boolean;
  showPublish: boolean;
  onPreview: () => void;
  onSave: () => void;
  onPublish: () => void;
}) {
  const { t } = useTranslation(['d_form', 'common']);
  const { token } = theme.useToken();
  const hasDuplicates = duplicateFieldKeys(props.fields).size > 0;
  return (
    <Card size="small" style={{ position: 'sticky', bottom: 0, zIndex: 2, marginTop: token.margin }}>
      <Flex justify="space-between" align="center" wrap gap={token.marginSM}>
        <Space size="middle">
          <Typography.Text data-testid="field-total">
            {t('builder.fieldTotal', { n: props.fields.length })}
          </Typography.Text>
          {hasDuplicates ? (
            <Typography.Text type="danger">
              <WarningOutlined aria-hidden /> {t('builder.keysDuplicate')}
            </Typography.Text>
          ) : (
            <Typography.Text type="success">
              <CheckCircleOutlined aria-hidden /> {t('builder.keysUnique')}
            </Typography.Text>
          )}
          {props.dirty ? (
            <Typography.Text type="warning" data-testid="unsaved-indicator">
              {t('builder.unsaved')}
            </Typography.Text>
          ) : null}
        </Space>
        <Space>
          <Button disabled={props.fields.length === 0} onClick={props.onPreview}>
            {t('builder.preview')}
          </Button>
          {props.editable && props.dirty ? (
            <Button type="primary" loading={props.saving} onClick={props.onSave}>
              {t('common:action.save')}
            </Button>
          ) : null}
          {props.editable && !props.dirty ? (
            <DisabledReason reason={t('builder.nothingToSave')}>
              <Button type="primary" disabled>
                {t('common:action.save')}
              </Button>
            </DisabledReason>
          ) : null}
          {props.showPublish ? <Button onClick={props.onPublish}>{t('builder.publish')}</Button> : null}
        </Space>
      </Flex>
    </Card>
  );
}
