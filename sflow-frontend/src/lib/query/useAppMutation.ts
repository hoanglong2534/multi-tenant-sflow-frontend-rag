/**
 * `useMutation` CHUẨN cho mọi thao tác ghi (kế hoạch base §2.1): báo thành công bằng mã MSG, làm mới khoá truy vấn,
 * lỗi đi về bộ xử lý chung. Màn hình không lặp lại ba việc này ở từng nút.
 */
import { useMutation, type MutationFunction, type QueryKey } from '@tanstack/react-query';

import { notifier } from '@/components/feedback/notifier';
import type { MsgCode } from '@/config/messages';
import type { MessageParams } from '@/types/common';

import { queryClient, type ErrorMode } from './queryClient';

export interface AppMutationOptions<TData, TVariables> {
  mutationFn: MutationFunction<TData, TVariables>;
  /** Thông báo khi thành công — ví dụ MSG-01 "Đã lưu thay đổi" */
  successCode?: MsgCode | ((data: TData) => MsgCode | null);
  successParams?: MessageParams;
  /** Khoá truy vấn cần làm mới sau khi ghi */
  invalidate?: QueryKey[];
  /** `inline` khi trang tự hiển thị lỗi tại chỗ (biểu mẫu, đăng nhập) */
  errorMode?: ErrorMode;
  onSuccess?: (data: TData, variables: TVariables) => void | Promise<void>;
}

export function useAppMutation<TData = unknown, TVariables = void>(options: AppMutationOptions<TData, TVariables>) {
  const { mutationFn, successCode, successParams, invalidate, errorMode = 'global', onSuccess } = options;
  return useMutation<TData, unknown, TVariables>({
    mutationFn,
    meta: { errorMode },
    async onSuccess(data, variables) {
      const code = typeof successCode === 'function' ? successCode(data) : successCode;
      if (code) notifier.show({ code, params: successParams });
      await Promise.all((invalidate ?? []).map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      await onSuccess?.(data, variables);
    },
  });
}
