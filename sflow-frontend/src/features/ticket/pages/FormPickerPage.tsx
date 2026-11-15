/**
 * Trang Chọn mẫu đơn — bước đầu của việc gửi đơn: các loại đơn đang mở gom theo lĩnh vực, tìm theo tên và mô tả, lọc theo
 * lĩnh vực; thẻ mẫu đơn có số trường, thời gian điền ước tính và nút Tạo đơn. Cuối trang nhắc các đơn nháp còn dở. Hết hạn
 * mức số đơn trong tháng thì mọi nút Tạo đơn bị khoá. Dữ liệu lấy qua hook ở ticketQueries.ts.
 */
import { FileTextOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Flex, Segmented, Skeleton, Typography, theme } from 'antd';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SearchInput } from '@/components/data-table/SearchInput';
import { EmptyState } from '@/components/feedback/EmptyState';
import { MessageText } from '@/components/feedback/MessageText';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { CategoryIcon } from '@/components/form-category/CategoryIcon';
import { AnimatedList } from '@/components/motion/AnimatedList';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { useStaggerReveal } from '@/components/motion/useStaggerReveal';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useViewport } from '@/hooks/useViewport';
import { useSessionStore } from '@/lib/store/sessionStore';
import { formatRelativeTime } from '@/utils/format/dateTime';

import { useFormCatalog, useTicketList } from '../api/ticketQueries';
import type { CatalogForm, CatalogGroup, TicketQuota } from '../types/ticket';

/** Giá trị nút "Tất cả" của dải lĩnh vực. */
const ALL_CATEGORIES = 'ALL';
/** Giá trị của nhóm "chưa phân loại" trên dải lĩnh vực. */
const UNCATEGORIZED = 'NONE';
/** Số đơn nháp hiện ở cuối trang; nhiều hơn thì có liên kết "Xem tất cả". */
const DRAFT_PREVIEW_COUNT = 3;
/** Số thẻ khung xương khi đang tải. */
const SKELETON_CARDS = 4;
/** Bề rộng tối thiểu một thẻ mẫu đơn. */
const CARD_MIN_WIDTH = 260;

/** Khoá của một nhóm trên dải lĩnh vực. */
function groupKey(group: CatalogGroup): string {
  return group.category ? String(group.category.id) : UNCATEGORIZED;
}

/** `true` khi đã hết hạn mức số đơn trong tháng. */
function isQuotaReached(quota: TicketQuota): boolean {
  return quota.limit !== null && quota.used >= quota.limit;
}

/** Thẻ một mẫu đơn: biểu tượng, tên, mô tả hai dòng, số trường · thời gian điền, nút Tạo đơn; nhấc lên khi rê chuột hoặc khi nút được chọn bằng bàn phím. */
function FormCard({ form, icon, blocked }: { form: CatalogForm; icon: CatalogGroup['category']; blocked: boolean }) {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const { isPhone } = useViewport();
  // Tên mẫu đơn bay sang tiêu đề trang soạn đơn khi bấm Tạo đơn
  const nameRef = useRef<HTMLSpanElement>(null);
  return (
    <Card size="small" data-testid="catalog-form" className="sflow-lift" styles={{ body: { display: 'flex', flexDirection: 'column', gap: token.marginXS, height: '100%' } }}>
      <Flex align="center" gap={token.marginXS}>
        <CategoryIcon icon={icon?.icon ?? null} />
        <Typography.Text strong ref={nameRef}>
          {form.formName}
        </Typography.Text>
      </Flex>
      {form.description ? (
        <Typography.Paragraph type="secondary" ellipsis={{ rows: 2 }} style={{ marginBottom: 0 }}>
          {form.description}
        </Typography.Paragraph>
      ) : null}
      <Flex align="center" justify="space-between" style={{ marginTop: 'auto' }}>
        <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
          {t('picker.meta', { fields: form.fieldCount, minutes: form.estimatedMinutes })}
        </Typography.Text>
        <Button type="primary" size={isPhone ? 'middle' : 'small'} disabled={blocked} aria-label={t('picker.createLabel', { name: form.formName })} onClick={() => navigate(screenPath('SCR-52', { formId: form.id }), { sharedElement: nameRef.current })}>
          {t('picker.create')}
        </Button>
      </Flex>
    </Card>
  );
}

/** Khối các đơn nháp còn dở của người đang xem. */
function DraftList() {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  const language = useSessionStore((state) => state.language);
  const screenPath = useTenantScreenPath();
  const drafts = useTicketList('mine', { status: ['DRAFT'], page: 0, size: DRAFT_PREVIEW_COUNT });
  const total = drafts.data?.meta.totalElements ?? 0;
  if (total === 0) return null;
  return (
    <SectionCard
      title={t('picker.drafts', { n: total })}
      extra={total > DRAFT_PREVIEW_COUNT ? <TransitionLink to={`${screenPath('SCR-53')}?tab=mine&status=DRAFT`}>{t('picker.seeAllDrafts')}</TransitionLink> : null}
    >
      <Flex vertical gap={token.marginXS} data-testid="draft-list">
        {drafts.data?.items.map((draft) => (
          <Flex key={draft.id} align="center" justify="space-between" gap={token.marginSM}>
            <Typography.Text>
              <FileTextOutlined /> {draft.form.formName}{' '}
              <Typography.Text type="secondary">· {t('picker.draftEdited', { time: formatRelativeTime(draft.updatedAt, language) })}</Typography.Text>
            </Typography.Text>
            <TransitionLink to={screenPath('SCR-52', { ticketId: draft.id })}>{t('picker.continue')} →</TransitionLink>
          </Flex>
        ))}
      </Flex>
    </SectionCard>
  );
}

/** Trang chọn mẫu đơn để tạo đơn mới. */
export function FormPickerPage() {
  const { t } = useTranslation(['f_ticket', 'common']);
  const { token } = theme.useToken();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(ALL_CATEGORIES);
  const { isPhone } = useViewport();
  const catalog = useFormCatalog({ q: query || undefined });
  const catalogRef = useStaggerReveal<HTMLDivElement>(catalog.data !== undefined, { selector: '[data-testid="catalog-form"]' });
  const groups = catalog.data?.groups ?? [];
  const quota = catalog.data?.quota;
  const blocked = quota ? isQuotaReached(quota) : false;
  const visibleGroups = category === ALL_CATEGORIES ? groups : groups.filter((group) => groupKey(group) === category);
  const isFiltered = query !== '' || category !== ALL_CATEGORIES;
  const clearFilters = () => {
    setQuery('');
    setCategory(ALL_CATEGORIES);
  };

  const categoryOptions = [
    { value: ALL_CATEGORIES, label: t('picker.allCategories') },
    ...groups.map((group) => ({ value: groupKey(group), label: group.category?.categoryName ?? t('picker.uncategorized') })),
  ];

  let emptyContent = null;
  if (visibleGroups.length === 0 && !catalog.isLoading) {
    const description = query ? t('picker.noResult') : t('picker.empty');
    const action = isFiltered ? <Button onClick={clearFilters}>{t('picker.clearFilters')}</Button> : null;
    emptyContent = <EmptyState description={isFiltered && !query ? t('picker.emptyFiltered') : description} action={action} />;
  }

  return (
    <PageContainer>
      <PageHeader title={t('common:screens.SCR-51')} description={t('picker.description')} />
      {quota && blocked ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: token.margin }}
          message={<MessageText code="MSG-42" params={{ tenGoi: quota.packageName, hanMuc: quota.limit ?? '', hienTai: quota.used, thang: quota.month.split('-').reverse().join('/') }} />}
        />
      ) : null}
      <SectionCard>
        <Flex vertical gap={token.margin}>
          <SearchInput value={query} onSearch={setQuery} placeholder={t('picker.searchPlaceholder')} ariaLabel={t('picker.searchPlaceholder')} />
          {groups.length > 0 ? (
            // Trên điện thoại dải lĩnh vực dài hơn màn thì vuốt ngang trong dải, trang không bị cuộn ngang
            <div style={isPhone ? { overflowX: 'auto' } : undefined} data-testid="category-strip">
              <Segmented<string> aria-label={t('picker.categoryFilter')} value={category} onChange={setCategory} options={categoryOptions} />
            </div>
          ) : null}
          <QueryStateView isLoading={false} error={catalog.error} onRetry={() => void catalog.refetch()}>
            {catalog.isLoading ? (
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${CARD_MIN_WIDTH}px, 1fr))`, gap: token.margin }}>
                {Array.from({ length: SKELETON_CARDS }, (_, index) => (
                  <Card key={index} size="small">
                    <Skeleton active paragraph={{ rows: 2 }} />
                  </Card>
                ))}
              </div>
            ) : null}
            {emptyContent}
            {/* Lần nạp đầu: các thẻ hiện lệch nhịp; lọc, tìm sau đó: thẻ còn lại trượt về chỗ mới */}
            <div ref={catalogRef}>
              <AnimatedList
                items={visibleGroups}
                getKey={groupKey}
                renderItem={(group) => (
                  <section aria-label={group.category?.categoryName ?? t('picker.uncategorized')} style={{ marginBottom: token.margin }}>
                    <Typography.Title level={5} style={{ textTransform: 'uppercase', fontSize: token.fontSizeSM, color: token.colorTextSecondary }}>
                      {group.category?.categoryName ?? t('picker.uncategorized')}
                    </Typography.Title>
                    <AnimatedList
                      items={group.forms}
                      getKey={(form) => form.id}
                      renderItem={(form) => <FormCard form={form} icon={group.category} blocked={blocked} />}
                      style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${CARD_MIN_WIDTH}px, 1fr))`, gap: token.margin }}
                      itemStyle={{ display: 'grid' }}
                    />
                  </section>
                )}
              />
            </div>
          </QueryStateView>
        </Flex>
      </SectionCard>
      <div style={{ marginTop: token.margin }}>
        <DraftList />
      </div>
    </PageContainer>
  );
}
