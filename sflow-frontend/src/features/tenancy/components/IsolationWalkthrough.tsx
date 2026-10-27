/**
 * Khối trình diễn trên trang Kiểm chứng cô lập: hoạt cảnh theo bước cho thấy một yêu cầu đọc dữ liệu đi tới đúng vùng dữ liệu
 * của doanh nghiệp — mã doanh nghiệp lấy từ mã thông báo (không từ địa chỉ), chọn kết nối riêng của doanh nghiệp, vùng dữ liệu
 * khác không có đường vào, xong yêu cầu thì xoá ngữ cảnh. Chỉ là minh hoạ để thuyết trình; các khối kiểm chứng bên dưới mới gọi
 * máy chủ thật. Người xem tự bấm "Bước tiếp".
 */
import { LockOutlined } from '@ant-design/icons';
import { theme, type GlobalToken } from 'antd';
import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { StepSequence, type SequenceSegment, type SequenceStep } from '@/components/motion/StepSequence';

import { IsolationBlock } from './IsolationBlock';

/** Kích thước sân khấu, điểm ảnh — cố định để các đoạn chuyển động dời đúng chỗ; khung hẹp hơn thì cuộn ngang. */
const STAGE_WIDTH = 760;
const STAGE_HEIGHT = 210;
/** Vị trí, cỡ các khối trên sân khấu, điểm ảnh. */
const BROWSER = { left: 0, top: 55, width: 190, height: 100 };
const FILTER = { left: 280, top: 70, width: 170, height: 70 };
const DB_OWN = { left: 560, top: 10, width: 200, height: 70 };
const DB_OTHER = { left: 560, top: 130, width: 200, height: 70 };
/** Cỡ "gói tin" chạy trên sân khấu, điểm ảnh. */
const PACKET_SIZE = 16;
/** Chỗ đặt gói tin ở đầu (giữa mép phải khối trình duyệt) và hai chặng dời tới bộ lọc, tới vùng dữ liệu riêng. */
const PACKET_START = { left: BROWSER.left + BROWSER.width - PACKET_SIZE / 2, top: BROWSER.top + BROWSER.height / 2 - PACKET_SIZE / 2 };
const TO_FILTER_X = FILTER.left + FILTER.width / 2 - PACKET_START.left - PACKET_SIZE / 2;
const TO_DB_X = DB_OWN.left - PACKET_START.left - PACKET_SIZE / 2;
const TO_DB_Y = DB_OWN.top + DB_OWN.height / 2 - PACKET_START.top - PACKET_SIZE / 2;
/** Biên độ rung của vùng dữ liệu khác khi bị từ chối, điểm ảnh. */
const DENY_SHAKE = [0, -4, 4, -2, 2, 0];

/** Trạng thái đầu của sân khấu — hằng cấp tệp để khung hoạt cảnh không áp lại khi trang vẽ lại. */
const INITIAL: SequenceSegment[] = [
  { target: '[data-part="packet"]', keyframes: { x: 0, y: 0, opacity: 1 } },
  { target: '[data-part="token-glow"]', keyframes: { opacity: 0 } },
  { target: '[data-part="path-strike"]', keyframes: { scaleX: 0 } },
  { target: '[data-part="path"]', keyframes: { opacity: 1 } },
  { target: '[data-part="context"]', keyframes: { opacity: 0, scale: 0.9 } },
  { target: '[data-part="line-filter"]', keyframes: { pathLength: 0 } },
  { target: '[data-part="line-db"]', keyframes: { pathLength: 0 } },
  { target: '[data-part="db-own-glow"]', keyframes: { opacity: 0 } },
  { target: '[data-part="lock"]', keyframes: { opacity: 0, scale: 0.6 } },
  { target: '[data-part="db-other"]', keyframes: { x: 0 } },
];

/** Khoá chữ của từng bước (tên, lời giải thích trong tệp ngôn ngữ), theo thứ tự. */
const STEP_KEYS = ['ready', 'send', 'filter', 'connect', 'deny', 'finish'] as const;

/** Đoạn chuyển động của từng bước, cùng thứ tự với `STEP_KEYS` (bước đầu là lời dẫn, không có đoạn nào). */
const STEP_SEGMENTS: SequenceSegment[][] = [
  [],
  [
    { target: '[data-part="token-glow"]', keyframes: { opacity: 1 }, speed: 'micro' },
    { target: '[data-part="line-filter"]', keyframes: { pathLength: 1 }, speed: 'reveal', at: '<' },
    { target: '[data-part="packet"]', keyframes: { x: TO_FILTER_X }, speed: 'reveal', at: '<' },
  ],
  [
    { target: '[data-part="path-strike"]', keyframes: { scaleX: 1 } },
    { target: '[data-part="path"]', keyframes: { opacity: 0.45 }, at: '<' },
    { target: '[data-part="context"]', keyframes: { opacity: 1, scale: 1 } },
  ],
  [
    { target: '[data-part="line-db"]', keyframes: { pathLength: 1 }, speed: 'reveal' },
    { target: '[data-part="packet"]', keyframes: { x: TO_DB_X, y: TO_DB_Y }, speed: 'reveal', at: '<' },
    { target: '[data-part="db-own-glow"]', keyframes: { opacity: 1 } },
  ],
  [
    { target: '[data-part="lock"]', keyframes: { opacity: 1, scale: 1 } },
    { target: '[data-part="db-other"]', keyframes: { x: DENY_SHAKE }, at: '<' },
  ],
  [
    { target: '[data-part="packet"]', keyframes: { x: 0, y: 0 }, speed: 'reveal' },
    { target: '[data-part="context"]', keyframes: { opacity: 0, scale: 0.9 } },
    { target: '[data-part="db-own-glow"]', keyframes: { opacity: 0 }, at: '<' },
  ],
];

/** Khung một khối trên sân khấu: viền, nền, chữ tiêu đề. */
function boxStyle(token: GlobalToken, place: { left: number; top: number; width: number; height: number }): CSSProperties {
  return {
    position: 'absolute',
    ...place,
    boxSizing: 'border-box',
    padding: token.paddingXS,
    border: `1px solid ${token.colorBorder}`,
    borderRadius: token.borderRadiusLG,
    background: token.colorBgContainer,
    fontSize: token.fontSizeSM,
    display: 'flex',
    flexDirection: 'column',
    gap: token.marginXXS,
  };
}

/** Nhãn nhỏ trong khối (mã thông báo, địa chỉ, ngữ cảnh). */
function Chip({ part, children, style }: { part: string; children: ReactNode; style?: CSSProperties }) {
  const { token } = theme.useToken();
  return (
    <span
      data-part={part}
      style={{
        position: 'relative',
        display: 'inline-block',
        padding: `0 ${token.paddingXXS}px`,
        borderRadius: token.borderRadiusSM,
        background: token.colorFillTertiary,
        fontFamily: token.fontFamilyCode,
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      {children}
    </span>
  );
}

/** Lớp viền màu phủ lên một khối để làm nổi khối đó (hiện bằng độ mờ). */
function Glow({ part, color }: { part: string; color: string }) {
  const { token } = theme.useToken();
  return (
    <span
      data-part={part}
      aria-hidden="true"
      style={{ position: 'absolute', inset: -1, border: `2px solid ${color}`, borderRadius: token.borderRadiusLG, pointerEvents: 'none' }}
    />
  );
}

/** Sân khấu: trình duyệt → bộ lọc → hai vùng dữ liệu, gói tin chạy giữa chúng. */
function Stage({ tenantCode }: { tenantCode: string }) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  const lineStyle = { stroke: token.colorPrimary, strokeWidth: 2, fill: 'none' };
  const filterStartX = BROWSER.left + BROWSER.width;
  const filterY = FILTER.top + FILTER.height / 2;
  const filterEndX = FILTER.left + FILTER.width;
  return (
    <div style={{ position: 'relative', width: STAGE_WIDTH, height: STAGE_HEIGHT }} data-testid="walkthrough-stage">
      <svg width={STAGE_WIDTH} height={STAGE_HEIGHT} style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
        <path data-part="line-filter" d={`M${filterStartX} ${filterY} H${FILTER.left}`} style={lineStyle} />
        <path data-part="line-db" d={`M${filterEndX} ${filterY} C${filterEndX + 50} ${filterY} ${DB_OWN.left - 50} ${DB_OWN.top + DB_OWN.height / 2} ${DB_OWN.left} ${DB_OWN.top + DB_OWN.height / 2}`} style={lineStyle} />
      </svg>

      <div style={boxStyle(token, BROWSER)}>
        <strong>{t('isolation.walkthrough.browser')}</strong>
        <Chip part="token">
          {t('isolation.walkthrough.token', { code: tenantCode })}
          <Glow part="token-glow" color={token.colorPrimary} />
        </Chip>
        <Chip part="path">
          {t('isolation.walkthrough.fakePath')}
          <span
            data-part="path-strike"
            aria-hidden="true"
            style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 2, background: token.colorError, transformOrigin: 'left center' }}
          />
        </Chip>
      </div>

      <div style={boxStyle(token, FILTER)}>
        <strong>{t('isolation.walkthrough.filter')}</strong>
        <Chip part="context" style={{ background: token.colorPrimaryBg, color: token.colorPrimary }}>
          {t('isolation.walkthrough.context', { code: tenantCode })}
        </Chip>
      </div>

      <div style={boxStyle(token, DB_OWN)}>
        <strong>{t('isolation.walkthrough.ownDb', { code: tenantCode })}</strong>
        <span style={{ color: token.colorTextSecondary }}>{t('isolation.walkthrough.ownDbNote')}</span>
        <Glow part="db-own-glow" color={token.colorSuccess} />
      </div>

      <div data-part="db-other" style={boxStyle(token, DB_OTHER)}>
        <strong>{t('isolation.walkthrough.otherDb')}</strong>
        <span style={{ color: token.colorTextSecondary }}>{t('isolation.walkthrough.otherDbNote')}</span>
        <LockOutlined data-part="lock" aria-hidden style={{ position: 'absolute', top: token.paddingXS, right: token.paddingXS, color: token.colorError, fontSize: token.fontSizeLG }} />
      </div>

      <span
        data-part="packet"
        aria-hidden="true"
        style={{ position: 'absolute', ...PACKET_START, width: PACKET_SIZE, height: PACKET_SIZE, borderRadius: '50%', background: token.colorPrimary, boxShadow: `0 0 0 4px ${token.colorPrimaryBg}` }}
      />
    </div>
  );
}

/** Khối trình diễn: yêu cầu đi tới đúng vùng dữ liệu của doanh nghiệp. */
export function IsolationWalkthrough({ tenantCode }: { tenantCode: string }) {
  const { t } = useTranslation('common');
  const steps = useMemo<SequenceStep[]>(
    () =>
      STEP_KEYS.map((key, index) => ({
        title: t(`isolation.walkthrough.steps.${key}.title`),
        description: t(`isolation.walkthrough.steps.${key}.description`, { code: tenantCode }),
        segments: STEP_SEGMENTS[index] ?? [],
      })),
    [t, tenantCode],
  );
  const labels = useMemo(
    () => ({
      previous: t('isolation.walkthrough.previous'),
      next: t('isolation.walkthrough.next'),
      restart: t('isolation.walkthrough.restart'),
      counter: (current: number, total: number) => t('isolation.walkthrough.counter', { current, total }),
    }),
    [t],
  );
  return (
    <IsolationBlock marker="▶" title={t('isolation.walkthrough.title')} claim={t('isolation.walkthrough.claim')}>
      <StepSequence stage={<Stage tenantCode={tenantCode} />} initial={INITIAL} steps={steps} labels={labels} testId="isolation-walkthrough" />
    </IsolationBlock>
  );
}
