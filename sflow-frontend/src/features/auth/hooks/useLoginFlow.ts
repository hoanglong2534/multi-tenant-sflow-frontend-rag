/**
 * Luồng đăng nhập dùng chung cho hai khu: gọi cổng → bắt đầu phiên (dọn sạch, ghi mã, nạp tập quyền) → điều hướng.
 * Lỗi hiển thị TẠI CHỖ; "thao tác quá nhanh" chuyển sang đếm ngược; mã doanh nghiệp không tồn tại chuyển trang "không tìm thấy".
 */
import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { useRateLimitCountdown } from '@/components/feedback/RateLimitCountdown';
import type { MsgCode } from '@/config/messages';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { AppError, isAppError, NETWORK_ERROR_STATUS } from '@/lib/api/envelope';
import { LOGIN_REASONS, startSession, type LoginReason } from '@/lib/store/sessionActions';

import { useLoginMutation } from '../api/authQueries';
import type { AuthTarget, LoginRequest } from '../types/auth';

import { usePostLoginRedirect } from './usePostLoginRedirect';

/** Trạng thái và hàm gửi của luồng đăng nhập cho một khu. */
export function useLoginFlow(target: AuthTarget) {
  const [params] = useSearchParams();
  const navigate = useAppNavigate();
  const redirect = usePostLoginRedirect();
  const countdown = useRateLimitCountdown();
  const [error, setError] = useState<AppError | null>(null);

  const mutation = useLoginMutation(target, async (response) => {
    await startSession(response.token);
    redirect(params.get('returnTo'));
  });

  // Lý do quay về màn đăng nhập — CHỈ nhận mã trong danh sách cho phép, không hiện chữ lấy từ địa chỉ
  const reason = params.get('reason');
  const notice: MsgCode | null = LOGIN_REASONS.includes(reason as LoginReason) ? (reason as LoginReason) : null;

  const submit = (body: LoginRequest) => {
    setError(null);
    mutation.mutate(body, {
      onError: (failure) => {
        const appError = isAppError(failure) ? failure : new AppError({ status: NETWORK_ERROR_STATUS, code: 'MSG-50' });
        if (appError.code === 'MSG-17') countdown.start(appError.retryAfterSec ?? 60);
        else if (appError.code === 'MSG-32') navigate(pathOf('SCR-09', { kind: 'not-found' }, 'public'), { replace: true });
        else setError(appError);
      },
    });
  };

  // Đăng nhập xong vẫn tính là đang xử lý cho tới khi rời trang. React Router đổi tuyến ở mức ưu tiên thấp, còn thao tác
  // đăng nhập vừa xong làm trang đăng nhập vẽ lại ngay — nếu lúc đó hết "đang xử lý", lớp chặn "đã đăng nhập thì về bảng
  // điều khiển" của trang sẽ chen vào, đè lệnh đưa người dùng về đúng màn đang dở.
  const loading = mutation.isPending || mutation.isSuccess;

  return { submit, loading, error, notice, countdown: countdown.remaining };
}
