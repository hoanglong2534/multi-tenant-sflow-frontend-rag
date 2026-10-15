/**
 * Cổng kiểm chứng cô lập dữ liệu. Các khối của trang Kiểm chứng cô lập ứng với các điểm cuối riêng, không gộp:
 * mỗi khối là một luận điểm phải chứng minh được riêng.
 */
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { IsolationStatus, NameCollisionQuery, NameCollisionRow, PathOverrideResult, ProbeResult, ProbeType, TenantPool } from '../types/isolation';

import { isolationHttpApi } from './isolationHttpApi';

/** Các phép kiểm chứng cô lập mà trang Kiểm chứng cô lập cần. */
export interface IsolationApi {
  /** Khối ①, khu doanh nghiệp: CSDL đang phục vụ phiên có khớp mã doanh nghiệp trong mã đăng nhập không. */
  getIsolationStatus(): Promise<IsolationStatus>;
  /** Khối ②: đọc một định danh — chỉ trên CSDL của phiên, luôn trả 200. */
  probe(type: ProbeType, id: number): Promise<ProbeResult>;
  /** Khối ③: gọi lại kèm mã doanh nghiệp giả trên đường dẫn, giữ nguyên mã đăng nhập. */
  callWithPathTenant(fakeTenantCode: string): Promise<PathOverrideResult>;
  /** Khối ①, khu nền tảng: các bể kết nối tới CSDL doanh nghiệp đang mở. */
  listTenantPools(): Promise<TenantPool[]>;
  /** Khối ④: đối chiếu cùng mã đơn vị, tên đăng nhập ở mọi doanh nghiệp đang hoạt động. */
  checkNameCollision(query: NameCollisionQuery): Promise<NameCollisionRow[]>;
}

/** Cổng kiểm chứng cô lập — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const isolationApi = selectAdapter<IsolationApi>(isolationHttpApi, () =>
  import('@/testing/mocks/isolationMockApi').then((m) => m.isolationMockApi),
);
