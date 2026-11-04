/**
 * Hộp "Xuất bản mẫu đơn": chạy năm điều kiện ở máy chủ (có trường · đã gán quy trình · quy trình đang dùng · điều kiện của
 * quy trình tìm được trường · còn hạn mức gói) rồi hiện kết quả. Đạt hết thì hỏi xác nhận kèm tóm tắt; thiếu thì liệt kê
 * từng điều kiện còn thiếu kèm liên kết sửa, chỉ có nút "Đã hiểu". Máy chủ vẫn kiểm lại khi bấm Xuất bản. Phiên bản không
 * còn xuất bản được (đang dùng sẵn, hoặc là bản cũ) thì hộp không chạy kiểm mà nói vì sao và phải làm gì.
 */
import { CheckCircleFilled, CloseCircleFilled } from '@ant-design/icons';
import { Alert, Button, Flex, List, Modal, Spin, theme, Typography } from 'antd';
import type { TFunction } from 'i18next';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { isMsgCode } from '@/config/messages';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { isAppError } from '@/lib/api/envelope';

import { useFormTemplate, usePublishCheck, usePublishForm } from '../api/formQueries';
import type { FormDetail, PublishCheck } from '../types/form';
import { conditionText } from '../utils/conditionText';

/** Props của `PublishFormModal`. */
interface PublishFormModalProps {
  /** Phiên bản cần xuất bản; `null` = hộp đóng. */
  formId: number | null;
  /** Đóng hộp. */
  onClose: () => void;
  /** Xuất bản xong; nhận phiên bản vừa xuất bản. */
  onPublished?: (form: FormDetail) => void;
}

/** Chi tiết và liên kết sửa của một điều kiện chưa đạt. */
function FailedCheckDetail({ check, form }: { check: PublishCheck; form: FormDetail }) {
  const { t } = useTranslation('d_form');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const builderLink = <TransitionLink to={screenPath('SCR-42', { formId: form.id })}>{t('publish.fixLayout')}</TransitionLink>;
  const generalLink = <TransitionLink to={screenPath('SCR-41', { formId: form.id })}>{t('publish.fixWorkflow')}</TransitionLink>;
  let detail: ReactNode = null;
  if (check.no === 1) detail = builderLink;
  if (check.no === 2 || check.no === 3) detail = generalLink;
  if (check.no === 4) {
    detail = (
      <Flex vertical gap={token.marginXXS}>
        {(check.missing ?? []).map((item) => (
          <Typography.Text key={`${item.stepOrder}-${item.fieldKey}-${item.condition.value}`} type="secondary">
            {t('publish.missingCondition', { step: item.stepOrder, stepName: item.stepName, condition: conditionText(item.condition, t), field: item.fieldKey })}
          </Typography.Text>
        ))}
        <Flex gap={token.margin}>
          {builderLink}
          {generalLink}
        </Flex>
      </Flex>
    );
  }
  if (check.no === 5 && check.quota) {
    detail = <MessageText code="MSG-43" params={{ tenGoi: check.quota.packageName, hanMuc: check.quota.limit ?? 0, hienTai: check.quota.published }} />;
  }
  return detail;
}

/** Vì sao một phiên bản không xuất bản được nữa. */
type PublishBlock = 'oldVersion' | 'alreadyPublished';

/**
 * Phiên bản này còn xuất bản được không: bản nháp và bản đã thu hồi mà vẫn là bản mới nhất thì được.
 * @returns lý do không xuất bản được, `null` khi được.
 */
function publishBlockOf(form: FormDetail): PublishBlock | null {
  if (form.id !== form.latestVersionId) return 'oldVersion';
  if (form.status === 'PUBLISHED') return 'alreadyPublished';
  return null;
}

/** Câu giải thích khi phiên bản không xuất bản được nữa, kèm lối đi tiếp. */
function PublishBlockedNotice({ block, form, onNavigate }: { block: PublishBlock; form: FormDetail; onNavigate: () => void }) {
  const { t } = useTranslation('d_form');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  if (block === 'alreadyPublished') {
    return <Alert type="info" showIcon data-testid="publish-blocked" message={t('publish.alreadyPublished', { version: form.version, next: form.version + 1 })} />;
  }
  return (
    <Alert
      type="info"
      showIcon
      data-testid="publish-blocked"
      message={t('publish.oldVersion', { version: form.version })}
      description={
        <Flex gap={token.margin} wrap>
          <TransitionLink to={screenPath('SCR-41', { formId: form.latestVersionId })} onClick={onNavigate}>
            {t('editor.openLatest')}
          </TransitionLink>
          <TransitionLink to={screenPath('SCR-44', { formId: form.id })} onClick={onNavigate}>
            {t('editor.openVersions')}
          </TransitionLink>
        </Flex>
      }
    />
  );
}

/** Tên điều kiện xuất bản theo ngôn ngữ giao diện; điều kiện 3 kèm tên quy trình. */
function checkLabel(check: PublishCheck, form: FormDetail, passed: boolean, t: TFunction): string {
  const state = passed ? 'passed' : 'failed';
  return t(`publish.check${check.no}.${state}`, { workflow: form.workflow?.workflowName ?? '', n: check.missing?.length ?? 0 });
}

/** Hộp kiểm và xuất bản một phiên bản mẫu đơn. */
export function PublishFormModal({ formId, onClose, onPublished }: PublishFormModalProps) {
  const { t } = useTranslation(['d_form', 'common']);
  const { token } = theme.useToken();
  const open = formId !== null;
  const form = useFormTemplate(formId);
  const block = form.data ? publishBlockOf(form.data) : null;
  // Chỉ chạy kiểm khi đã biết phiên bản còn xuất bản được — không thì danh sách "đạt hết" làm người dùng tưởng bấm được
  const checks = usePublishCheck(form.data && block === null ? formId : null);
  const publish = usePublishForm();
  // Lỗi máy chủ trả khi bấm Xuất bản — điều kiện đổi sau lần kiểm
  const [rejection, setRejection] = useState<unknown>(null);

  const close = () => {
    setRejection(null);
    onClose();
  };

  const submit = async () => {
    if (formId === null) return;
    try {
      const published = await publish.mutateAsync(formId);
      close();
      onPublished?.(published);
    } catch (error) {
      setRejection(error);
      void checks.refetch();
    }
  };

  // Chưa gán quy trình thì hai điều kiện về quy trình không áp dụng — ẩn để danh sách chỉ còn việc cần làm
  const noWorkflow = checks.data?.some((check) => check.no === 2 && !check.passed) ?? false;
  const results = (checks.data ?? []).filter((check) => !(noWorkflow && (check.no === 3 || check.no === 4)));
  const failed = results.filter((check) => !check.passed);
  const isValid = results.length > 0 && failed.length === 0 && rejection === null;
  const detail = form.data;

  let body: ReactNode;
  if (checks.isLoading || form.isLoading) {
    body = (
      <Flex justify="center" align="center" gap={token.marginSM} style={{ padding: token.paddingLG }}>
        <Spin size="small" />
        <Typography.Text type="secondary">{t('publish.checking')}</Typography.Text>
      </Flex>
    );
  } else if (checks.error || form.error || !detail) {
    body = <Alert type="error" showIcon message={<MessageText code="MSG-50" />} />;
  } else if (block !== null) {
    body = <PublishBlockedNotice block={block} form={detail} onNavigate={close} />;
  } else {
    const rejectionCode = isAppError(rejection) && isMsgCode(rejection.code) ? rejection.code : null;
    const willReplace = detail.publishedVersion !== null && detail.publishedVersion !== detail.version;
    body = (
      <Flex vertical gap={token.margin}>
        {rejectionCode ? <Alert type="error" showIcon message={<MessageText code={rejectionCode} params={isAppError(rejection) ? rejection.params : undefined} />} /> : null}
        {isValid ? (
          <Alert
            type="success"
            showIcon
            data-testid="publish-form-valid"
            message={t('publish.confirm', { name: detail.formName })}
            description={
              <Flex vertical gap={token.marginXXS}>
                <Typography.Text>
                  {t('publish.summary', { fields: detail.fields.length, workflow: detail.workflow?.workflowName ?? '', steps: detail.workflow?.stepCount ?? 0 })}
                </Typography.Text>
                {willReplace ? <Typography.Text type="secondary">{t('publish.replaceNote', { old: detail.publishedVersion, next: detail.version })}</Typography.Text> : null}
              </Flex>
            }
          />
        ) : null}
        {failed.length > 0 ? <Alert type="error" showIcon message={t('publish.invalid', { n: failed.length })} /> : null}
        <List
          size="small"
          bordered
          dataSource={results}
          renderItem={(check) => (
            <List.Item data-testid={check.passed ? 'publish-check-passed' : 'publish-check-failed'}>
              <Flex gap={token.marginXS} align="flex-start" style={{ width: '100%' }}>
                {check.passed ? (
                  <CheckCircleFilled style={{ color: token.colorSuccess, marginTop: 4 }} aria-hidden />
                ) : (
                  <CloseCircleFilled style={{ color: token.colorError, marginTop: 4 }} aria-hidden />
                )}
                <Flex vertical gap={token.marginXXS}>
                  <Typography.Text>{checkLabel(check, detail, check.passed, t)}</Typography.Text>
                  {check.passed ? null : <FailedCheckDetail check={check} form={detail} />}
                </Flex>
              </Flex>
            </List.Item>
          )}
        />
      </Flex>
    );
  }

  const footer = isValid
    ? [
        <Button key="cancel" onClick={close}>
          {t('common:action.cancel')}
        </Button>,
        <Button key="publish" type="primary" loading={publish.isPending} onClick={() => void submit()}>
          {t('publish.publish')}
        </Button>,
      ]
    : [
        <Button key="ok" type="primary" onClick={close}>
          {t('common:action.understood')}
        </Button>,
      ];

  return (
    <Modal open={open} title={t('publish.title', { name: detail?.formName ?? '' })} onCancel={close} footer={footer} width={640} destroyOnHidden>
      {body}
    </Modal>
  );
}
