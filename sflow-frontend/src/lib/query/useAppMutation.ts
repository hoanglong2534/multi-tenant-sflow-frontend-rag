/**
 * `useMutation` chuẩn cho mọi thao tác ghi: báo thành công bằng mã thông báo, làm mới khoá truy vấn,
 * lỗi đi về bộ xử lý chung, và chặn gửi trùng khi người dùng bấm hai lần. Màn hình không lặp lại bốn việc này ở từng nút.
 */
import { useMutation, type MutateOptions, type MutationFunction, type QueryKey } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { notifier } from '@/components/feedback/notifier';
import type { MsgCode } from '@/config/messages';
import type { MessageParams } from '@/types/common';

import { queryClient, type ErrorMode } from './queryClient';

/** Tuỳ chọn của `useAppMutation`. */
interface AppMutationOptions<TData, TVariables> {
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

/** Lần gửi đang chạy: dữ liệu đã gửi và lời hứa của nó. */
interface InFlight<TData, TVariables> {
  variables: TVariables;
  promise: Promise<TData>;
}

/**
 * Đổi dữ liệu gửi đi thành chuỗi để so hai lần gửi. Dữ liệu chứa tệp hoặc đối tượng không phải dữ liệu thuần thì không so
 * được theo nội dung (mọi tệp đều thành `{}`) — trả `null` để chỉ so theo tham chiếu.
 */
function toComparableKey(variables: unknown): string | null {
  try {
    return JSON.stringify(variables, (_key, value: unknown) => {
      const isPlainValue = value === null || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype;
      if (!isPlainValue) throw new Error('Dữ liệu gửi có đối tượng không phải dữ liệu thuần');
      return value;
    });
  } catch {
    // Có tệp, FormData, ngày… — chỉ coi là trùng khi chính là cùng một đối tượng
    return null;
  }
}

/** Hai lần gửi có cùng dữ liệu không — cùng tham chiếu, hoặc cùng nội dung khi là dữ liệu thuần. */
function isSameVariables(previous: unknown, next: unknown): boolean {
  if (previous === next) return true;
  const previousKey = toComparableKey(previous);
  return previousKey !== null && previousKey === toComparableKey(next);
}

/**
 * Tạo một thao tác ghi: gọi `mutationFn`, báo thành công, làm mới các khoá truy vấn đã khai.
 * Gọi lại với đúng dữ liệu đó khi lần trước chưa xong (bấm đúp, Enter hai lần) thì KHÔNG gửi lần nữa mà dùng chung kết quả
 * lần đầu — nút chỉ chuyển sang "đang lưu" sau một lần vẽ lại, đủ để cú bấm thứ hai lọt qua. Gửi dữ liệu khác (thao tác trên
 * dòng khác) vẫn chạy song song như thường.
 */
export function useAppMutation<TData = unknown, TVariables = void>(options: AppMutationOptions<TData, TVariables>) {
  const { mutationFn, successCode, successParams, invalidate, errorMode = 'global', onSuccess } = options;
  const mutation = useMutation<TData, unknown, TVariables>({
    mutationFn,
    meta: { errorMode },
    async onSuccess(data, variables) {
      const code = typeof successCode === 'function' ? successCode(data) : successCode;
      if (code) notifier.show({ code, params: successParams });
      await Promise.all((invalidate ?? []).map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      await onSuccess?.(data, variables);
    },
  });
  const inFlight = useRef<InFlight<TData, TVariables> | null>(null);
  const baseMutateAsync = mutation.mutateAsync;

  const mutateAsync = useCallback(
    (variables: TVariables, mutateOptions?: MutateOptions<TData, unknown, TVariables>): Promise<TData> => {
      const running = inFlight.current;
      if (running && isSameVariables(running.variables, variables)) return running.promise;
      const promise = baseMutateAsync(variables, mutateOptions).finally(() => {
        if (inFlight.current?.promise === promise) inFlight.current = null;
      });
      inFlight.current = { variables, promise };
      return promise;
    },
    [baseMutateAsync],
  );

  const mutate = useCallback(
    (variables: TVariables, mutateOptions?: MutateOptions<TData, unknown, TVariables>): void => {
      // Lỗi đã đi về bộ xử lý chung và callback `onError` — như `mutate` gốc, không để lời hứa bị từ chối trôi nổi
      mutateAsync(variables, mutateOptions).catch(() => undefined);
    },
    [mutateAsync],
  );

  return { ...mutation, mutate, mutateAsync };
}
