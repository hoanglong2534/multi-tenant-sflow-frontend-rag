/**
 * Cảnh báo nền tảng của quản trị viên nền tảng (chuông và trang Trung tâm thông báo) — TÍNH TẠI CHỖ từ dữ liệu của
 * Master: doanh nghiệp khởi tạo lỗi, giao dịch `SUSPICIOUS`, nhật ký `SECURITY_ALERT`, bản sao lưu lỗi và yêu cầu tư vấn mới.
 * Master không có bảng thông báo nên cảnh báo không có trạng thái đã đọc.
 */
import viNotify from '@/locales/vi/g_notify.json';
import type { PlatformAlertType } from '@/types/enums';
import type { PlatformAlert } from '@/types/notification';

import type { MasterDb } from './model';

const ALERT_TITLES = viNotify.alertTitle as Record<PlatformAlertType, string>;

/** Dựng một cảnh báo; `subject` điền vào chỗ `{{doiTuong}}` của câu mẫu, `link` tính từ gốc cây admin. */
function alertOf(
  type: PlatformAlertType,
  subject: string,
  occurredAt: string,
  link: string | null,
): PlatformAlert {
  return { type, title: ALERT_TITLES[type].replace('{{doiTuong}}', subject), occurredAt, link };
}

/** Mã tenant theo khoá; không thấy thì trả `fallback`. */
function tenantCodeOf(master: MasterDb, tenantId: number | null, fallback: string): string {
  return master.tenants.find((tenant) => tenant.id === tenantId)?.code ?? fallback;
}

/** Tenant khởi tạo lỗi — mốc là lần chạy khởi tạo gần nhất, tenant seed sẵn thì lấy mốc tạo. */
function provisionAlerts(master: MasterDb): PlatformAlert[] {
  return master.tenants
    .filter((tenant) => tenant.status === 'PROVISION_FAILED')
    .map((tenant) => {
      const occurredAt = tenant.provision
        ? new Date(tenant.provision.startedAt).toISOString()
        : tenant.createdAt;
      return alertOf('TENANT_PROVISION_FAILED', tenant.name, occurredAt, `/tenants/${tenant.id}`);
    });
}

/** Giao dịch thanh toán bị đánh dấu nghi vấn (lệch tiền, gọi ngược sai chữ ký). */
function suspiciousPaymentAlerts(master: MasterDb): PlatformAlert[] {
  return master.paymentTransactions
    .filter((txn) => txn.status === 'SUSPICIOUS')
    .map((txn) => {
      const invoice = master.invoices.find((candidate) => candidate.id === txn.invoiceId);
      const occurredAt = txn.payDate ?? txn.createdAt;
      return alertOf(
        'PAYMENT_SUSPICIOUS',
        invoice?.invoiceNo ?? txn.txnRef,
        occurredAt,
        `/invoices/${txn.invoiceId}`,
      );
    });
}

/** Dòng nhật ký `SECURITY_ALERT`. */
function securityAlerts(master: MasterDb): PlatformAlert[] {
  return master.platformAuditLogs
    .filter((row) => row.action === 'SECURITY_ALERT')
    .map((row) => {
      const link = row.tenantId === null ? null : `/tenants/${row.tenantId}`;
      return alertOf('SECURITY_ALERT', tenantCodeOf(master, row.tenantId, row.targetId), row.createdAt, link);
    });
}

/** Cảnh báo bản sao lưu lỗi — liên kết mở trang Sao lưu và phục hồi đã chọn sẵn đúng doanh nghiệp. */
function backupAlerts(master: MasterDb): PlatformAlert[] {
  return master.backups
    .filter((backup) => backup.status === 'FAILED')
    .map((backup) => {
      const code = tenantCodeOf(master, backup.tenantId, String(backup.tenantId));
      return alertOf('BACKUP_FAILED', code, backup.startedAt, `/backups?tenantId=${backup.tenantId}`);
    });
}

/** Mọi cảnh báo xảy ra từ `since` (chuỗi ISO) tới nay, mới nhất trước. */
export function platformAlertsSince(master: MasterDb, since: string): PlatformAlert[] {
  const all = [
    ...provisionAlerts(master),
    ...suspiciousPaymentAlerts(master),
    ...securityAlerts(master),
    ...backupAlerts(master),
    ...master.contactRequests
      .filter((request) => request.status === 'NEW')
      .map((request) =>
        alertOf(
          'CONTACT_REQUEST_NEW',
          request.companyName,
          request.createdAt,
          `/contact-requests?requestId=${request.id}`,
        ),
      ),
  ];
  return all
    .filter((alert) => alert.occurredAt >= since)
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
}
