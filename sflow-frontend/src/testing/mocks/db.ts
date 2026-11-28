/**
 * DỮ LIỆU MOCK DÙNG CHUNG — chỉ chạy ở chế độ mock, bị loại khỏi bản dựng http (vite.config.ts).
 * Mô hình ở model.ts (Master DB + một vùng dữ liệu mỗi tenant); dữ liệu mẫu ở seed/ tách theo module.
 * Trạng thái thay đổi (mật khẩu, bộ đếm sai, thông báo đã đọc, nhật ký mới…) lưu ở localStorage để tải lại không mất.
 * Đổi hình dạng dữ liệu hoặc seed thì TĂNG `DB_VERSION` — trình duyệt đang giữ bản cũ sẽ tự dựng lại.
 *
 * MẬT KHẨU MOCK chỉ đúng ở chế độ mock; ở chế độ http máy chủ thật không biết nó.
 */
import type { MockDb } from './model';
import { seedAuditLogs } from './seed/auditLogs';
import { seedChats } from './seed/chats';
import { seedKnowledge } from './seed/knowledge';
import { seedMaster, seedUsages } from './seed/master';
import { seedNotifications } from './seed/notifications';
import { seedOperations } from './seed/operations';
import { seedTenantDbs } from './seed/tenants';

/** Kiểu dữ liệu mock — xuất lại để bộ điều hợp mock chỉ cần import từ db.ts. */
export type { MockAccountState, MockPackage, MockSubscription, MockTenant } from './model';

/**
 * Phiên bản hình dạng dữ liệu mock.
 * v19: bỏ lịch sử nâng cấp cấu trúc dữ liệu cùng trang nâng cấp.
 * v18: bỏ đề nghị huỷ đơn, đề nghị chuyển việc và quyền huỷ đơn.
 * v16: yêu cầu tư vấn gửi từ trang giới thiệu công khai.
 * v15: bước của đơn nhớ đã chuyển về quản trị doanh nghiệp vì không giải được người xử lý (bảng điều khiển cần).
 * v14: phiên hỏi đáp và tin nhắn; Hoàng Long có thêm quy trình, mẫu đơn, đơn mẫu và phiên hỏi đáp mẫu.
 * v13: kho tri thức — tài liệu, các lần thử đánh chỉ mục, đoạn của tệp chữ thuần; khoá riêng mô hình ngôn ngữ.
 * v11: đơn, bước của đơn, nhật ký xử lý, tệp đính kèm, uỷ quyền, đề nghị huỷ và chuyển việc; vai trò mẫu có quyền huỷ đơn.
 * v10: lĩnh vực mẫu đơn, phiên bản mẫu đơn sao chép khi sửa, ràng buộc trường đầy đủ.
 * v9: quy trình, bước, điều kiện áp dụng bước, mẫu đơn tối thiểu; BC Phong thêm vai trò Nhân sự và người cho các phòng.
 * v8: vai trò mang tập quyền, người dùng giữ khoá vai trò; hồ sơ người dùng có điện thoại, giới tính, ngày sinh, ảnh, xoá mềm.
 * v7: cấp tổ chức, đơn vị có trưởng và phó, chức danh, vai trò thành bảng; logo lưu khoá riêng.
 * v6: nâng cấp cấu trúc, sao lưu, nhật ký nền tảng có seed; bỏ bảng tạm cảnh báo.
 * v5: hoá đơn, giao dịch thanh toán, hàng đợi cổng giả; vùng dữ liệu doanh nghiệp có mốc kéo hoá đơn.
 * v4: gói, kỳ hợp đồng, mức sử dụng.
 */
const DB_VERSION = 19;
const STORAGE_KEY = 'sflow.mock.db';

/** Dựng toàn bộ dữ liệu mẫu từ đầu: Master, vùng dữ liệu từng tenant, thông báo, nhật ký, mức sử dụng, lịch sử vận hành. */
function seed(): MockDb {
  const master = seedMaster();
  const tenantDbs = seedTenantDbs();
  // Tên hiển thị của từng doanh nghiệp — điền vào thông báo chào mừng tài khoản mới
  const displayNames: Record<string, string> = {};
  for (const tenant of master.tenants) {
    displayNames[tenant.code] = tenantDbs[tenant.code]?.settings.displayName ?? tenant.name;
  }
  seedNotifications(tenantDbs, displayNames);
  seedAuditLogs(tenantDbs);
  seedKnowledge(tenantDbs);
  seedChats(tenantDbs);
  seedUsages(master, tenantDbs);
  // Sau cùng: bản sao lưu mẫu chụp lại vùng dữ liệu đã có đủ thông báo, nhật ký
  seedOperations(master, tenantDbs);
  return { version: DB_VERSION, master, tenantDbs };
}

/** Tên sự kiện phát trên `window` khi tab khác vừa ghi dữ liệu mock — công cụ gỡ lỗi nghe để đánh dấu dữ liệu đã cũ. */
export const MOCK_DB_CHANGED_EVENT = 'sflow:mock-db-changed';

let cache: MockDb | null = null;
let listeningToOtherTabs = false;

/**
 * Tab khác cùng trình duyệt ghi dữ liệu mock thì bỏ bộ nhớ đệm của tab này, để lượt đọc kế tiếp lấy bản mới — như hai
 * tab cùng gọi một máy chủ. Thiếu bước này, tab lưu sau sẽ ghi đè thay đổi của tab trước. Đồng thời báo cho màn hình biết
 * dữ liệu đang giữ đã cũ (mỗi tab có thể đăng nhập một tài khoản khác).
 */
function listenToOtherTabs(): void {
  if (listeningToOtherTabs || typeof window === 'undefined') return;
  listeningToOtherTabs = true;
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;
    cache = null;
    window.dispatchEvent(new Event(MOCK_DB_CHANGED_EVENT));
  });
}

/** Trả dữ liệu mock đang dùng: lấy từ localStorage nếu đúng phiên bản, không thì dựng lại từ đầu. */
export function getDb(): MockDb {
  listenToOtherTabs();
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as MockDb) : null;
    cache = parsed && parsed.version === DB_VERSION ? parsed : seed();
  } catch {
    // localStorage bị chặn hoặc dữ liệu hỏng — dựng lại dữ liệu mẫu, chỉ sống trong phiên trang này
    cache = seed();
  }
  return cache;
}

/** Ghi dữ liệu mock hiện tại xuống localStorage để tải lại trang không mất. */
export function saveDb(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(getDb()));
  } catch {
    // Trình duyệt chặn lưu trữ — dữ liệu mock chỉ sống trong phiên này
  }
}

/** Bỏ mọi thay đổi, dựng lại dữ liệu mẫu từ đầu (đầu dò gỡ lỗi `__sflowDebug.resetDb()`). */
export function resetMockDb(): void {
  cache = seed();
  saveDb();
}
