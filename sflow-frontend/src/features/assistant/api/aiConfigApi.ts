/**
 * Cổng khoá dịch vụ mô hình ngôn ngữ của doanh nghiệp và số liệu mức dùng trợ lý: xem trạng thái khoá (chỉ bản che),
 * lưu, gỡ, kiểm thử khoá; số liệu một tháng cho trang Mức dùng trợ lý.
 */
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { AiKeyConfig, AiKeyTestResult, AiUsage } from '../types/aiConfig';

import { aiConfigHttpApi } from './aiConfigHttpApi';

/** Các thao tác với khoá mô hình ngôn ngữ và mức dùng. */
export interface AiConfigApi {
  /** Nguồn khoá đang dùng kèm bản che của khoá riêng. */
  getConfig(): Promise<AiKeyConfig>;
  /** Lưu khoá riêng (20–500 ký tự); từ câu hỏi kế tiếp lượt hỏi không tính vào hạn mức gói. */
  saveKey(apiKey: string): Promise<AiKeyConfig>;
  /** Gỡ khoá riêng, quay về khoá nền tảng. */
  removeKey(): Promise<AiKeyConfig>;
  /**
   * Gửi một yêu cầu thử tới dịch vụ. Khoá gửi thử không được lưu.
   * @param apiKey khoá vừa nhập; `null` thì thử khoá đang lưu.
   */
  testKey(apiKey: string | null): Promise<AiKeyTestResult>;
  /**
   * Số liệu mức dùng trợ lý của một tháng.
   * @param month dạng `yyyy-MM`; bỏ trống = tháng hiện tại.
   */
  getUsage(month?: string): Promise<AiUsage>;
}

/** Cổng khoá mô hình ngôn ngữ và mức dùng — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const aiConfigApi = selectAdapter<AiConfigApi>(aiConfigHttpApi, () =>
  import('@/testing/mocks/aiConfigMockApi').then((m) => m.aiConfigMockApi),
);
