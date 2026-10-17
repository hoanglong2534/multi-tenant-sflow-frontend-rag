/**
 * Cổng uỷ quyền phê duyệt: uỷ quyền của chính mình (và người khác giao cho mình), người được uỷ quyền khả dĩ, khai, sửa,
 * huỷ sớm, xoá. Người uỷ quyền luôn là người đang đăng nhập — không khai hộ người khác.
 */
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { DelegationInput, DelegationOverview } from '../types/request';
import type { CandidatePerson } from '../types/ticket';

import { delegationHttpApi } from './delegationHttpApi';

/** Các thao tác với uỷ quyền. */
export interface DelegationApi {
  /** Uỷ quyền mình đã khai và người khác giao cho mình. */
  listDelegations(): Promise<DelegationOverview>;
  /** Người đang làm việc, khác chính mình — ô chọn người được uỷ quyền. */
  getCandidates(q: string): Promise<CandidatePerson[]>;
  /** Khai uỷ quyền mới. */
  createDelegation(input: DelegationInput): Promise<void>;
  /** Sửa uỷ quyền sắp tới hoặc đang hiệu lực. */
  updateDelegation(id: number, input: DelegationInput): Promise<void>;
  /** Huỷ sớm uỷ quyền đang hiệu lực. */
  cancelDelegation(id: number): Promise<void>;
  /** Xoá uỷ quyền sắp tới chưa phát sinh bước. */
  deleteDelegation(id: number): Promise<void>;
}

/** Cổng uỷ quyền — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const delegationApi = selectAdapter<DelegationApi>(delegationHttpApi, () =>
  import('@/testing/mocks/delegationMockApi').then((m) => m.delegationMockApi),
);
