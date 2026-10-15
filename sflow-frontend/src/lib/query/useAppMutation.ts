/**
 * `useMutation` chuẩn cho mọi thao tác ghi: báo thành công bằng mã thông báo, làm mới khoá truy vấn,
 * lỗi đi về bộ xử lý chung. Màn hình không lặp lại ba việc này ở từng nút.
 */
import { useMutation, type MutationFunction, type QueryKey } from '@tanstack/react-query';

import { notifier } from '@/components/feedback/notifier';
import type { MsgCode } from '@/config/messages';
import type { MessageParams } from '@/types/common';

import { queryClient, type ErrorMode } from './queryClient';

/** Tuỳ chọn của `useAppMutation`. */
export interface AppMutationOptions<TData, TVariables> {
  /** Hàm gọi API thực hiện thao tác ghi. */
  mutationFn: MutationFunction<TData, TVariables>;
  /** Mã câu báo khi thành công, ví dụ câu "Đã lưu thay đổi"; hàm trả `null` thì không báo. */
  successCode?: MsgCode | ((data: TData) => MsgCode | null);
  /** Tham số điền vào câu báo thành công. */
  successParams?: MessageParams;
  /** Khoá truy vấn cần làm mới sau khi ghi */
  invalidate?: QueryKey[];
  /** `inline` khi trang tự hiển thị lỗi tại chỗ (biểu mẫu, đăng nhập) */
  errorMode?: ErrorMode;
  /** Việc làm thêm sau khi thành công. */
  onSuccess?: (data: TData, variables: TVariables) => void | Promise<void>;
}

/** Tạo một thao tác ghi: gọi `mutationFn`, báo thành công, làm mới các khoá truy vấn đã khai. */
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
