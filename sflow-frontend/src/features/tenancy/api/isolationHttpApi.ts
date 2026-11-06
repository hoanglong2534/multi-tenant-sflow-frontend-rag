/** Bộ điều hợp HTTP của kiểm chứng cô lập dữ liệu. */
import { http } from '@/lib/api/http';
import { apiPaths } from '@/lib/api/paths';

import type {
  IsolationStatus,
  NameCollisionRow,
  PathOverrideResult,
  ProbeResult,
  TenantPool,
} from '../types/isolation';

import type { IsolationApi } from './isolationApi';

/** Phản hồi của phép đối chiếu trùng tên: danh sách doanh nghiệp kèm câu kết luận của máy chủ (giao diện tự dựng câu theo ngôn ngữ đang chọn). */
interface NameCollisionResponse {
  /** Từng tenant có hay không có mã, tên đã nhập. */
  items: NameCollisionRow[];
  /** Câu kết luận tiếng Việt của máy chủ. */
  conclusion: string;
}

/** Bộ điều hợp HTTP của cổng kiểm chứng cô lập — gọi máy chủ thật. */
export const isolationHttpApi: IsolationApi = {
  getIsolationStatus: () => http.get<IsolationStatus>('EP-01-01', apiPaths.tenancy('/isolation-check')),
  probe: (type, id) =>
    http.get<ProbeResult>('EP-01-02', apiPaths.tenancy('/isolation-check/probe'), {
      params: { type, id: String(id) },
    }),
  // Đường dẫn CỐ Ý mang mã doanh nghiệp giả và vẫn gửi mã đăng nhập — để trình diễn máy chủ bỏ qua mã trên đường dẫn
  callWithPathTenant: (fakeTenantCode) =>
    http.get<PathOverrideResult>(
      'EP-01-03',
      apiPaths.tenancy(`/${encodeURIComponent(fakeTenantCode)}/isolation-check`),
    ),
  listTenantPools: () => http.getList<TenantPool>('EP-01-04', apiPaths.admin('/isolation/pools')),
  async checkNameCollision({ deptCode, username }) {
    // Axios bỏ qua tham số `undefined` — ô để trống thì không gửi
    const params = { deptCode: deptCode?.trim() || undefined, username: username?.trim() || undefined };
    const response = await http.get<NameCollisionResponse>(
      'EP-01-05',
      apiPaths.admin('/isolation/name-collision'),
      { params },
    );
    return response.items;
  },
};
