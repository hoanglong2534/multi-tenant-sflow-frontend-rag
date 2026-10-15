/**
 * SCR-28 khối ② — thử truy cập chéo (EP-01-02, NT-02, FR-76 kịch bản 2): nhập một định danh bất kỳ thuộc doanh nghiệp khác.
 * Truy vấn chỉ chạy trên vùng dữ liệu của phiên nên kết quả là *KHÔNG TÌM THẤY*, kèm vùng dữ liệu đã truy vấn và khẳng định
 * không kết nối sang vùng khác. Câu "không thấy" giống hệt khi định danh không tồn tại — không bao giờ nói "thuộc doanh
 * nghiệp khác", để màn chứng minh cô lập không thành công cụ dò dữ liệu xuyên tenant (02 SCR-28 mục e).
 */
import { Alert, Button, Flex, InputNumber, Result, Select, theme, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';

import { useProbe } from '../api/isolationQueries';
import { PROBE_TYPES, type ProbeType } from '../types/isolation';

import { IsolationBlock } from './IsolationBlock';
import { useTimedAction } from './useTimedAction';

/** Định danh lớn nhất được thử (02 SCR-28 mục d). */
const MAX_PROBE_ID = 9_999_999_999;
/** Bề rộng ô chọn loại đối tượng. */
const TYPE_SELECT_WIDTH = 200;
/** Bề rộng ô nhập định danh. */
const ID_INPUT_WIDTH = 180;

/** Khối ② của cây tenant. */
export function ProbeBlock() {
  const { t } = useTranslation(['common']);
  const { token } = theme.useToken();
  const [type, setType] = useState<ProbeType>('TICKET');
  const [id, setId] = useState<number | null>(null);
  const probe = useProbe();
  const timer = useTimedAction();
  const result = probe.data;

  const run = () => {
    if (id === null) return;
    // Lỗi đã hiện tại chỗ qua `probe.error` — chỉ nuốt để không thành lỗi chưa xử lý
    void timer.run(() => probe.mutateAsync({ type, id })).catch(() => undefined);
  };

  return (
    <IsolationBlock marker="②" title={t('isolation.probe.title')} claim={t('isolation.probe.claim')}>
      <Flex align="flex-end" gap={token.marginSM} wrap>
        <Flex vertical gap={token.marginXXS}>
          <label htmlFor="probe-type">{t('isolation.probe.type')}</label>
          <Select<ProbeType>
            id="probe-type"
            value={type}
            onChange={setType}
            options={PROBE_TYPES.map((value) => ({ value, label: t(`isolation.probe.typeValue.${value}`) }))}
            style={{ width: TYPE_SELECT_WIDTH }}
          />
        </Flex>
        <Flex vertical gap={token.marginXXS}>
          <label htmlFor="probe-id">{t('isolation.probe.id')}</label>
          <InputNumber<number>
            id="probe-id"
            min={1}
            max={MAX_PROBE_ID}
            precision={0}
            value={id}
            onChange={(value) => setId(value)}
            style={{ width: ID_INPUT_WIDTH }}
          />
        </Flex>
        <Button type="primary" disabled={id === null} loading={probe.isPending} onClick={run}>
          {t('isolation.probe.run')}
        </Button>
      </Flex>
      {probe.error ? <Alert type="error" showIcon message={<MessageText code="MSG-50" />} /> : null}
      {result && !probe.isPending ? (
        <Result
          status={result.found ? 'info' : 'error'}
          title={result.found ? t('isolation.probe.ownTenant') : t('isolation.probe.notFound')}
          subTitle={
            <Flex vertical gap={token.marginXXS} data-testid="probe-result">
              {result.found && result.label ? <Typography.Text strong>{result.label}</Typography.Text> : null}
              <span>{t('isolation.probe.queriedDb', { db: result.queriedDatabase })}</span>
              <span>{t('isolation.probe.noOtherDb', { n: result.otherDatabasesTouched })}</span>
              {result.found ? null : <span>{t('isolation.probe.noData')}</span>}
              {timer.elapsedMs !== null ? <Typography.Text type="secondary">{t('isolation.elapsed', { ms: timer.elapsedMs })}</Typography.Text> : null}
            </Flex>
          }
        />
      ) : null}
    </IsolationBlock>
  );
}
