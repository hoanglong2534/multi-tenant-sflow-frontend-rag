/**
 * Khối "Xem trước nhóm ứng viên" của trang cấu hình bước: cho người cấu hình thấy ngay cấu hình đang soạn sẽ giải ra ai, thay
 * vì phải gửi thử một đơn. Kết luận ra một người (luật chọn không được gọi), nhiều người (cần luật chọn) hay không ai (đơn
 * chuyển cho người dự phòng, kèm gợi ý kiểm tra). Cách "trưởng đơn vị của người gửi" cần chọn một người gửi để thử.
 */
import { Alert, Card, Flex, List, Skeleton, theme, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { UserPicker } from '@/components/form/UserPicker';
import type { ApproverType } from '@/types/enums';

import { useCandidatePreview } from '../api/workflowQueries';
import type { CandidatePreviewInput } from '../types/workflow';
import { mayResolveMany } from '../utils/stepSummary';

/** Chờ người dùng ngừng gõ bao lâu rồi mới tính lại nhóm ứng viên, mili giây. */
const PREVIEW_DELAY_MS = 300;

/** Cấu hình đang soạn của bước — phần quyết định nhóm ứng viên. */
export interface ApproverDraft {
  /** Cách xác định nhóm người xử lý. */
  approverType: ApproverType;
  /** Ngưỡng bậc khi theo cấp bậc. */
  approverRankLevel: number | null;
  /** Người cụ thể. */
  approverUserId: number | null;
  /** Vai trò. */
  approverRoleId: number | null;
  /** Bộ phận. */
  handlingDepartmentId: number | null;
}

/** Props của `CandidatePreviewCard`. */
interface CandidatePreviewCardProps {
  /** Quy trình chứa bước. */
  workflowId: number;
  /** Cấu hình đang soạn. */
  draft: ApproverDraft;
}

/**
 * Cấu hình đã đủ để xem trước chưa — thiếu ô phụ bắt buộc (bậc, người, vai trò, bộ phận) thì chưa gọi.
 * @returns dữ liệu gửi lên, hoặc `null` khi chưa đủ.
 */
function toPreviewInput(draft: ApproverDraft, sampleRequesterId: number | null): CandidatePreviewInput | null {
  const input = { ...draft, sampleRequesterId };
  switch (draft.approverType) {
    case 'DEPARTMENT_MANAGER':
      return sampleRequesterId === null ? null : input;
    case 'RANK_THRESHOLD':
      return draft.approverRankLevel === null ? null : input;
    case 'SPECIFIC_USER':
      return draft.approverUserId === null ? null : input;
    case 'SPECIFIC_ROLE':
      return draft.approverRoleId === null ? null : input;
    case 'DEPARTMENT_POOL':
      return draft.handlingDepartmentId === null ? null : input;
  }
}

/**
 * Trả dữ liệu xem trước sau khi cấu hình đứng yên đủ `delayMs` — tránh gọi máy chủ ở mỗi phím gõ. So sánh bằng chuỗi JSON
 * vì mỗi lần vẽ dựng một đối tượng mới, so đối tượng sẽ đặt lại bộ hẹn giờ mãi.
 */
function useSettledInput(input: CandidatePreviewInput | null, delayMs: number): CandidatePreviewInput | null {
  const key = JSON.stringify(input);
  const [settledKey, setSettledKey] = useState(key);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettledKey(key), delayMs);
    return () => window.clearTimeout(timer);
  }, [key, delayMs]);
  return JSON.parse(settledKey) as CandidatePreviewInput | null;
}

/** Khối xem trước nhóm ứng viên. */
export function CandidatePreviewCard({ workflowId, draft }: CandidatePreviewCardProps) {
  const { t } = useTranslation('e_workflow');
  const { token } = theme.useToken();
  const [sampleRequesterId, setSampleRequesterId] = useState<number | null>(null);
  const isManager = draft.approverType === 'DEPARTMENT_MANAGER';
  const input = useSettledInput(toPreviewInput(draft, isManager ? sampleRequesterId : null), PREVIEW_DELAY_MS);
  const preview = useCandidatePreview(workflowId, input);

  let result;
  if (input === null) {
    result = <Typography.Text type="secondary">{isManager ? t('step.previewManagerHint') : t('step.previewIncomplete')}</Typography.Text>;
  } else if (preview.isLoading) {
    result = <Skeleton active paragraph={{ rows: 2 }} title={false} />;
  } else if (preview.error || !preview.data) {
    result = <Alert type="error" showIcon message={<MessageText code="MSG-50" />} />;
  } else if (preview.data.candidates.length === 0) {
    result = (
      <Alert
        type="warning"
        showIcon
        data-testid="candidate-empty"
        message={t('step.previewEmpty')}
        description={t(`step.previewEmptyHint.${draft.approverType}`, { n: draft.approverRankLevel ?? '' })}
      />
    );
  } else {
    const { candidates } = preview.data;
    const [onlyCandidate] = candidates;
    let conclusion = t('step.previewMany');
    if (candidates.length === 1 && onlyCandidate) {
      conclusion = mayResolveMany(draft.approverType) ? t('step.previewOneButMany', { name: onlyCandidate.fullName }) : t('step.previewOne', { name: onlyCandidate.fullName });
    }
    result = (
      <Flex vertical gap={token.marginXS}>
        <Typography.Text>{t('step.previewCount', { n: candidates.length })}</Typography.Text>
        <List
          size="small"
          data-testid="candidate-list"
          dataSource={candidates}
          renderItem={(person) => (
            <List.Item>
              <Typography.Text>
                {person.fullName}
                <Typography.Text type="secondary">
                  {' · '}
                  {[person.departmentName, person.positionName].filter(Boolean).join(' · ')}
                </Typography.Text>
              </Typography.Text>
            </List.Item>
          )}
        />
        <Typography.Text strong data-testid="candidate-conclusion">
          {conclusion}
        </Typography.Text>
      </Flex>
    );
  }

  return (
    <Card size="small" title={t('step.previewTitle')} style={{ background: token.colorFillQuaternary }} data-testid="candidate-preview">
      <Flex vertical gap={token.marginSM}>
        {isManager ? (
          <Flex vertical gap={token.marginXXS}>
            <Typography.Text type="secondary">{t('step.previewSample')}</Typography.Text>
            <UserPicker
              id="sampleRequester"
              value={sampleRequesterId ?? undefined}
              onChange={(userId) => setSampleRequesterId(userId ?? null)}
              placeholder={t('step.previewSamplePlaceholder')}
              width={280}
            />
          </Flex>
        ) : null}
        {result}
      </Flex>
    </Card>
  );
}
