/**
 * SCR-28 khối ③ — thử sửa mã doanh nghiệp trên địa chỉ (EP-01-03, BR-16, NFR-11, FR-13 kịch bản 2): gửi lại một yêu cầu
 * đọc dữ liệu mang mã tenant giả trên đường dẫn, giữ nguyên mã thông báo. Hệ thống vẫn phục vụ đúng tenant trong mã thông
 * báo; ba giá trị đặt cạnh nhau: mã trên địa chỉ · mã trong mã thông báo · vùng dữ liệu thực sự dùng.
 */
import { Alert, Button, Descriptions, Flex, Input, theme, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';

import { useCallWithPathTenant } from '../api/isolationQueries';

import { IsolationBlock } from './IsolationBlock';
import { useTimedAction } from './useTimedAction';

/** Định dạng mã tenant: 3–30 ký tự, chữ thường, số, gạch nối, không bắt đầu bằng gạch nối (02 SCR-28 mục d). */
const TENANT_CODE_PATTERN = /^[a-z0-9][a-z0-9-]{2,29}$/;
/** Bề rộng ô nhập mã giả. */
const CODE_INPUT_WIDTH = 240;

/** Props của `PathOverrideBlock`. */
interface PathOverrideBlockProps {
  /** Mã tenant của phiên hiện tại — mã giả phải khác mã này. */
  sessionTenantCode: string;
}

/** Khối ③ của cây tenant. */
export function PathOverrideBlock({ sessionTenantCode }: PathOverrideBlockProps) {
  const { t } = useTranslation(['common']);
  const { token } = theme.useToken();
  const [fakeCode, setFakeCode] = useState('');
  const call = useCallWithPathTenant();
  const timer = useTimedAction();
  const result = call.data;

  const trimmed = fakeCode.trim();
  let inputError: string | null = null;
  if (trimmed && !TENANT_CODE_PATTERN.test(trimmed)) inputError = t('isolation.path.invalidCode');
  else if (trimmed === sessionTenantCode) inputError = t('isolation.path.sameCode');

  const run = () => {
    // Lỗi đã hiện tại chỗ qua `call.error` — chỉ nuốt để không thành lỗi chưa xử lý
    void timer.run(() => call.mutateAsync(trimmed)).catch(() => undefined);
  };

  return (
    <IsolationBlock marker="③" title={t('isolation.path.title')} claim={t('isolation.path.claim')}>
      <Flex align="flex-start" gap={token.marginSM} wrap>
        <Flex vertical gap={token.marginXXS}>
          <label htmlFor="path-tenant-code">{t('isolation.path.code')}</label>
          <Input
            id="path-tenant-code"
            value={fakeCode}
            status={inputError ? 'error' : undefined}
            onChange={(event) => setFakeCode(event.target.value)}
            style={{ width: CODE_INPUT_WIDTH }}
            autoComplete="off"
            spellCheck={false}
          />
          {inputError ? <Typography.Text type="danger">{inputError}</Typography.Text> : null}
        </Flex>
        <Button type="primary" disabled={!trimmed || inputError !== null} loading={call.isPending} onClick={run} style={{ marginTop: token.marginLG }}>
          {t('isolation.path.run')}
        </Button>
      </Flex>
      {call.error ? <Alert type="error" showIcon message={<MessageText code="MSG-50" />} /> : null}
      {result && !call.isPending ? (
        <Flex vertical gap={token.marginXS} data-testid="path-result">
          <Descriptions
            bordered
            size="small"
            column={3}
            layout="vertical"
            items={[
              { key: 'path', label: t('isolation.path.inPath'), children: <Typography.Text code>{result.tenantCodeInPath}</Typography.Text> },
              { key: 'token', label: t('isolation.path.inToken'), children: <Typography.Text code>{result.tenantCodeInToken}</Typography.Text> },
              { key: 'db', label: t('isolation.path.servedDb'), children: <span style={{ fontFamily: token.fontFamilyCode }}>{result.connectedDatabase}</span> },
            ]}
          />
          <Alert
            type={result.pathIgnored ? 'success' : 'error'}
            showIcon
            message={result.pathIgnored ? t('isolation.path.ignored', { tenant: result.servedTenant }) : t('isolation.path.notIgnored')}
          />
          {timer.elapsedMs !== null ? <Typography.Text type="secondary">{t('isolation.elapsed', { ms: timer.elapsedMs })}</Typography.Text> : null}
        </Flex>
      ) : null}
    </IsolationBlock>
  );
}
