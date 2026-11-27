/**
 * Trang Nhập nhân viên hàng loạt từ tệp bảng tính, ba bước trên một màn: tải tệp mẫu → tải tệp lên và xem trước từng dòng
 * (hợp lệ hay lỗi, kèm lý do) → xác nhận nhập. Không có gì được tạo cho tới khi bấm xác nhận; số dòng hợp lệ vượt hạn mức
 * số người dùng thì không tạo ai. Dữ liệu lấy qua hook ở userQueries.ts.
 */
import { CheckCircleFilled, CloseCircleFilled, DownloadOutlined } from '@ant-design/icons';
import { Alert, App, Button, Checkbox, Flex, Radio, Space, Steps, Table, theme, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { FormActions } from '@/components/form/FormActions';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { FileDropInput } from '@/components/upload/FileDropInput';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { saveFile } from '@/lib/api/download';
import { toXlsxFile } from '@/lib/export/xlsx';
import { BYTES_PER_MB } from '@/utils/file/fileSize';
import { notifier } from '@/components/feedback/notifier';

import { useConfirmImport, useDownloadImportTemplate, usePreviewImport } from '../api/userQueries';
import type { ImportPreview, ImportRow } from '../types/user';

/** Đuôi tệp được nhận. */
const IMPORT_EXTENSIONS = ['xlsx', 'csv'] as const;
/** Dung lượng tối đa của tệp, byte (2 MB). */
const IMPORT_MAX_BYTES = 2 * BYTES_PER_MB;
/** Số dòng mỗi trang của bảng xem trước. */
const PREVIEW_PAGE_SIZE = 50;

/** Cách xử lý khi tệp có dòng lỗi. */
type ErrorHandling = 'skip' | 'cancel';

/** `true` khi số dòng hợp lệ vượt số suất người dùng còn lại của gói. */
function exceedsQuota(preview: ImportPreview): boolean {
  return preview.quota.remaining !== null && preview.validCount > preview.quota.remaining;
}

/** Tệp Excel các dòng lỗi, dựng ở trình duyệt để người dùng sửa ngoài rồi tải lên lại. */
function errorRowsFile(rows: ImportRow[], header: string[]) {
  const cells = rows.map((row) => [row.row, row.username, row.fullName, row.errors.map((error) => error.message).join(' ')]);
  return toXlsxFile([{ name: 'Dòng lỗi', header, rows: cells }], 'dong-loi-nhap-nhan-vien.xlsx');
}

/** Các cột của bảng xem trước. */
function usePreviewColumns(): ColumnsType<ImportRow> {
  const { t } = useTranslation('c_org');
  const { token } = theme.useToken();
  return [
    { key: 'row', title: t('userImport.rowNo'), dataIndex: 'row', width: 90, sorter: (a, b) => a.row - b.row, defaultSortOrder: 'ascend' },
    { key: 'username', title: t('users.username'), dataIndex: 'username', render: (value: string) => <span style={{ fontFamily: token.fontFamilyCode }}>{value}</span> },
    { key: 'fullName', title: t('users.fullName'), dataIndex: 'fullName' },
    {
      key: 'status',
      title: t('userImport.rowStatus'),
      render: (_value, row) =>
        row.valid ? (
          <Typography.Text type="success">
            <CheckCircleFilled /> {t('userImport.valid')}
          </Typography.Text>
        ) : (
          <Flex vertical>
            {row.errors.map((error, index) => (
              <Typography.Text key={index} type="danger">
                <CloseCircleFilled /> {error.message}
              </Typography.Text>
            ))}
          </Flex>
        ),
    },
  ];
}

/** Khối kết quả xem trước: tổng kết, hạn mức, bảng từng dòng. */
function PreviewResult({ preview }: { preview: ImportPreview }) {
  const { t } = useTranslation('c_org');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const columns = usePreviewColumns();
  const [onlyErrors, setOnlyErrors] = useState(false);
  const total = preview.validCount + preview.errorCount;
  const rows = onlyErrors ? preview.rows.filter((row) => !row.valid) : preview.rows;
  const errorHeader = [t('userImport.rowNo'), t('users.username'), t('users.fullName'), t('userImport.rowStatus')];

  return (
    <Flex vertical gap={token.margin}>
      {preview.errorCount === 0 ? (
        <Alert type="success" showIcon message={t('userImport.allValid', { x: preview.validCount, total })} />
      ) : (
        <Alert
          type="warning"
          showIcon
          message={t('userImport.hasErrors', { y: preview.errorCount, x: preview.validCount })}
          action={
            <Space>
              <Button size="small" onClick={() => setOnlyErrors((value) => !value)}>
                {onlyErrors ? t('userImport.showAll') : t('userImport.onlyErrors')}
              </Button>
              <Button size="small" icon={<DownloadOutlined />} onClick={() => void errorRowsFile(preview.rows.filter((row) => !row.valid), errorHeader).then(saveFile)}>
                {t('userImport.downloadErrors')}
              </Button>
            </Space>
          }
        />
      )}
      {preview.quota.remaining !== null ? (
        <Typography.Text data-testid="import-remaining">{t('userImport.remaining', { k: preview.quota.remaining })}</Typography.Text>
      ) : null}
      {exceedsQuota(preview) ? (
        <Alert
          type="error"
          showIcon
          message={
            <MessageText
              code="MSG-112"
              params={{ x: preview.validCount, k: preview.quota.remaining ?? 0, n: preview.quota.current, m: preview.quota.limit ?? 0 }}
            />
          }
          action={<TransitionLink to={screenPath('SCR-66')}>{t('userImport.viewPackage')}</TransitionLink>}
        />
      ) : null}
      <Table<ImportRow>
        rowKey="row"
        size="small"
        columns={columns}
        dataSource={rows}
        pagination={{ pageSize: PREVIEW_PAGE_SIZE, showSizeChanger: false }}
        onRow={(row) => (row.valid ? {} : { style: { background: token.colorErrorBg } })}
      />
    </Flex>
  );
}

/** Trang nhập nhân viên hàng loạt. */
export function EmployeeImportPage() {
  const { t } = useTranslation(['c_org', 'common']);
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const downloadTemplate = useDownloadImportTemplate();
  const previewImport = usePreviewImport();
  const confirmImport = useConfirmImport();
  const [file, setFile] = useState<File | undefined>();
  const [rejectReason, setRejectReason] = useState<'type' | 'size' | null>(null);
  const [errorHandling, setErrorHandling] = useState<ErrorHandling>('skip');
  const [sendMail, setSendMail] = useState(true);
  const preview = previewImport.data;

  let currentStep = 0;
  if (preview) currentStep = 2;
  else if (file) currentStep = 1;

  const chooseFile = (next: File | undefined) => {
    setFile(next);
    setRejectReason(null);
    previewImport.reset();
    confirmImport.reset();
    // Lỗi đọc tệp hiện ngay dưới vùng tải lên qua `previewImport.error`
    if (next) previewImport.mutateAsync(next).catch(() => undefined);
  };

  const blockedByErrors = errorHandling === 'cancel' && (preview?.errorCount ?? 0) > 0;
  const canConfirm = preview !== undefined && preview.validCount > 0 && !exceedsQuota(preview) && !blockedByErrors;

  const confirm = async () => {
    if (!file) return;
    try {
      const result = await confirmImport.mutateAsync({ file, sendMail });
      notifier.showSuccessText(t('userImport.createdSummary', { n: result.created }));
      navigate(`${screenPath('SCR-35')}?sort=createdAt,desc`);
    } catch {
      // Lỗi (vượt hạn mức, tệp đổi cấu trúc) hiện ngay trên trang qua `confirmImport.error`
    }
  };

  const leave = () => navigate(screenPath('SCR-35'));
  const cancel = () => {
    if (!file) {
      leave();
      return;
    }
    modal.confirm({
      title: t('userImport.leaveTitle'),
      content: <MessageText code="MSG-70" />,
      okText: t('userImport.leaveConfirm'),
      cancelText: t('userImport.stay'),
      onOk: leave,
    });
  };

  return (
    <PageContainer>
      <PageHeader title={t('common:screens.SCR-65')} description={t('userImport.description')} />
      <Flex vertical gap={token.marginLG}>
        <Steps
          current={currentStep}
          items={[{ title: t('userImport.step1') }, { title: t('userImport.step2') }, { title: t('userImport.step3') }]}
        />
        <SectionCard title={t('userImport.step1')}>
          <Flex vertical gap={token.marginSM} align="flex-start">
            <Typography.Text>{t('userImport.templateHint')}</Typography.Text>
            <Button
              type={file ? 'default' : 'primary'}
              icon={<DownloadOutlined />}
              loading={downloadTemplate.isPending}
              onClick={() => downloadTemplate.mutateAsync().then(saveFile).catch(() => undefined)}
            >
              {t('userImport.downloadTemplate')}
            </Button>
            <Alert type="info" showIcon message={t('userImport.nothingCreatedYet')} />
          </Flex>
        </SectionCard>
        <SectionCard title={t('userImport.step2')}>
          <Flex vertical gap={token.margin}>
            <FileDropInput
              value={file}
              onChange={chooseFile}
              onReject={(reason) => setRejectReason(reason)}
              extensions={IMPORT_EXTENSIONS}
              maxBytes={IMPORT_MAX_BYTES}
              title={t('userImport.dropTitle')}
              hint={t('userImport.dropHint')}
            />
            {rejectReason === 'size' ? <Alert type="error" showIcon message={<MessageText code="MSG-111" />} /> : null}
            {rejectReason === 'type' ? <Alert type="error" showIcon message={t('userImport.wrongType')} /> : null}
            {previewImport.isPending ? <Typography.Text type="secondary">{t('userImport.reading')}</Typography.Text> : null}
            <FormErrorAlert error={previewImport.error} />
            {preview ? <PreviewResult preview={preview} /> : null}
          </Flex>
        </SectionCard>
        <SectionCard title={t('userImport.step3')}>
          <Flex vertical gap={token.margin}>
            <Radio.Group value={errorHandling} onChange={(event) => setErrorHandling(event.target.value as ErrorHandling)}>
              <Flex vertical gap={token.marginXS}>
                <Radio value="skip">{t('userImport.skipErrors')}</Radio>
                <Radio value="cancel">{t('userImport.cancelAll')}</Radio>
              </Flex>
            </Radio.Group>
            {blockedByErrors ? <Typography.Text type="warning">{t('userImport.fixErrorsFirst')}</Typography.Text> : null}
            <Checkbox checked={sendMail} onChange={(event) => setSendMail(event.target.checked)}>
              {t('userImport.sendMail')}
            </Checkbox>
            <FormErrorAlert error={confirmImport.error} />
            <FormActions>
              <Button onClick={cancel}>{t('common:action.cancel')}</Button>
              <Button type="primary" disabled={!canConfirm} loading={confirmImport.isPending} onClick={() => void confirm()}>
                {t('userImport.confirm', { n: preview?.validCount ?? 0 })}
              </Button>
            </FormActions>
          </Flex>
        </SectionCard>
      </Flex>
    </PageContainer>
  );
}
