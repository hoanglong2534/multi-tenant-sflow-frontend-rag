/**
 * CỔNG kiểm chứng cô lập (MOD-01) — 07 §4, EP-01-01 → 05. Bốn khối của SCR-28 ứng với bốn điểm cuối riêng, không gộp:
 * mỗi khối là một luận điểm phải chứng minh được riêng.
 */
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { IsolationStatus, NameCollisionQuery, NameCollisionRow, PathOverrideResult, ProbeResult, ProbeType, TenantPool } from '../types/isolation';

import { isolationHttpApi } from './isolationHttpApi';

/** Các phép kiểm chứng cô lập mà SCR-28 cần. */
export interface IsolationApi {
  /** Khối ①, phạm vi tenant: vùng dữ liệu đang phục vụ phiên có khớp mã trong mã thông báo không (EP-01-01). */
  getIsolationStatus(): Promise<IsolationStatus>;
  /** Khối ②: đọc một định danh — chỉ trên vùng dữ liệu của phiên, luôn trả 200 (EP-01-02). */
  probe(type: ProbeType, id: number): Promise<ProbeResult>;
  /** Khối ③: gọi lại kèm mã tenant giả trên đường dẫn, giữ nguyên mã thông báo (EP-01-03). */
  callWithPathTenant(fakeTenantCode: string): Promise<PathOverrideResult>;
  /** Khối ①, phạm vi nền tảng: các bể kết nối tenant đang mở (EP-01-04). */
  listTenantPools(): Promise<TenantPool[]>;
  /** Khối ④: đối chiếu cùng mã đơn vị, tên đăng nhập ở mọi tenant đang hoạt động (EP-01-05). */
  checkNameCollision(query: NameCollisionQuery): Promise<NameCollisionRow[]>;
}

/** Cổng kiểm chứng cô lập — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const isolationApi = selectAdapter<IsolationApi>(isolationHttpApi, () =>
  import('@/testing/mocks/isolationMockApi').then((m) => m.isolationMockApi),
);
