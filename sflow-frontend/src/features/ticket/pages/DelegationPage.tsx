/**
 * Trang Uỷ quyền phê duyệt: khai khoảng ngày đi vắng và người xử lý thay. Khối "Tôi uỷ quyền cho người khác" liệt kê uỷ
 * quyền mình đã khai (đang hiệu lực lên đầu, rồi sắp tới, rồi đã kết thúc) với nút sửa, huỷ sớm, xoá; khối "Người khác uỷ
 * quyền cho tôi" chỉ hiện khi có, kèm số bước đã về tay mình (mở danh sách việc chờ tôi xử lý đã lọc). Popup khai / sửa kiểm
 * ở máy chủ: không tự uỷ quyền, ngày hợp lệ, không chồng lấn, không tạo vòng. Dữ liệu lấy qua hook ở delegationQueries.ts.
 */
import { PlusOutlined } from '@ant-design/icons';
import { Alert, App, Button, DatePicker, Flex, Form, Input, Modal, Skeleton, Space, Typography, theme } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/components/feedback/EmptyState';
import { notifier } from '@/components/feedback/notifier';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag, type StatusTone } from '@/components/status/StatusTag';
import { UserAvatar } from '@/components/user/UserAvatar';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { formatDate, API_DATE_FORMAT } from '@/utils/format/dateTime';

import { useCancelDelegation, useDelegationCandidates, useDelegations, useDeleteDelegation, useSaveDelegation } from '../api/delegationQueries';
import { PersonSelect } from '../components/PersonSelect';
import type { DelegationRow, DelegationState } from '../types/request';

/** Màu nhãn trạng thái hiệu lực. */
const STATE_TONE: Record<DelegationState, StatusTone> = { ACTIVE: 'success', UPCOMING: 'info', ENDED: 'neutral', CANCELLED: 'neutral' };
/** Khoảng mặc định khi khai mới: từ hôm nay tới 7 ngày sau. */
const DEFAULT_DAYS = 7;
/** Độ dài tối đa lý do vắng mặt, ký tự. */
const REASON_MAX = 500;
const SEARCH_DEBOUNCE_MS = 300;
const AVATAR_SIZE = 20;

/** Giá trị biểu mẫu khai / sửa uỷ quyền. */
interface DelegationValues {
  /** Người được uỷ quyền. */
  toUserId?: number | null;
  /** Khoảng ngày uỷ quyền có hiệu lực, tính cả hai đầu. */
  range?: [Dayjs, Dayjs] | null;
  /** Lý do vắng mặt. */
  reason?: string;
}

/** Props của `DelegateField`. */
interface DelegateFieldProps {
  /** Khoá người đang chọn — `Form.Item` truyền vào. */
  value?: number | null;
  /** Đổi người chọn — `Form.Item` truyền vào. */
  onChange?: (value: number | null) => void;
  /** Mã ô — `Form.Item` truyền vào. */
  id?: string;
  /** Người đã chọn khi sửa — để ô hiện đúng tên khi danh sách chưa tải; `null` khi khai mới. */
  initial: DelegationRow['toUser'] | null;
}

/** Ô chọn người được uỷ quyền — người đang làm việc, khác chính mình. */
function DelegateField({ value, onChange, id, initial }: DelegateFieldProps) {
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q, SEARCH_DEBOUNCE_MS);
  const candidates = useDelegationCandidates(debouncedQ, true);
  const initialPerson = initial ? { ...initial, departmentName: null, positionName: null, openStepCount: 0 } : null;
  return <PersonSelect id={id} value={value} onChange={onChange} people={candidates.data ?? []} loading={candidates.isFetching} onSearch={setQ} initialPerson={initialPerson} />;
}

/** Props của `DelegationModal`. */
interface DelegationModalProps {
  /** Đang mở. */
  open: boolean;
  /** Uỷ quyền đang sửa; `null` khi khai mới. */
  editing: DelegationRow | null;
  /** Đóng popup. */
  onClose: () => void;
}

/** Popup khai mới hoặc sửa một uỷ quyền. */
function DelegationModal({ open, editing, onClose }: DelegationModalProps) {
  const { t } = useTranslation(['f_ticket', 'common']);
  const { token } = theme.useToken();
  const [form] = Form.useForm<DelegationValues>();
  const applyFieldErrors = useServerFieldErrors(form);
  const save = useSaveDelegation();

  useEffect(() => {
    if (!open) return;
    const today = dayjs();
    form.setFieldsValue(
      editing
        ? { toUserId: editing.toUser.id, range: [dayjs(editing.fromDate), dayjs(editing.toDate)], reason: editing.reason ?? '' }
        : { toUserId: null, range: [today, today.add(DEFAULT_DAYS, 'day')], reason: '' },
    );
  }, [open, editing, form]);

  const close = () => {
    save.reset();
    onClose();
  };
  const submit = ({ toUserId, range, reason }: DelegationValues) => {
    const input = {
      toUserId: toUserId ?? 0,
      fromDate: range?.[0]?.format(API_DATE_FORMAT) ?? '',
      toDate: range?.[1]?.format(API_DATE_FORMAT) ?? '',
      reason: reason?.trim() || null,
    };
    save.mutate({ id: editing?.id ?? null, input }, { onSuccess: close, onError: applyFieldErrors });
  };

  return (
    <Modal
      open={open}
      title={t(editing ? 'delegation.editTitle' : 'delegation.createTitle')}
      onCancel={close}
      destroyOnHidden
      maskClosable={!save.isPending}
      footer={
        <Flex justify="flex-end" gap={token.marginSM}>
          <Button onClick={close} disabled={save.isPending}>
            {t('common:action.cancel')}
          </Button>
          <Button type="primary" loading={save.isPending} onClick={() => form.submit()} data-testid="delegation-save">
            {t('common:action.save')}
          </Button>
        </Flex>
      }
    >
      {editing ? <Alert type="info" showIcon style={{ marginBottom: token.margin }} message={t('delegation.editNote')} /> : null}
      <FormErrorAlert error={save.error} />
      <Form form={form} layout="vertical" onFinish={submit} requiredMark>
        <Form.Item name="toUserId" label={t('delegation.toUser')} rules={[{ required: true, message: t('assign.receiverRequired') }]}>
          <DelegateField initial={editing?.toUser ?? null} />
        </Form.Item>
        <Form.Item name="range" label={t('delegation.range')} rules={[{ required: true, message: t('delegation.rangeRequired') }]}>
          <DatePicker.RangePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="reason" label={t('delegation.reason')} rules={[{ max: REASON_MAX, message: t('decision.commentMax', { max: REASON_MAX }) }]}>
          <Input maxLength={REASON_MAX} showCount />
        </Form.Item>
      </Form>
    </Modal>
  );
}

/** Props của `DelegationItem`. */
interface DelegationItemProps {
  /** Uỷ quyền. */
  row: DelegationRow;
  /** `given` = mình uỷ quyền cho người khác (có nút sửa, huỷ, xoá); `received` = người khác uỷ quyền cho mình. */
  direction: 'given' | 'received';
  /** Mở popup sửa. */
  onEdit: () => void;
}

/** Một dòng uỷ quyền: trạng thái, khoảng ngày, người kia, lý do, số bước đã chuyển và các nút. */
function DelegationItem({ row, direction, onEdit }: DelegationItemProps) {
  const { t } = useTranslation(['f_ticket', 'common']);
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const screenPath = useTenantScreenPath();
  const cancel = useCancelDelegation();
  const remove = useDeleteDelegation();
  const other = direction === 'given' ? row.toUser : row.fromUser;
  const isLive = row.state === 'ACTIVE' || row.state === 'UPCOMING';
  const canDelete = row.state === 'UPCOMING' && row.delegatedStepCount === 0;

  const confirmCancel = () =>
    modal.confirm({
      title: t('delegation.cancelTitle'),
      content: t('delegation.cancelConfirm', { name: row.toUser.fullName }),
      okText: t('delegation.cancelEarly'),
      cancelText: t('common:action.cancel'),
      onOk: () => cancel.mutateAsync(row.id),
    });
  const confirmDelete = () =>
    modal.confirm({
      title: t('delegation.deleteTitle'),
      content: t('delegation.deleteConfirm'),
      okText: t('common:action.delete'),
      okButtonProps: { danger: true },
      cancelText: t('common:action.cancel'),
      onOk: async () => {
        await remove.mutateAsync(row.id);
        notifier.show({ code: 'MSG-03', params: { tenDoiTuong: t('delegation.objectName') } });
      },
    });

  const stepsText = t('delegation.steps', { n: row.delegatedStepCount });
  return (
    <Flex vertical gap={token.marginXXS} style={{ paddingBlock: token.paddingSM, borderBottom: `1px solid ${token.colorBorderSecondary}` }} data-testid="delegation-row" data-state={row.state}>
      <Flex justify="space-between" align="center" wrap gap={token.marginXS}>
        <Space size={token.marginXS} wrap>
          <Typography.Text strong>
            {formatDate(row.fromDate)} – {formatDate(row.toDate)}
          </Typography.Text>
          <Typography.Text>{direction === 'given' ? '→' : '←'}</Typography.Text>
          <UserAvatar fullName={other.fullName} avatarUrl={other.avatarUrl} size={AVATAR_SIZE} />
          <Typography.Text>{other.fullName}</Typography.Text>
          <StatusTag tone={STATE_TONE[row.state]}>{t(`delegation.state.${row.state}`)}</StatusTag>
        </Space>
        {direction === 'given' && isLive ? (
          <Space>
            {row.state === 'ACTIVE' ? <Button onClick={confirmCancel}>{t('delegation.cancelEarly')}</Button> : null}
            <Button onClick={onEdit}>{t('delegation.edit')}</Button>
            {canDelete ? (
              <Button danger onClick={confirmDelete}>
                {t('common:action.delete')}
              </Button>
            ) : null}
          </Space>
        ) : null}
      </Flex>
      {row.reason ? <Typography.Text type="secondary">“{row.reason}”</Typography.Text> : null}
      {direction === 'received' && row.state === 'ACTIVE' ? <Typography.Text>{t('delegation.actingNote', { name: row.fromUser.fullName })}</Typography.Text> : null}
      {direction === 'given' && row.toUserLocked && isLive ? <Alert type="warning" showIcon message={t('delegation.lockedWarning', { name: row.toUser.fullName })} /> : null}
      <Typography.Text type="secondary">
        {direction === 'received' && row.delegatedStepCount > 0 ? (
          <TransitionLink to={`${screenPath('SCR-53')}?tab=assigned&delegationId=${row.id}`}>{stepsText}</TransitionLink>
        ) : (
          stepsText
        )}
      </Typography.Text>
    </Flex>
  );
}

/** Trang uỷ quyền phê duyệt. */
export function DelegationPage() {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const delegations = useDelegations();
  const [editing, setEditing] = useState<DelegationRow | null>(null);
  const [isModalOpen, setModalOpen] = useState(false);
  const given = delegations.data?.given ?? [];
  const received = delegations.data?.received ?? [];

  const openCreate = () => {
    setEditing(null);
    setModalOpen(true);
  };
  const openEdit = (row: DelegationRow) => {
    setEditing(row);
    setModalOpen(true);
  };
  const createButton = (
    <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
      {t('delegation.create')}
    </Button>
  );

  return (
    <PageContainer>
      <PageHeader title={t('common:screens.SCR-57')} extra={createButton} />
      <QueryStateView isLoading={false} error={delegations.error} onRetry={() => void delegations.refetch()}>
        {delegations.isLoading ? (
          <Skeleton active paragraph={{ rows: 6 }} />
        ) : (
          <Flex vertical gap={token.margin}>
            <SectionCard title={t('delegation.givenTitle')}>
              {given.length === 0 ? (
                <EmptyState description={<span data-testid="delegation-empty">{t('delegation.empty')}</span>} action={createButton} />
              ) : (
                given.map((row) => <DelegationItem key={row.id} row={row} direction="given" onEdit={() => openEdit(row)} />)
              )}
            </SectionCard>
            {received.length > 0 ? (
              <SectionCard title={t('delegation.receivedTitle')}>
                {received.map((row) => (
                  <DelegationItem key={row.id} row={row} direction="received" onEdit={() => undefined} />
                ))}
              </SectionCard>
            ) : null}
          </Flex>
        )}
      </QueryStateView>
      <DelegationModal open={isModalOpen} editing={editing} onClose={() => setModalOpen(false)} />
    </PageContainer>
  );
}
