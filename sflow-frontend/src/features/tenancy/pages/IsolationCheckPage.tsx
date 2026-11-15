/**
 * Trang Kiểm chứng cô lập dữ liệu — phục vụ trực tiếp trọng tâm của đồ án: cô lập dữ liệu giữa các doanh nghiệp phải
 * CHỨNG MINH được. Một trang, hai khu:
 * - Quản trị doanh nghiệp: ① CSDL đang phục vụ phiên · ② thử truy cập chéo · ③ thử sửa mã trên địa chỉ.
 *   Người dùng doanh nghiệp không giữ vai trò quản trị bị chặn ở tuyến → trang báo không đủ quyền.
 * - Quản trị viên nền tảng: ① các bể kết nối tới CSDL doanh nghiệp đang mở · ④ đối chiếu trùng tên giữa nhiều doanh nghiệp.
 * Không phụ thuộc gói dịch vụ. Mỗi khối lỗi riêng, khối khác vẫn dùng được. *Xuất biên bản kiểm chứng* chụp các khối ra
 * tệp PDF kèm thời điểm — làm minh chứng khi báo cáo và bảo vệ.
 * Phía quản trị doanh nghiệp có thêm khối trình diễn theo bước (đường đi của một yêu cầu tới đúng vùng dữ liệu) đặt trên các
 * khối kiểm chứng, ngoài phần chụp biên bản.
 */
import { FilePdfOutlined } from '@ant-design/icons';
import { Button, Flex, theme, Typography } from 'antd';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { exportElementToPdf } from '@/lib/export/pdf';
import { useSessionStore } from '@/lib/store/sessionStore';
import { formatDateTime } from '@/utils/format/dateTime';

import { IsolationWalkthrough } from '../components/IsolationWalkthrough';
import { NameCollisionBlock } from '../components/NameCollisionBlock';
import { PathOverrideBlock } from '../components/PathOverrideBlock';
import { ProbeBlock } from '../components/ProbeBlock';
import { TenantPoolsBlock } from '../components/TenantPoolsBlock';
import { TenantSessionBlock } from '../components/TenantSessionBlock';

/** Tên tệp biên bản, ví dụ `bien-ban-co-lap-bcphong-20261015-0930.pdf`. */
function reportFileName(scopeLabel: string, now: Date): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').slice(0, 13).replace('T', '-');
  return `bien-ban-co-lap-${scopeLabel}-${stamp}.pdf`;
}

/** Trang Kiểm chứng cô lập: các phép kiểm chứng cô lập dữ liệu theo phạm vi của phiên. */
export function IsolationCheckPage() {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  const scope = useSessionStore((state) => state.scope);
  const tenantCode = useSessionStore((state) => state.tenantCode) ?? '';
  const isPlatform = scope === 'PLATFORM';
  const reportRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  const [exportedAt, setExportedAt] = useState(() => new Date());

  const exportReport = () => {
    const element = reportRef.current;
    if (!element) return;
    const now = new Date();
    setExportedAt(now);
    setExporting(true);
    setExportFailed(false);
    exportElementToPdf(element, reportFileName(isPlatform ? 'nen-tang' : tenantCode, now))
      .catch(() => setExportFailed(true))
      .finally(() => setExporting(false));
  };

  return (
    <PageContainer>
      <PageHeader
        title={t('common:screens.SCR-28')}
        description={t('isolation.description')}
        extra={
          <Flex align="center" gap={token.marginXS}>
            {exportFailed ? <Typography.Text type="danger">{t('isolation.exportFailed')}</Typography.Text> : null}
            <Button icon={<FilePdfOutlined />} loading={exporting} onClick={exportReport}>
              {t('isolation.export')}
            </Button>
          </Flex>
        }
      />
      {isPlatform ? null : (
        <div style={{ marginBottom: token.marginLG }}>
          <IsolationWalkthrough tenantCode={tenantCode} />
        </div>
      )}
      <div ref={reportRef}>
        <Flex vertical gap={token.marginLG}>
          {/* Dòng đầu biên bản — ghi phạm vi và thời điểm vào ảnh chụp PDF */}
          <Typography.Text type="secondary">
            {t('isolation.reportHeader', {
              scope: isPlatform ? t('isolation.scopePlatform') : t('isolation.scopeTenant', { code: tenantCode }),
              at: formatDateTime(exportedAt.toISOString(), { seconds: true }),
            })}
          </Typography.Text>
          {isPlatform ? (
            <>
              <TenantPoolsBlock />
              <NameCollisionBlock />
            </>
          ) : (
            <>
              <TenantSessionBlock />
              <ProbeBlock />
              <PathOverrideBlock sessionTenantCode={tenantCode} />
            </>
          )}
        </Flex>
      </div>
    </PageContainer>
  );
}
