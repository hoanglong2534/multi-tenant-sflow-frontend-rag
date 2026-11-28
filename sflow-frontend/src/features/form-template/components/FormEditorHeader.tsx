/**
 * Phần đầu chung của ba trang soạn mẫu đơn (thông tin chung, bố cục, xem trước): tên, trạng thái, phiên bản, thanh bốn bước
 * ① Thông tin ② Bố cục ③ Xem trước ④ Xuất bản và dải báo phiên bản (đang sửa mẫu đơn đang dùng, đang xem bản cũ). Trang
 * quyết định chuyển bước thế nào — trình dựng cần hỏi lưu trước khi rời.
 */
import { Alert, Flex, Steps, theme, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { TitleRise } from '@/components/motion/TitleRise';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { StatusTag } from '@/components/status/StatusTag';
import { FORM_STATUS_TONE } from '@/components/status/statusTones';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';

import type { FormDetail } from '../types/form';
import { baseStatusOf, statusKeyOf } from '../utils/formStatus';

/** Bốn bước soạn mẫu đơn, theo thứ tự trên thanh bước. */
export type FormEditorStep = 'general' | 'builder' | 'preview' | 'publish';

const STEPS: FormEditorStep[] = ['general', 'builder', 'preview', 'publish'];

/** Props của `FormEditorHeader`. */
interface FormEditorHeaderProps {
  /** Phiên bản đang xem; `undefined` khi đang tạo mẫu đơn mới. */
  form: FormDetail | undefined;
  /** Bước của trang hiện tại. */
  current: FormEditorStep;
  /** Bấm một bước khác; bỏ trống thì thanh bước chỉ để xem (đang tạo mới chưa lưu). */
  onStepClick?: (step: FormEditorStep) => void;
  /** Ẩn bước Xuất bản khi người dùng không có quyền xuất bản. */
  canPublish: boolean;
  /** Hiện dải báo phiên bản (mặc định có) — trang xem trước tắt vì đã có dải "đang xem" riêng. */
  showVersionBanner?: boolean;
}

/**
 * Dải báo phiên bản: đang xem bản cũ, đang sửa mẫu đơn đang dùng, hoặc đang soạn bản nháp của mẫu đơn đang dùng. Hai dải
 * sau có liên kết sang trang lịch sử phiên bản để xem lại bản cũ (bản đang dùng khi đang soạn nháp).
 */
function VersionBanner({ form }: { form: FormDetail }) {
  const { t } = useTranslation('d_form');
  const screenPath = useTenantScreenPath();
  const versionsLink = <TransitionLink to={screenPath('SCR-44', { formId: form.id })}>{t('editor.openVersions')}</TransitionLink>;
  if (form.id !== form.latestVersionId) {
    return (
      <Alert
        type="info"
        showIcon
        data-testid="old-version-banner"
        message={t('editor.oldVersion', { version: form.version })}
        action={<TransitionLink to={screenPath('SCR-41', { formId: form.latestVersionId })}>{t('editor.openLatest')}</TransitionLink>}
      />
    );
  }
  if (form.status === 'PUBLISHED') {
    return (
      <Alert
        type="warning"
        showIcon
        data-testid="published-banner"
        message={t('editor.publishedBanner', { next: form.version + 1, n: form.ticketCount, version: form.version })}
        action={form.versionCount > 1 ? versionsLink : undefined}
      />
    );
  }
  if (form.status === 'DRAFT' && form.publishedVersion !== null) {
    return (
      <Alert
        type="info"
        showIcon
        data-testid="draft-banner"
        message={t('editor.draftBanner', { version: form.version, published: form.publishedVersion })}
        action={versionsLink}
      />
    );
  }
  return null;
}

/** Phần đầu của trang soạn mẫu đơn. */
export function FormEditorHeader({ form, current, onStepClick, canPublish, showVersionBanner = true }: FormEditorHeaderProps) {
  const { t } = useTranslation('d_form');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const steps = canPublish ? STEPS : STEPS.filter((step) => step !== 'publish');
  const statusKey = form ? statusKeyOf(form.status, form.archiveReason) : 'DRAFT';
  const canNavigate = form !== undefined && onStepClick !== undefined;

  return (
    <Flex vertical gap={token.margin} style={{ marginBottom: token.margin }}>
      <TitleRise>
        <Flex align="center" gap={token.marginSM} wrap>
          <Typography.Title level={4} style={{ margin: 0 }}>
            {/* Đích của hiệu ứng tên mẫu đơn bay từ danh sách sang */}
            {form ? <span data-shared-target="">{form.formName}</span> : t('general.createTitle')}
          </Typography.Title>
          <StatusTag tone={FORM_STATUS_TONE[baseStatusOf(statusKey)]}>{t(`status.${statusKey}`)}</StatusTag>
          {form ? <Typography.Text type="secondary">{t('editor.versionOf', { version: form.version, code: form.formCode })}</Typography.Text> : null}
          {form && form.versionCount > 1 ? <TransitionLink to={screenPath('SCR-44', { formId: form.id })}>{t('list.versions')}</TransitionLink> : null}
        </Flex>
      </TitleRise>
      <Steps
        size="small"
        type="navigation"
        current={steps.indexOf(current)}
        onChange={canNavigate ? (index) => onStepClick?.(steps[index] ?? current) : undefined}
        items={steps.map((step) => ({ title: t(`editor.step.${step}`), disabled: !canNavigate }))}
      />
      {form && showVersionBanner ? <VersionBanner form={form} /> : null}
    </Flex>
  );
}
