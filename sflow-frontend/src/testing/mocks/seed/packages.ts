/**
 * Seed Master `service_packages` — ba gói theo dữ liệu mẫu của tài liệu CSDL (giá minh hoạ), cộng trần số đoạn tri thức
 * 0 / 5.000 / 20.000. Thêm một gói đã ngừng bán, chưa có hợp đồng nào, để thử nút *Bán lại* và *Xoá* ở danh sách gói.
 */
import type { MockPackage } from '../model';

/** Thời điểm tạo chung của gói mẫu. */
const CREATED_AT = '2026-08-01T02:00:00Z';

/** Dựng danh sách gói mẫu; khoá đánh từ 1 theo thứ tự trong mảng. */
export function seedPackages(): MockPackage[] {
  return [
    {
      id: 1,
      packageCode: 'BASIC',
      packageName: 'Cơ bản',
      description: 'Không bật trợ lý ảo',
      maxUsers: 20,
      maxDepartments: 10,
      storageLimitGb: 1,
      maxFormTemplates: 10,
      maxTicketsPerMonth: 200,
      maxAiCallsPerMonth: 0,
      maxKnowledgeChunks: 0,
      features: { tickets: true, report: true, ai: false },
      cpuLimitCores: 1,
      ramLimitMb: 1024,
      price: 1_500_000,
      durationMonths: 12,
      isActive: true,
      createdAt: CREATED_AT,
    },
    {
      id: 2,
      packageCode: 'ADVANCED',
      packageName: 'Nâng cao',
      description: 'Đủ mô-đun, trợ lý 500 lượt/tháng',
      maxUsers: 100,
      maxDepartments: 50,
      storageLimitGb: 5,
      maxFormTemplates: 50,
      maxTicketsPerMonth: 2000,
      maxAiCallsPerMonth: 500,
      maxKnowledgeChunks: 5000,
      features: { tickets: true, report: true, ai: true },
      cpuLimitCores: 2,
      ramLimitMb: 2048,
      price: 6_000_000,
      durationMonths: 12,
      isActive: true,
      createdAt: CREATED_AT,
    },
    {
      id: 3,
      packageCode: 'ENTERPRISE',
      packageName: 'Doanh nghiệp',
      description: 'Không giới hạn mẫu đơn',
      maxUsers: 500,
      maxDepartments: 200,
      storageLimitGb: 20,
      maxFormTemplates: null,
      maxTicketsPerMonth: 10000,
      maxAiCallsPerMonth: 2000,
      maxKnowledgeChunks: 20000,
      features: { tickets: true, report: true, ai: true },
      cpuLimitCores: 4,
      ramLimitMb: 4096,
      price: 24_000_000,
      durationMonths: 12,
      isActive: true,
      createdAt: CREATED_AT,
    },
    {
      id: 4,
      packageCode: 'DUNGTHU',
      packageName: 'Dùng thử 1 tháng',
      description: 'Gói dùng thử miễn phí — đã ngừng bán',
      maxUsers: 5,
      maxDepartments: 3,
      storageLimitGb: 1,
      maxFormTemplates: 3,
      maxTicketsPerMonth: 50,
      maxAiCallsPerMonth: 0,
      maxKnowledgeChunks: 0,
      features: { tickets: true, report: false, ai: false },
      cpuLimitCores: null,
      ramLimitMb: null,
      price: 0,
      durationMonths: 1,
      isActive: false,
      createdAt: CREATED_AT,
    },
  ];
}
