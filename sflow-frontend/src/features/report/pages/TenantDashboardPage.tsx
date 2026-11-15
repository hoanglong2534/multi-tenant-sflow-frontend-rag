/**
 * Trang Bảng điều khiển doanh nghiệp — màn đầu tiên sau khi đăng nhập doanh nghiệp. Dựng theo nguyên tắc cộng dồn: mỗi khối
 * chỉ hiện khi máy chủ trả khối đó (người xem có quyền tương ứng) — việc chờ tôi xử lý, đơn tôi gửi, đơn vị tôi phụ trách
 * (đổi được đơn vị khi phụ trách nhiều), đề nghị chờ tôi quyết, toàn doanh nghiệp, cảnh báo cấu hình và việc thiết lập ban
 * đầu (quản trị doanh nghiệp), đường vào báo cáo. Thẻ số và dòng đơn mở thẳng danh sách đơn, chi tiết đơn đã lọc sẵn.
 */
import { CheckCircleFilled, CheckOutlined, ClockCircleOutlined, ExclamationCircleFilled, WarningFilled } from '@ant-design/icons';
import { Button, Col, Flex, Row, Select, theme, Typography } from 'antd';
import dayjs from 'dayjs';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { StatCard } from '@/components/data-table/StatCard';
import { useTableParams } from '@/components/data-table/useTableParams';
import { CountUp } from '@/components/motion/CountUp';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { useStaggerReveal } from '@/components/motion/useStaggerReveal';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { TICKET_STATUS_TONE } from '@/components/status/statusTones';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useViewport } from '@/hooks/useViewport';
import { currentLanguage } from '@/lib/i18n/i18n';
import { useSessionStore } from '@/lib/store/sessionStore';
import type { ScreenCode } from '@/config/screens';
import { formatDateTime, formatRelativeTime } from '@/utils/format/dateTime';
import { formatNumber } from '@/utils/format/number';
import { formatQuotaValue } from '@/utils/format/quota';

import { useTenantDashboard } from '../api/reportQueries';
import { ReportBlock } from '../components/ReportBlock';
import type { DashboardWorkItem, SetupTask, TenantDashboard, UsedOfLimit } from '../types/tenantReport';
import { formatOverdue } from '../utils/reportFormat';

/** Khai báo bộ lọc của trang — tên trên địa chỉ trang. */
const FILTERS = { dept: 'text' } as const;
/** Từ mức này (phần trăm hạn mức) thẻ chuyển màu cảnh báo. */
const WARNING_PERCENT = 90;
const FULL_PERCENT = 100;
/** Mốc giờ chia bốn buổi chào: trước 11 giờ sáng · trước 13 giờ trưa · trước 18 giờ chiều · còn lại tối. */
const GREETING_HOURS: [number, string][] = [
  [11, 'morning'],
  [13, 'noon'],
  [18, 'afternoon'],
];
/** Màn mở ra từ từng việc thiết lập ban đầu. */
const SETUP_SCREEN: Record<SetupTask['key'], ScreenCode> = {
  levels: 'SCR-30', // Cấp tổ chức
  departments: 'SCR-31', // Sơ đồ tổ chức
  positions: 'SCR-32', // Chức danh
  forms: 'SCR-40', // Danh sách mẫu đơn
  workflows: 'SCR-45', // Danh sách quy trình
  users: 'SCR-35', // Danh sách nhân viên
};
const DEPARTMENT_SELECT_WIDTH = 240;
/** Bề rộng thẻ số của hàng ba thẻ: hai thẻ một hàng trên điện thoại nhỏ (thẻ thứ ba xuống hàng), ba thẻ từ 576 px. */
const STAT_OF_THREE = { xs: 12, sm: 8 } as const;
/** Bề rộng thẻ số của hàng bốn thẻ: hai thẻ một hàng trên điện thoại, bốn thẻ từ 768 px. */
const STAT_OF_FOUR = { xs: 12, md: 6 } as const;

/** Buổi trong ngày để chọn câu chào. */
function greetingKey(hour: number): string {
  return GREETING_HOURS.find(([until]) => hour < until)?.[1] ?? 'evening';
}

/** Sắc thái của thẻ "đang dùng / hạn mức". */
function quotaTone(value: UsedOfLimit): 'warning' | 'error' | undefined {
  if (value.limit === null || value.limit === 0) return undefined;
  const percent = (value.used / value.limit) * 100;
  if (percent > FULL_PERCENT) return 'error';
  return percent >= WARNING_PERCENT ? 'warning' : undefined;
}

/** Dòng một danh sách nhỏ: nội dung bên trái, phần phụ bên phải. */
function ListRow({ children, aside, testId }: { children: ReactNode; aside?: ReactNode; testId?: string }) {
  const { token } = theme.useToken();
  const { isPhone } = useViewport();
  return (
    // Trên điện thoại phần phụ (hạn, thời gian) xuống hàng dưới khi không đủ chỗ, để phần chính không bị ép thành cột chữ hẹp
    <Flex
      justify="space-between"
      align="center"
      wrap={isPhone}
      gap={`0 ${token.marginSM}px`}
      data-testid={testId}
      style={{ padding: `${token.paddingXXS}px 0`, borderBottom: `1px solid ${token.colorSplit}` }}
    >
      <span style={{ minWidth: 0 }}>{children}</span>
      {aside ? <Typography.Text type="secondary" style={{ flex: 'none' }}>{aside}</Typography.Text> : null}
    </Flex>
  );
}

/** Chỉ báo hạn của một việc: quá hạn đỏ, sắp hạn vàng. */
function DeadlineIcon({ deadline }: { deadline: DashboardWorkItem['deadline'] }) {
  const { t } = useTranslation('h_report');
  const { token } = theme.useToken();
  if (deadline === 'OVERDUE') return <ExclamationCircleFilled aria-label={t('tenant.overdue')} style={{ color: token.colorError, marginRight: token.marginXS }} />;
  if (deadline === 'NEAR') return <ClockCircleOutlined aria-label={t('tenant.near')} style={{ color: token.colorWarning, marginRight: token.marginXS }} />;
  return null;
}

/** Khối "Của tôi": ba thẻ số, việc chờ tôi xử lý, đơn tôi gửi gần đây. */
function MineBlock({ dashboard }: { dashboard: TenantDashboard }) {
  const { t } = useTranslation(['h_report', 'f_ticket']);
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const language = currentLanguage();
  const { mine, myTickets } = dashboard;
  const ticketList = screenPath('SCR-53');
  return (
    <Flex vertical gap={token.marginMD}>
      <Row gutter={[token.margin, token.margin]}>
        <Col {...STAT_OF_THREE}>
          <StatCard
            testId="card-assigned"
            to={`${ticketList}?tab=assigned`}
            label={t('tenant.assigned')}
            value={<CountUp value={mine.pendingCount} format={(current) => formatNumber(current, language)} />}
            tone={mine.overdueCount > 0 ? 'error' : undefined}
            hint={mine.overdueCount > 0 ? t('tenant.overdueCount', { count: mine.overdueCount }) : undefined}
          />
        </Col>
        {myTickets ? (
          <>
            <Col {...STAT_OF_THREE}>
              <StatCard testId="card-my-running" to={`${ticketList}?tab=mine&status=PENDING`} label={t('tenant.myRunning')} value={<CountUp value={myTickets.runningCount} format={(current) => formatNumber(current, language)} />} />
            </Col>
            <Col {...STAT_OF_THREE}>
              <StatCard
                testId="card-my-revision"
                to={`${ticketList}?tab=mine&status=REVISION_REQUESTED`}
                label={t('tenant.myRevision')}
                value={<CountUp value={myTickets.revisionCount} format={(current) => formatNumber(current, language)} />}
                tone={myTickets.revisionCount > 0 ? 'warning' : undefined}
              />
            </Col>
          </>
        ) : null}
      </Row>
      <Row gutter={[token.margin, token.margin]}>
        <Col xs={24} lg={myTickets ? 12 : 24}>
          <SectionCard title={t('tenant.assignedList')} extra={<TransitionLink to={`${ticketList}?tab=assigned`}>{t('tenant.viewAll')}</TransitionLink>}>
            {mine.items.length === 0 ? (
              <Flex align="center" gap={token.marginSM} data-testid="no-assigned">
                <CheckCircleFilled style={{ color: token.colorSuccess }} />
                <Typography.Text>{t('tenant.noAssigned')}</Typography.Text>
              </Flex>
            ) : (
              mine.items.map((item) => (
                <ListRow key={item.ticketId} testId="assigned-row" aside={item.dueDate ? t('tenant.due', { time: formatDateTime(item.dueDate) }) : t('tenant.noDue')}>
                  <DeadlineIcon deadline={item.deadline} />
                  <TransitionLink to={screenPath('SCR-54', { ticketId: item.ticketId })}>{item.ticketCode}</TransitionLink>
                  <Typography.Text type="secondary">
                    {' '}
                    · {item.formName} · {item.creatorName}
                  </Typography.Text>
                </ListRow>
              ))
            )}
          </SectionCard>
        </Col>
        {myTickets ? (
          <Col xs={24} lg={12}>
            <SectionCard title={t('tenant.myRecent')} extra={<TransitionLink to={`${ticketList}?tab=mine`}>{t('tenant.viewAll')}</TransitionLink>}>
              {myTickets.items.length === 0 ? <Typography.Text type="secondary">{t('tenant.noMyTickets')}</Typography.Text> : null}
              {myTickets.items.map((item) => (
                <ListRow key={item.ticketId} testId="my-ticket-row" aside={formatRelativeTime(item.submittedAt, language)}>
                  <TransitionLink to={screenPath('SCR-54', { ticketId: item.ticketId })}>{item.ticketCode}</TransitionLink>{' '}
                  <StatusTag tone={TICKET_STATUS_TONE[item.status]}>{t(`f_ticket:status.${item.status}`)}</StatusTag>
                  <Typography.Text type="secondary">
                    {item.status === 'REVISION_REQUESTED' ? t('tenant.revisionsLeft', { count: item.revisionsLeft }) : (item.stepName ?? item.formName)}
                  </Typography.Text>
                </ListRow>
              ))}
            </SectionCard>
          </Col>
        ) : null}
      </Row>
    </Flex>
  );
}

/** Khối "Đơn vị tôi phụ trách" — đổi đơn vị đang xem bằng ô chọn khi phụ trách nhiều đơn vị. */
function DepartmentBlock({ block, onSelect }: { block: NonNullable<TenantDashboard['department']>; onSelect: (id: number) => void }) {
  const { t } = useTranslation('h_report');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const language = currentLanguage();
  const canViewAll = usePermission('TICKET_VIEW_ALL');
  const { isPhone } = useViewport();
  const selected = block.departments.find((department) => department.id === block.selectedId);
  // Người xem được mọi đơn không có tab "Đơn của đơn vị" — mở tab "Toàn bộ đơn" lọc theo đơn vị
  const tab = canViewAll ? 'all' : 'department';
  const base = `${screenPath('SCR-53')}?tab=${tab}&departmentId=${block.selectedId}`;
  const monthStart = dayjs().startOf('month').format('YYYY-MM-DD');
  const today = dayjs().format('YYYY-MM-DD');
  const title = t('tenant.departmentTitle', { name: selected?.name ?? '', count: selected?.memberCount ?? 0 });
  const picker =
    block.departments.length > 1 ? (
      <Select<number>
        aria-label={t('tenant.departmentPicker')}
        value={block.selectedId}
        onChange={onSelect}
        options={block.departments.map((department) => ({ value: department.id, label: department.name }))}
        style={{ width: isPhone ? '100%' : DEPARTMENT_SELECT_WIDTH }}
      />
    ) : null;
  return (
    // Trên điện thoại tiêu đề khối đã dài, ô chọn đơn vị xuống thân khối cho đủ chỗ đọc tên đơn vị
    <SectionCard title={title} extra={isPhone ? null : picker}>
      <Flex vertical gap={token.marginMD} data-testid="block-department">
        {isPhone ? picker : null}
        <Row gutter={[token.margin, token.margin]}>
          <Col {...STAT_OF_THREE}>
            <StatCard testId="card-dept-running" to={`${base}&status=PENDING&status=REVISION_REQUESTED`} label={t('tenant.deptRunning')} value={<CountUp value={block.runningCount} format={(current) => formatNumber(current, language)} />} />
          </Col>
          <Col {...STAT_OF_THREE}>
            <StatCard
              testId="card-dept-overdue"
              to={`${base}&overdue=1`}
              label={t('tenant.deptOverdue')}
              value={<CountUp value={block.overdueCount} format={(current) => formatNumber(current, language)} />}
              tone={block.overdueCount > 0 ? 'error' : undefined}
            />
          </Col>
          <Col {...STAT_OF_THREE}>
            <StatCard
              testId="card-dept-completed"
              to={`${base}&completedFrom=${monthStart}&completedTo=${today}`}
              label={t('tenant.deptCompleted')}
              value={<CountUp value={block.completedThisMonth} format={(current) => formatNumber(current, language)} />}
              tone="success"
            />
          </Col>
        </Row>
        {block.overdueTickets.length > 0 ? (
          <div>
            <Typography.Text strong>{t('tenant.deptOverdueList')}</Typography.Text>
            {block.overdueTickets.map((item) => (
              <ListRow key={item.ticketId} testId="dept-overdue-row" aside={formatOverdue(item.dueDate, t)}>
                <ExclamationCircleFilled style={{ color: token.colorError, marginRight: token.marginXS }} />
                <TransitionLink to={screenPath('SCR-54', { ticketId: item.ticketId })}>{item.ticketCode}</TransitionLink>
                <Typography.Text type="secondary"> · {item.assigneeName ? t('tenant.heldBy', { name: item.assigneeName }) : t('tenant.unassigned')}</Typography.Text>
              </ListRow>
            ))}
          </div>
        ) : null}
      </Flex>
    </SectionCard>
  );
}

/** Khối "Đề nghị chờ tôi quyết định". */
function RequestsBlock({ block }: { block: NonNullable<TenantDashboard['requests']> }) {
  const { t } = useTranslation('h_report');
  const screenPath = useTenantScreenPath();
  const language = currentLanguage();
  const requestsPath = screenPath('SCR-56');
  return (
    <SectionCard title={t('tenant.requestsTitle', { count: block.total })} extra={<TransitionLink to={requestsPath}>{t('tenant.viewAll')}</TransitionLink>}>
      <div data-testid="block-requests">
        {block.items.length === 0 ? <Typography.Text type="secondary">{t('tenant.noRequests')}</Typography.Text> : null}
        {block.items.map((item) => (
          <ListRow key={`${item.kind}-${item.id}`} testId="request-row" aside={formatRelativeTime(item.createdAt, language)}>
            <TransitionLink to={requestsPath}>{t(`tenant.request.${item.kind}`, { name: item.requesterName, code: item.ticketCode })}</TransitionLink>
          </ListRow>
        ))}
      </div>
    </SectionCard>
  );
}

/** Khối "Toàn doanh nghiệp": các thẻ có trong phản hồi. */
function TenantBlock({ block }: { block: NonNullable<TenantDashboard['tenant']> }) {
  const { t } = useTranslation(['h_report', 'a_platform']);
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const language = currentLanguage();
  const unlimited = t('a_platform:quota.unlimited');
  const usedText = (value: UsedOfLimit, key: 'maxUsers' | 'maxTicketsPerMonth') =>
    `${formatNumber(value.used, language)}/${formatQuotaValue(key, value.limit, language, unlimited)}`;
  return (
    <SectionCard title={t('tenant.tenantTitle')}>
      <Row gutter={[token.margin, token.margin]} data-testid="block-tenant">
        {block.users ? (
          <Col {...STAT_OF_FOUR}>
            <StatCard testId="card-users" to={screenPath('SCR-35')} label={t('tenant.users')} value={usedText(block.users, 'maxUsers')} tone={quotaTone(block.users)} />
          </Col>
        ) : null}
        {block.departmentCount !== undefined ? (
          <Col {...STAT_OF_FOUR}>
            <StatCard testId="card-departments" to={screenPath('SCR-31')} label={t('tenant.departments')} value={<CountUp value={block.departmentCount} format={(current) => formatNumber(current, language)} />} />
          </Col>
        ) : null}
        {block.ticketsThisMonth ? (
          <Col {...STAT_OF_FOUR}>
            <StatCard
              testId="card-tickets-month"
              to={`${screenPath('SCR-53')}?tab=all`}
              label={t('tenant.ticketsThisMonth')}
              value={usedText(block.ticketsThisMonth, 'maxTicketsPerMonth')}
              tone={quotaTone(block.ticketsThisMonth)}
            />
          </Col>
        ) : null}
        {block.publishedForms !== undefined ? (
          <Col {...STAT_OF_FOUR}>
            <StatCard testId="card-forms" to={screenPath('SCR-40')} label={t('tenant.publishedForms')} value={<CountUp value={block.publishedForms} format={(current) => formatNumber(current, language)} />} />
          </Col>
        ) : null}
      </Row>
    </SectionCard>
  );
}

/** Khối cảnh báo cấu hình và việc thiết lập ban đầu của quản trị doanh nghiệp. */
function ConfigBlock({ block }: { block: NonNullable<TenantDashboard['configWarnings']> }) {
  const { t } = useTranslation(['h_report', 'a_platform']);
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const language = currentLanguage();
  const unlimited = t('a_platform:quota.unlimited');
  const pendingSetup = block.setup.some((task) => !task.done);
  const warningCount = block.unresolvedTickets.length + block.workflowsMissingRule.length + block.quotaExceeded.length;
  const warningIcon = <WarningFilled style={{ color: token.colorWarning, marginRight: token.marginXS }} />;
  return (
    <SectionCard title={t('tenant.configTitle')}>
      <Flex vertical gap={token.marginSM} data-testid="block-config">
        {warningCount === 0 ? <Typography.Text type="secondary">{t('tenant.noConfigWarning')}</Typography.Text> : null}
        {block.unresolvedTickets.map((item) => (
          <ListRow key={`ticket-${item.ticketId}`} testId="config-unresolved">
            {warningIcon}
            <TransitionLink to={screenPath('SCR-54', { ticketId: item.ticketId })}>{t('tenant.unresolved', { code: item.ticketCode, step: item.stepName })}</TransitionLink>
          </ListRow>
        ))}
        {block.workflowsMissingRule.map((item) => (
          <ListRow key={`workflow-${item.workflowId}`} testId="config-rule">
            {warningIcon}
            <TransitionLink to={screenPath('SCR-46', { workflowId: item.workflowId })}>{t('tenant.missingRule', { name: item.workflowName })}</TransitionLink>
          </ListRow>
        ))}
        {block.quotaExceeded.map((item) => (
          <ListRow key={`quota-${item.key}`} testId="config-quota">
            {warningIcon}
            <TransitionLink to={screenPath('SCR-66')}>
              {t('tenant.quotaExceeded', {
                name: t(`a_platform:quota.short.${item.key}`),
                used: formatQuotaValue(item.key, item.used, language, unlimited),
                limit: formatQuotaValue(item.key, item.limit, language, unlimited),
              })}
            </TransitionLink>
          </ListRow>
        ))}
        {pendingSetup ? (
          <div data-testid="setup-checklist">
            <Typography.Text strong>{t('tenant.setupTitle')}</Typography.Text>
            {block.setup.map((task) => (
              <ListRow key={task.key} testId={`setup-${task.key}`}>
                {task.done ? (
                  <CheckOutlined aria-label={t('tenant.setupDone')} style={{ color: token.colorSuccess, marginRight: token.marginXS }} />
                ) : (
                  <span aria-hidden style={{ display: 'inline-block', width: token.fontSize, marginRight: token.marginXS }} />
                )}
                <TransitionLink to={screenPath(SETUP_SCREEN[task.key])}>{t(`tenant.setup.${task.key}`)}</TransitionLink>
              </ListRow>
            ))}
          </div>
        ) : null}
      </Flex>
    </SectionCard>
  );
}

/** Khối đường vào hai trang báo cáo. */
function ReportLinks() {
  const { t } = useTranslation('h_report');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  return (
    <SectionCard title={t('tenant.reportsTitle')}>
      <Flex wrap gap={`${token.marginXS}px ${token.marginLG}px`} data-testid="block-reports">
        <TransitionLink to={screenPath('SCR-59')}>{t('common:screens.SCR-59')}</TransitionLink>
        <TransitionLink to={screenPath('SCR-60')}>{t('common:screens.SCR-60')}</TransitionLink>
      </Flex>
    </SectionCard>
  );
}

/** Lời chào cho người mới chưa có việc, chưa gửi đơn nào. */
function WelcomeBlock({ canCreate }: { canCreate: boolean }) {
  const { t } = useTranslation('h_report');
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  return (
    <SectionCard>
      <Flex vertical align="center" gap={8} data-testid="welcome">
        <Typography.Text>{t('tenant.welcome')}</Typography.Text>
        {canCreate ? (
          <Button type="primary" onClick={() => navigate(screenPath('SCR-51'))}>
            {t('tenant.createTicket')}
          </Button>
        ) : null}
      </Flex>
    </SectionCard>
  );
}

/** `true` khi người xem chưa có việc nào, chưa gửi đơn nào và không phụ trách đơn vị nào. */
function isNewcomer(dashboard: TenantDashboard): boolean {
  const noTickets = dashboard.myTickets === undefined || dashboard.myTickets.submittedTotal === 0;
  return noTickets && dashboard.mine.pendingCount === 0 && dashboard.department === undefined;
}

/** Trang Bảng điều khiển doanh nghiệp. */
export function TenantDashboardPage() {
  const { t } = useTranslation('h_report');
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const canCreate = usePermission('TICKET_CREATE');
  const fullName = useSessionStore((state) => state.user?.fullName ?? '');
  const params = useTableParams(FILTERS);
  const departmentId = Number.parseInt(params.filters.dept ?? '', 10);
  const dashboard = useTenantDashboard(Number.isInteger(departmentId) ? departmentId : null);
  const data = dashboard.data;
  // Các khối hiện lệch nhịp khi số liệu về lần đầu; đổi đơn vị sau đó không chạy lại
  const blocksRef = useStaggerReveal<HTMLDivElement>(data !== undefined);
  const greeting = t(`tenant.greeting.${greetingKey(dayjs().hour())}`, { name: fullName.split(' ').pop() ?? fullName });

  return (
    <PageContainer>
      <PageHeader
        title={greeting}
        description={t('common:screens.SCR-29')}
        extra={
          canCreate ? (
            <Button type="primary" onClick={() => navigate(screenPath('SCR-51'))}>
              {t('tenant.createTicket')}
            </Button>
          ) : null
        }
      />
      <ReportBlock isLoading={dashboard.isLoading} isRefreshing={dashboard.isPlaceholderData} error={data ? null : dashboard.error} onRetry={() => void dashboard.refetch()} testId="tenant-dashboard">
        {data ? (
          <Flex vertical gap={token.marginMD} ref={blocksRef}>
            {data.configWarnings ? <ConfigBlock block={data.configWarnings} /> : null}
            {isNewcomer(data) ? <WelcomeBlock canCreate={canCreate} /> : null}
            <MineBlock dashboard={data} />
            {data.department ? <DepartmentBlock block={data.department} onSelect={(id) => params.setFilters({ dept: String(id) })} /> : null}
            {data.requests ? <RequestsBlock block={data.requests} /> : null}
            {data.tenant ? <TenantBlock block={data.tenant} /> : null}
            {data.reportLinks ? <ReportLinks /> : null}
          </Flex>
        ) : null}
      </ReportBlock>
    </PageContainer>
  );
}
