/**
 * Trang Yêu cầu tư vấn của quản trị nền tảng: bảng các khách để lại thông tin ở trang giới thiệu (mới gửi trước), lọc theo
 * trạng thái, tìm theo công ty, người liên hệ, thư, điện thoại; bấm một dòng mở ngăn kéo để ghi chú, đổi trạng thái hoặc
 * tạo doanh nghiệp.
 */
import { Button, Flex, Select, theme, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { SearchInput } from '@/components/data-table/SearchInput';
import { ServerTable } from '@/components/data-table/ServerTable';
import { useTableParams } from '@/components/data-table/useTableParams';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { formatDateTime } from '@/utils/format/dateTime';

import { useContactRequest, useContactRequests } from '../api/contactRequestQueries';
import { ContactRequestDrawer } from '../components/ContactRequestDrawer';
import { CONTACT_REQUEST_STATUS_TONE } from '../components/contactRequestStatus';
import {
  CONTACT_REQUEST_STATUSES,
  type ContactRequestRow,
  type ContactRequestStatus,
} from '../types/contactRequest';

/** Khai báo bộ lọc của màn — tên trên địa chỉ trang. */
const FILTERS = { q: 'text', status: 'text' } as const;
/** Bề rộng ô lọc trạng thái. */
const STATUS_FILTER_WIDTH = 200;

/** `true` khi chuỗi là một trạng thái yêu cầu tư vấn. */
function isContactRequestStatus(value: string | undefined): value is ContactRequestStatus {
  return value !== undefined && (CONTACT_REQUEST_STATUSES as readonly string[]).includes(value);
}

/** Cột của bảng; `onOpen` mở ngăn kéo chi tiết. */
function useColumns(onOpen: (row: ContactRequestRow) => void): ColumnsType<ContactRequestRow> {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  return [
    {
      key: 'company',
      title: t('contactRequests.company'),
      render: (_value, row) => (
        <Flex vertical gap={token.marginXXS}>
          <Typography.Text strong>{row.companyName}</Typography.Text>
          {row.tenant ? (
            <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
              {row.tenant.code}
            </Typography.Text>
          ) : null}
        </Flex>
      ),
    },
    {
      key: 'contact',
      title: t('contactRequests.contact'),
      render: (_value, row) => (
        <Flex vertical gap={token.marginXXS}>
          <span>{row.contactName}</span>
          <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
            {row.email} · {row.phone}
          </Typography.Text>
        </Flex>
      ),
    },
    {
      key: 'package',
      title: t('contactRequests.package'),
      render: (_value, row) =>
        row.package?.name ?? (
          <Typography.Text type="secondary">{t('contactRequests.noPackage')}</Typography.Text>
        ),
    },
    {
      key: 'status',
      title: t('contactRequests.status'),
      render: (_value, row) => (
        <StatusTag tone={CONTACT_REQUEST_STATUS_TONE[row.status]}>
          {t(`contactRequests.statusValue.${row.status}`)}
        </StatusTag>
      ),
    },
    {
      key: 'createdAt',
      title: t('contactRequests.createdAt'),
      render: (_value, row) => (
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatDateTime(row.createdAt)}</span>
      ),
    },
    {
      key: 'actions',
      title: t('contactRequests.actions'),
      render: (_value, row) => (
        <Button
          size="small"
          onClick={() => onOpen(row)}
          aria-label={`${t('contactRequests.open')} ${row.companyName}`}
        >
          {t('contactRequests.open')}
        </Button>
      ),
    },
  ];
}

/** Trang danh sách yêu cầu tư vấn. */
export function ContactRequestListPage() {
  const { t } = useTranslation(['a_platform', 'common']);
  const params = useTableParams(FILTERS);
  const status = isContactRequestStatus(params.filters.status) ? params.filters.status : undefined;
  const requests = useContactRequests({ page: params.page, size: params.size, q: params.filters.q, status });
  const [searchParams, setSearchParams] = useSearchParams();
  const requestId = Number(searchParams.get('requestId'));
  const openId = Number.isSafeInteger(requestId) && requestId > 0 ? requestId : null;
  const detail = useContactRequest(openId);
  const setOpenRequest = (id: number | null) => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (id === null) next.delete('requestId');
        else next.set('requestId', String(id));
        return next;
      },
      { replace: true },
    );
  };
  const columns = useColumns((row) => setOpenRequest(row.id));
  const openRow = detail.data ?? requests.data?.items.find((row) => row.id === openId) ?? null;

  const chips: FilterChip[] = [];
  if (params.filters.q) {
    chips.push({
      key: 'q',
      label: `"${params.filters.q}"`,
      onRemove: () => params.setFilters({ q: undefined }),
    });
  }
  if (status) {
    chips.push({
      key: 'status',
      label: t(`contactRequests.statusValue.${status}`),
      onRemove: () => params.setFilters({ status: undefined }),
    });
  }

  return (
    <PageContainer>
      <PageHeader title={t('common:screens.SCR-71')} description={t('contactRequests.description')} />
      <SectionCard>
        <FilterBar chips={chips} onClearAll={params.clearFilters}>
          <SearchInput
            value={params.filters.q ?? ''}
            onSearch={(q) => params.setFilters({ q: q || undefined })}
            placeholder={t('contactRequests.searchPlaceholder')}
            ariaLabel={t('contactRequests.searchPlaceholder')}
          />
          <Select<ContactRequestStatus>
            allowClear
            aria-label={t('contactRequests.status')}
            placeholder={t('contactRequests.status')}
            value={status}
            onChange={(value) => params.setFilters({ status: value })}
            options={CONTACT_REQUEST_STATUSES.map((value) => ({
              value,
              label: t(`contactRequests.statusValue.${value}`),
            }))}
            style={{ minWidth: STATUS_FILTER_WIDTH }}
          />
        </FilterBar>
        <ServerTable<ContactRequestRow>
          rowKey="id"
          size="middle"
          columns={columns}
          page={requests.data}
          loading={requests.isFetching}
          error={requests.error}
          onRetry={() => void requests.refetch()}
          onPageChange={params.setPage}
          emptyText={t('contactRequests.empty')}
          isFiltered={params.isFiltered}
          onClearFilters={params.clearFilters}
        />
      </SectionCard>
      <ContactRequestDrawer request={openRow} onClose={() => setOpenRequest(null)} />
    </PageContainer>
  );
}
