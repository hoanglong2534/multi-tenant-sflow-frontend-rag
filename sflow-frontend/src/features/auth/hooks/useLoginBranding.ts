/**
 * Áp nhận diện của doanh nghiệp TRÊN ĐỊA CHỈ khi đang ở màn trước đăng nhập: logo, tên, màu chủ đạo.
 * Dùng chung cho đăng nhập, quên và đặt lại mật khẩu của doanh nghiệp. Mã doanh nghiệp lạ → trang "không tìm thấy" với
 * nhận diện mặc định nền tảng.
 * Ghi vào `loginBranding` (không phải nhận diện của phiên) và xoá khi rời màn.
 */
import { useEffect } from 'react';

import { isAppError } from '@/lib/api/envelope';
import { applyLanguage, readBrowserLanguage } from '@/lib/i18n/languageSync';
import { useSessionStore } from '@/lib/store/sessionStore';

import { useLoginBranding } from '../api/authQueries';

/** Tải nhận diện của `tenantCode` và áp lên màn; rời màn thì gỡ. */
export function useApplyLoginBranding(tenantCode: string | null) {
  const query = useLoginBranding(tenantCode);

  useEffect(() => {
    if (!query.data) return;
    const { displayName, logoUrl, primaryColor, defaultLanguage } = query.data;
    useSessionStore.getState().setLoginBranding({ displayName, logoUrl, primaryColor });
    // Chưa có phiên và người dùng chưa từng chọn ngôn ngữ ở trình duyệt này → theo ngôn ngữ mặc định của tenant
    if (useSessionStore.getState().status !== 'authenticated' && !readBrowserLanguage()) void applyLanguage(defaultLanguage);
  }, [query.data]);

  // Rời màn → trả lại nhận diện của phiên (hoặc mặc định nền tảng)
  useEffect(() => () => useSessionStore.getState().setLoginBranding(null), []);

  const notFound = tenantCode === null || (isAppError(query.error) && query.error.code === 'MSG-32');
  return { branding: query.data ?? null, isLoading: query.isLoading, notFound, error: query.error };
}
