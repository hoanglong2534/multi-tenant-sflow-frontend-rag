/**
 * Trang Danh sách đơn: các tab "Đơn tôi gửi", "Chờ tôi xử lý", "Liên quan tới tôi" và tab thứ tư "Đơn của đơn vị" (trưởng
 * đơn vị) hoặc "Toàn bộ đơn" (người xem được mọi đơn). Mỗi dòng ba tầng: mã đơn và chỉ báo hạn · loại đơn, người gửi, thời
 * điểm · bước đang xử lý và người đang giữ. Bộ lọc, tab, trang nằm trên địa chỉ trang; đổi tab giữ nguyên bộ lọc phụ.
 * Ở tab "Chờ tôi xử lý" mỗi dòng có nút duyệt nhanh mở popup duyệt mà không phải vào trang chi tiết; tab này còn lọc được
 * các bước về tay mình do một uỷ quyền (mở từ trang Uỷ quyền). Các trang báo cáo mở trang này kèm bộ lọc riêng (người xử lý,
 * khoảng ngày kết thúc, khoảng thời gian xử lý) — các bộ lọc đó chỉ hiện thành chip gỡ được. Trên điện thoại mỗi đơn là
 * một thẻ ba tầng (bảng một cột, ẩn tiêu đề), ô tìm nằm ngoài, các bộ lọc và cách sắp xếp gom vào ngăn kéo. Dữ liệu lấy qua
 * hook ở ticketQueries.ts.
 */
import { CheckCircleFilled, ClockCircleOutlined, ExclamationCircleFilled } from '@ant-design/icons';
import { Button, Checkbox, DatePicker, Flex, Modal, Select, Space, Tabs, TreeSelect, Typography, theme } from 'antd';
import type { TFunction } from 'i18next';
import type { ColumnsType } from 'antd/es/table';
import dayjs, { type Dayjs } from 'dayjs';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { ExportButton } from '@/components/data-table/ExportButton';
import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { PhoneSortSelect } from '@/components/data-table/PhoneSortSelect';
import { SearchInput } from '@/components/data-table/SearchInput';
import { ServerTable } from '@/components/data-table/ServerTable';
import { useTableParams } from '@/components/data-table/useTableParams';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { DEPARTMENT_TREE_POPUP, managedBranches, toDepartmentOptions } from '@/components/org/departmentOptions';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useViewport } from '@/hooks/useViewport';
import { useDirectoryDepartmentTree } from '@/lib/directory/orgDirectoryQueries';
import { useSessionStore } from '@/lib/store/sessionStore';
import { PROCESSING_DURATION_BUCKETS, TICKET_STATUSES, type ProcessingDurationBucket, type TicketStatus } from '@/types/enums';
import { formatDate, formatRelativeTime, toApiDate } from '@/utils/format/dateTime';

import { ticketApi } from '../api/ticketApi';
import { useFormCatalog, useTicket, useTicketCount, useTicketList } from '../api/ticketQueries';
import { AssignedReminder } from '../components/AssignedReminder';
import { ApproveStepModal } from '../components/StepDecisionModals';
import { DeadlineTag, PriorityTag, TicketStatusTag } from '../components/TicketTags';
import type { TicketListQuery, TicketRow, TicketScope } from '../types/ticket';

/** Khai báo bộ lọc của trang — tên trên địa chỉ trang. */
const FILTERS = {
  tab: 'text',
  q: 'text',
  status: 'list',
  categoryId: 'list',
  formId: 'list',
  from: 'text',
  to: 'text',
  departmentId: 'list',
  overdue: 'text',
  delegationId: 'text',
  awaiting: 'text',
  handledBy: 'text',
  handledName: 'text',
  handledFrom: 'text',
  handledTo: 'text',
  completedFrom: 'text',
  completedTo: 'text',
  duration: 'text',
  sort: 'text',
} as const;
/** Các bộ lọc mà trang báo cáo gắn khi mở danh sách — xoá cùng lúc với "Xoá bộ lọc". */
const REPORT_FILTERS_CLEARED = {
  handledBy: undefined,
  handledName: undefined,
  handledFrom: undefined,
  handledTo: undefined,
  completedFrom: undefined,
  completedTo: undefined,
  duration: undefined,
};
/** Giá trị bộ lọc "chỉ quá hạn" trên địa chỉ. */
const OVERDUE_ON = '1';
/** Giá trị tham số `awaiting` trên địa chỉ khi đang xem các đơn chờ chính mình giao việc. */
const AWAITING_ON = '1';
const FILTER_WIDTH = 200;
const API_DATE = 'YYYY-MM-DD';
/** Số ngày của hai nút nhanh "7 ngày", "30 ngày". */
const QUICK_RANGES = [7, 30];

/** Đổi danh sách chuỗi trên địa chỉ thành danh sách số, bỏ giá trị sai. */
function toIds(values: string[]): number[] {
  return values.map((value) => Number.parseInt(value, 10)).filter((value) => Number.isInteger(value));
}

/** Khoảng thời gian xử lý trên địa chỉ; giá trị lạ thì bỏ. */
function toDurationBucket(value: string | undefined): ProcessingDurationBucket | undefined {
  return PROCESSING_DURATION_BUCKETS.find((bucket) => bucket === value);
}

/** Một số nguyên trên địa chỉ; giá trị sai thì bỏ. */
function toId(value: string | undefined): number | undefined {
  const id = value ? Number.parseInt(value, 10) : Number.NaN;
  return Number.isInteger(id) ? id : undefined;
}

/** Hai đầu khoảng ngày thành chữ `01/10/2026 – 18/10/2026`; thiếu một đầu thì chỉ hiện đầu còn lại. */
function rangeText(from: string | undefined, to: string | undefined): string {
  return [from, to].map((day) => (day ? formatDate(day) : '…')).join(' – ');
}

/** Lọc bỏ trạng thái lạ trên địa chỉ. */
function toStatuses(values: string[]): TicketStatus[] {
  return values.filter((value): value is TicketStatus => (TICKET_STATUSES as readonly string[]).includes(value));
}

/** Ai đang giữ bước hiện tại; chưa ai giữ thì nói đơn đang chờ gì để người xem biết vì sao. */
function holderTextOf(row: TicketRow, t: TFunction): string {
  if (row.assignee) return row.assignee.fullName;
  if (row.currentStep?.assignedByRule === 'QUEUE') return t('list.waitingQueue');
  if (row.currentStep?.assignedByRule === 'MANUAL') return t('list.waitingManual');
  return t('list.noHolder');
}

/**
 * Ô đơn ba tầng: mã đơn kèm chỉ báo hạn · loại đơn, người gửi, thời điểm · bước đang xử lý và người giữ.
 * @param tags nhãn đặt cạnh mã đơn ở tầng đầu — thẻ đơn trên điện thoại đưa trạng thái lên đây.
 */
function TicketCell({ row, tags }: { row: TicketRow; tags?: ReactNode }) {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const language = useSessionStore((state) => state.language);
  const screenPath = useTenantScreenPath();
  const isDraft = row.status === 'DRAFT';
  const target = isDraft ? screenPath('SCR-52', { ticketId: row.id }) : screenPath('SCR-54', { ticketId: row.id });
  const sentText = row.submittedAt ? t('list.sent', { time: formatRelativeTime(row.submittedAt, language) }) : t('list.edited', { time: formatRelativeTime(row.updatedAt, language) });
  let signal = null;
  if (row.overdue === 'OVERDUE') signal = <ExclamationCircleFilled aria-label={t('list.overdueIcon')} style={{ color: token.colorError }} />;
  else if (row.overdue === 'NEAR') signal = <ClockCircleOutlined aria-label={t('list.nearIcon')} style={{ color: token.colorWarning }} />;
  const holder = holderTextOf(row, t);
  return (
    <Flex vertical gap={2} data-testid="ticket-row">
      <Space size={token.marginXS} wrap>
        {signal}
        <TransitionLink to={target} style={{ fontFamily: token.fontFamilyCode }} shared={!isDraft}>
          {row.ticketCode ?? t('list.draftCode')}
        </TransitionLink>
        {tags}
      </Space>
      <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
        {/* Máy chủ có lúc trả dòng thiếu mẫu đơn, người gửi — hiện "—" để cả danh sách không sập (EP-08-08) */}
        {row.form?.formName ?? '—'} · {row.creator?.fullName ?? '—'} · {sentText}
      </Typography.Text>
      {row.currentStep && row.status === 'PENDING' ? (
        <Typography.Text style={{ fontSize: token.fontSizeSM }}>
          {t('list.at', { k: row.currentStep.stepNo, n: row.currentStep.stepCount, step: row.currentStep.stepName })} — {holder}
        </Typography.Text>
      ) : null}
      {row.lastRevisionComment ? (
        <Typography.Text type="warning" style={{ fontSize: token.fontSizeSM }}>
          “{row.lastRevisionComment}”
        </Typography.Text>
      ) : null}
    </Flex>
  );
}

/** Ô hạn: còn bao lâu / quá hạn bao lâu với đơn đang chờ; ngày xong với đơn đã kết thúc; số lần hiệu chỉnh còn lại. */
function DeadlineCell({ row, now }: { row: TicketRow; now: number }) {
  const { t } = useTranslation('f_ticket');
  if (row.status === 'PENDING' && row.dueDate) return <DeadlineTag dueDate={row.dueDate} isNear={row.overdue === 'NEAR'} now={now} />;
  if (row.status === 'REVISION_REQUESTED') return <Typography.Text type="warning">{t('list.revisionsLeft', { n: row.revisionsLeft })}</Typography.Text>;
  if (row.completedAt) return <Typography.Text type="secondary">{t('deadline.doneOn', { date: formatDate(row.completedAt) })}</Typography.Text>;
  return null;
}

/**
 * Nút trên dòng: duyệt nhanh việc đang chờ mình (chỉ ở tab "Chờ tôi xử lý"); với người gửi thì tiếp tục soạn nháp, sửa và
 * gửi lại đơn chờ hiệu chỉnh.
 */
function RowAction({ row, onQuickApprove }: { row: TicketRow; onQuickApprove: ((ticketId: number) => void) | null }) {
  const { t } = useTranslation('f_ticket');
  const userId = useSessionStore((state) => state.user?.id);
  const screenPath = useTenantScreenPath();
  const { isPhone } = useViewport();
  const isMine = row.status === 'PENDING' && row.assignee?.id === userId;
  if (onQuickApprove && isMine) {
    return (
      <Button size={isPhone ? 'middle' : 'small'} onClick={() => onQuickApprove(row.id)} data-testid="quick-approve">
        {t('list.quickApprove')}
      </Button>
    );
  }
  if (row.creator?.id !== userId) return null;
  if (row.status === 'DRAFT') return <TransitionLink to={screenPath('SCR-52', { ticketId: row.id })}>{t('list.continueDraft')}</TransitionLink>;
  if (row.status === 'REVISION_REQUESTED') return <TransitionLink to={screenPath('SCR-55', { ticketId: row.id })}>{t('list.resubmit')}</TransitionLink>;
  return null;
}

/**
 * Popup duyệt nhanh một đơn từ danh sách: tải chi tiết đơn rồi mở popup duyệt. Đơn không duyệt nhanh được (người khác vừa
 * xử lý, hoặc bước cần thao tác khác ở trang chi tiết) thì báo lý do và cho mở đơn — không im lặng như chưa bấm.
 */
function QuickApprove({ ticketId, onClose }: { ticketId: number; onClose: () => void }) {
  const { t } = useTranslation(['f_ticket', 'common']);
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const ticketQuery = useTicket(ticketId);
  const ticket = ticketQuery.data;
  // Chốt hộp nào ở lần nạp đầu: duyệt xong thì đơn nạp lại hết quyền duyệt — đổi hộp lúc đó sẽ tháo hộp duyệt trước khi nó
  // kịp tự đóng, và hộp "không duyệt được" hiện nhầm
  const [canApproveAtOpen, setCanApproveAtOpen] = useState<boolean | null>(null);
  if (ticket && canApproveAtOpen === null) setCanApproveAtOpen(ticket.allowedActions.includes('APPROVE'));
  if (!ticket || canApproveAtOpen === null) return null;
  if (canApproveAtOpen) return <ApproveStepModal ticket={ticket} open onClose={onClose} />;
  const openTicket = () => {
    onClose();
    navigate(screenPath('SCR-54', { ticketId }));
  };
  return (
    <Modal
      open
      title={t('list.quickApproveUnavailableTitle')}
      onCancel={onClose}
      footer={[
        <Button key="close" onClick={onClose}>
          {t('common:action.close')}
        </Button>,
        <Button key="open" type="primary" onClick={openTicket}>
          {t('list.openTicket')}
        </Button>,
      ]}
    >
      <Typography.Paragraph data-testid="quick-approve-unavailable">{t('list.quickApproveUnavailable')}</Typography.Paragraph>
    </Modal>
  );
}

/** Nhãn trạng thái và độ ưu tiên của đơn. */
function StatusTags({ row }: { row: TicketRow }) {
  return (
    <Space size={4} wrap>
      <TicketStatusTag status={row.status} />
      <PriorityTag priority={row.priority} />
    </Space>
  );
}

/**
 * Thẻ đơn trên điện thoại (bảng một cột): ba tầng của ô đơn với trạng thái cạnh mã đơn, rồi một dòng hạn và nút trên dòng.
 */
function PhoneTicketCard({ row, now, onQuickApprove }: { row: TicketRow; now: number; onQuickApprove: ((ticketId: number) => void) | null }) {
  const { token } = theme.useToken();
  return (
    <Flex vertical gap={token.marginXS}>
      <TicketCell row={row} tags={<StatusTags row={row} />} />
      <Flex justify="space-between" align="center" gap={token.marginSM} wrap>
        <DeadlineCell row={row} now={now} />
        <RowAction row={row} onQuickApprove={onQuickApprove} />
      </Flex>
    </Flex>
  );
}

/** Các cột của bảng đơn; trên điện thoại chỉ một cột thẻ đơn. */
function useColumns(now: number, onQuickApprove: ((ticketId: number) => void) | null, isPhone: boolean): ColumnsType<TicketRow> {
  const { t } = useTranslation('f_ticket');
  if (isPhone) {
    return [{ key: 'card', title: t('list.ticket'), render: (_value, row) => <PhoneTicketCard row={row} now={now} onQuickApprove={onQuickApprove} /> }];
  }
  return [
    { key: 'submittedAt', title: t('list.ticket'), sorter: true, render: (_value, row) => <TicketCell row={row} /> },
    {
      key: 'priority',
      title: t('list.status'),
      sorter: true,
      width: 170,
      render: (_value, row) => <StatusTags row={row} />,
    },
    { key: 'dueDate', title: t('list.deadline'), sorter: true, width: 150, render: (_value, row) => <DeadlineCell row={row} now={now} /> },
    { key: 'actions', title: t('list.actions'), width: 140, render: (_value, row) => <RowAction row={row} onQuickApprove={onQuickApprove} /> },
  ];
}

/** Các tab người xem có được, theo quyền. */
function useAvailableTabs(): TicketScope[] {
  const canViewOwn = usePermission('TICKET_VIEW_OWN');
  const canViewAll = usePermission('TICKET_VIEW_ALL');
  const canViewDept = usePermission('TICKET_VIEW_DEPT');
  const managed = useSessionStore((state) => state.managedDepartmentIds);
  const tabs: TicketScope[] = [];
  if (canViewOwn) tabs.push('mine');
  tabs.push('assigned', 'related');
  if (canViewAll) tabs.push('all');
  else if (canViewDept && managed.length > 0) tabs.push('department');
  return tabs;
}

/** Trang danh sách đơn. */
export function TicketListPage() {
  const { t } = useTranslation(['f_ticket', 'common']);
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const canCreate = usePermission('TICKET_CREATE');
  const canExport = usePermission('REPORT_EXPORT');
  const managed = useSessionStore((state) => state.managedDepartmentIds);
  const params = useTableParams(FILTERS);
  const { isPhone } = useViewport();
  const tabs = useAvailableTabs();
  const assignedCount = useTicketCount('assigned', {});
  const now = useMemo(() => Date.now(), []);
  const [quickApproveId, setQuickApproveId] = useState<number | null>(null);

  // Chưa chọn tab: có việc đang chờ thì mở "Chờ tôi xử lý", không thì "Đơn tôi gửi"
  const requestedTab = tabs.find((tab) => tab === params.filters.tab);
  let scope: TicketScope | null = requestedTab ?? null;
  if (scope === null && assignedCount.isFetched) {
    const fallback = tabs.includes('mine') ? 'mine' : 'related';
    scope = (assignedCount.data ?? 0) > 0 ? 'assigned' : fallback;
  }
  const isWideTab = scope === 'department' || scope === 'all';
  const departmentIds = isWideTab ? toIds(params.filters.departmentId) : [];
  const delegationId = scope === 'assigned' ? toId(params.filters.delegationId) : undefined;
  // Bấm "Xem các đơn" ở dải nhắc: mục chờ tôi xử lý chuyển sang các đơn đang chờ chính mình giao việc
  const awaitingMyAssignment = scope === 'assigned' && params.filters.awaiting === AWAITING_ON;
  const handledBy = toId(params.filters.handledBy);
  const duration = toDurationBucket(params.filters.duration);

  const query: TicketListQuery = {
    page: params.page,
    size: params.size,
    q: params.filters.q,
    status: toStatuses(params.filters.status),
    categoryId: toIds(params.filters.categoryId),
    formId: toIds(params.filters.formId),
    submittedFrom: params.filters.from,
    submittedTo: params.filters.to,
    departmentId: departmentIds.length > 0 ? departmentIds : undefined,
    overdueOnly: params.filters.overdue === OVERDUE_ON,
    delegationId,
    awaitingMyAssignment: awaitingMyAssignment || undefined,
    handledBy,
    handledFrom: handledBy === undefined ? undefined : params.filters.handledFrom,
    handledTo: handledBy === undefined ? undefined : params.filters.handledTo,
    completedFrom: params.filters.completedFrom,
    completedTo: params.filters.completedTo,
    duration,
    sort: params.filters.sort ? [params.filters.sort] : undefined,
  };
  const list = useTicketList(scope ?? 'mine', query, scope !== null);
  const counts = {
    mine: useTicketCount('mine', {}, tabs.includes('mine')),
    assigned: assignedCount,
    related: useTicketCount('related', {}),
    department: useTicketCount('department', {}, tabs.includes('department')),
    all: useTicketCount('all', {}, tabs.includes('all')),
  };
  const catalog = useFormCatalog({});
  const departments = useDirectoryDepartmentTree();
  const columns = useColumns(now, scope === 'assigned' ? setQuickApproveId : null, isPhone);

  const categoryOptions = (catalog.data?.groups ?? [])
    .filter((group) => group.category !== null)
    .map((group) => ({ value: String(group.category?.id), label: group.category?.categoryName ?? '' }));
  const formOptions = (catalog.data?.groups ?? []).flatMap((group) => group.forms.map((form) => ({ value: String(form.id), label: form.formName })));
  const allDepartmentOptions = toDepartmentOptions(departments.data ?? []);
  const departmentOptions = scope === 'department' ? managedBranches(allDepartmentOptions, new Set(managed)) : allDepartmentOptions;

  const clearFilters = () =>
    params.setFilters({
      q: undefined,
      status: [],
      categoryId: [],
      formId: [],
      from: undefined,
      to: undefined,
      departmentId: [],
      overdue: undefined,
      delegationId: undefined,
      awaiting: undefined,
      ...REPORT_FILTERS_CLEARED,
    });
  const isFiltered =
    Boolean(params.filters.q) ||
    params.filters.status.length > 0 ||
    params.filters.categoryId.length > 0 ||
    params.filters.formId.length > 0 ||
    Boolean(params.filters.from) ||
    departmentIds.length > 0 ||
    delegationId !== undefined ||
    awaitingMyAssignment ||
    handledBy !== undefined ||
    Boolean(params.filters.completedFrom || params.filters.completedTo) ||
    duration !== undefined ||
    params.filters.overdue === OVERDUE_ON;

  const labelOf = (options: { value: string; label: string }[], ids: string[]) => ids.map((id) => options.find((option) => option.value === id)?.label ?? `#${id}`).join(', ');
  const chips: FilterChip[] = [];
  if (params.filters.q) chips.push({ key: 'q', label: `"${params.filters.q}"`, onRemove: () => params.setFilters({ q: undefined }) });
  if (params.filters.status.length > 0) {
    const label = toStatuses(params.filters.status)
      .map((status) => t(`status.${status}`))
      .join(', ');
    chips.push({ key: 'status', label: t('list.statusChip', { value: label }), onRemove: () => params.setFilters({ status: [] }) });
  }
  if (params.filters.categoryId.length > 0) {
    chips.push({ key: 'categoryId', label: t('list.categoryChip', { value: labelOf(categoryOptions, params.filters.categoryId) }), onRemove: () => params.setFilters({ categoryId: [] }) });
  }
  if (params.filters.formId.length > 0) {
    chips.push({ key: 'formId', label: t('list.formChip', { value: labelOf(formOptions, params.filters.formId) }), onRemove: () => params.setFilters({ formId: [] }) });
  }
  if (params.filters.from && params.filters.to) {
    chips.push({ key: 'range', label: `${formatDate(params.filters.from)} – ${formatDate(params.filters.to)}`, onRemove: () => params.setFilters({ from: undefined, to: undefined }) });
  }
  if (params.filters.overdue === OVERDUE_ON) chips.push({ key: 'overdue', label: t('list.overdueOnly'), onRemove: () => params.setFilters({ overdue: undefined }) });
  if (delegationId) chips.push({ key: 'delegation', label: t('list.delegationChip'), onRemove: () => params.setFilters({ delegationId: undefined }) });
  if (awaitingMyAssignment) chips.push({ key: 'awaiting', label: t('list.awaitingChip'), onRemove: () => params.setFilters({ awaiting: undefined }) });
  if (handledBy !== undefined) {
    const name = params.filters.handledName ?? `#${handledBy}`;
    chips.push({
      key: 'handledBy',
      label: t('list.handledChip', { name, range: rangeText(params.filters.handledFrom, params.filters.handledTo) }),
      onRemove: () => params.setFilters({ handledBy: undefined, handledName: undefined, handledFrom: undefined, handledTo: undefined }),
    });
  }
  if (params.filters.completedFrom || params.filters.completedTo) {
    chips.push({
      key: 'completed',
      label: t('list.completedChip', { range: rangeText(params.filters.completedFrom, params.filters.completedTo) }),
      onRemove: () => params.setFilters({ completedFrom: undefined, completedTo: undefined }),
    });
  }
  if (duration) chips.push({ key: 'duration', label: t('list.durationChip', { value: t(`common:durationBucket.${duration}`) }), onRemove: () => params.setFilters({ duration: undefined }) });

  const rangeValue: [Dayjs, Dayjs] | null = params.filters.from && params.filters.to ? [dayjs(params.filters.from), dayjs(params.filters.to)] : null;
  const today = dayjs(toApiDate(new Date()));
  const rangePresets = [
    ...QUICK_RANGES.map((days) => ({ label: t('list.lastDays', { n: days }), value: [today.subtract(days - 1, 'day'), today] as [Dayjs, Dayjs] })),
    { label: t('list.thisMonth'), value: [today.startOf('month'), today] as [Dayjs, Dayjs] },
  ];

  const sortOptions = [
    { value: 'submittedAt,desc', label: t('list.sortNewest') },
    { value: 'submittedAt,asc', label: t('list.sortOldest') },
    { value: 'priority,desc', label: t('list.sortPriority') },
    { value: 'dueDate,asc', label: t('list.sortDue') },
  ];

  const emptyKey = scope ?? 'mine';
  const tabItems = tabs.map((tab) => {
    const count = counts[tab].data;
    return { key: tab, label: count === undefined ? t(`list.tabs.${tab}`) : `${t(`list.tabs.${tab}`)} (${count})` };
  });

  return (
    <PageContainer>
      <PageHeader
        title={t('common:screens.SCR-53')}
        extra={
          canCreate ? (
            <Button type="primary" onClick={() => navigate(screenPath('SCR-51'))}>
              {t('list.create')}
            </Button>
          ) : null
        }
      />
      <SectionCard>
        <Tabs
          activeKey={scope ?? undefined}
          items={tabItems}
          onChange={(key) => params.setFilters({ tab: key, departmentId: [], delegationId: undefined, awaiting: undefined, sort: undefined })}
        />
        {scope === 'assigned' ? (
          <AssignedReminder showingAwaiting={awaitingMyAssignment} onShowAwaiting={() => params.setFilters({ awaiting: AWAITING_ON, delegationId: undefined })} />
        ) : null}
        <FilterBar
          chips={chips}
          onClearAll={clearFilters}
          extra={canExport && scope ? <ExportButton onExport={() => ticketApi.exportTickets(scope, query)} /> : null}
          search={
            <SearchInput
              value={params.filters.q ?? ''}
              onSearch={(q) => params.setFilters({ q: q || undefined })}
              placeholder={t('list.searchPlaceholder')}
              ariaLabel={t('list.searchPlaceholder')}
            />
          }
        >
          {isPhone ? <PhoneSortSelect options={sortOptions} value={params.filters.sort} onChange={(sort) => params.setFilters({ sort })} /> : null}
          <Select<TicketStatus[]>
            mode="multiple"
            optionFilterProp="label"
            aria-label={t('list.statusFilter')}
            placeholder={t('list.statusFilter')}
            value={toStatuses(params.filters.status)}
            onChange={(values) => params.setFilters({ status: values })}
            options={TICKET_STATUSES.map((status) => ({ value: status, label: t(`status.${status}`) }))}
            style={{ minWidth: FILTER_WIDTH }}
            maxTagCount="responsive"
          />
          <Select<string[]>
            mode="multiple"
            optionFilterProp="label"
            aria-label={t('list.categoryFilter')}
            placeholder={t('list.categoryFilter')}
            value={params.filters.categoryId}
            onChange={(values) => params.setFilters({ categoryId: values })}
            options={categoryOptions}
            style={{ minWidth: FILTER_WIDTH }}
            maxTagCount="responsive"
          />
          <Select<string[]>
            mode="multiple"
            optionFilterProp="label"
            aria-label={t('list.formFilter')}
            placeholder={t('list.formFilter')}
            value={params.filters.formId}
            onChange={(values) => params.setFilters({ formId: values })}
            options={formOptions}
            style={{ minWidth: FILTER_WIDTH }}
            maxTagCount="responsive"
          />
          <DatePicker.RangePicker
            aria-label={t('list.rangeLabel')}
            format="DD/MM/YYYY"
            value={rangeValue}
            presets={rangePresets}
            allowClear
            onChange={(range) =>
              params.setFilters({ from: range?.[0]?.format(API_DATE) ?? undefined, to: range?.[1]?.format(API_DATE) ?? undefined })
            }
          />
          {isWideTab ? (
            <TreeSelect<number[]> {...DEPARTMENT_TREE_POPUP}
              multiple
              aria-label={t('list.departmentFilter')}
              placeholder={t('list.departmentFilter')}
              value={departmentIds}
              treeData={departmentOptions}
              treeDefaultExpandAll
              allowClear
              showSearch
              treeNodeFilterProp="title"
              maxTagCount="responsive"
              style={{ minWidth: FILTER_WIDTH }}
              onChange={(values) => params.setFilters({ departmentId: (values ?? []).map(String) })}
            />
          ) : null}
          <Checkbox checked={params.filters.overdue === OVERDUE_ON} onChange={(event) => params.setFilters({ overdue: event.target.checked ? OVERDUE_ON : undefined })}>
            {t('list.overdueOnly')}
          </Checkbox>
        </FilterBar>
        <ServerTable<TicketRow>
          rowKey="id"
          size={isPhone ? 'small' : 'middle'}
          showHeader={!isPhone}
          columns={columns}
          page={list.data}
          loading={list.isFetching || scope === null}
          error={list.error}
          onRetry={() => void list.refetch()}
          onPageChange={params.setPage}
          onSortChange={(sort) => params.setFilters({ sort })}
          emptyText={
            <span data-testid="ticket-empty">
              {emptyKey === 'assigned' ? <CheckCircleFilled style={{ color: token.colorSuccess, marginRight: token.marginXS }} /> : null}
              {t(`list.empty.${emptyKey}`)}
            </span>
          }
          isFiltered={isFiltered}
          onClearFilters={clearFilters}
          style={{ marginTop: token.margin }}
        />
      </SectionCard>
      {quickApproveId !== null ? <QuickApprove key={quickApproveId} ticketId={quickApproveId} onClose={() => setQuickApproveId(null)} /> : null}
    </PageContainer>
  );
}
