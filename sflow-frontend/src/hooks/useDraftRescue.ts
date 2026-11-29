/**
 * Hai hook cho trang có biểu mẫu dài: lấy lại nội dung đã cất lúc phiên hết hạn, và đăng ký phần cần cất nếu phiên hết hạn
 * khi đang điền. Cơ chế cất nằm ở `lib/store/draftRescue.ts`.
 */
import { useEffect, useRef, useState } from 'react';

import { draftOwnerOf, forgetRescuedDraft, peekRescuedDraft, registerDraftSnapshot } from '@/lib/store/draftRescue';
import { useSessionStore } from '@/lib/store/sessionStore';

/**
 * Nội dung trang `key` đã cất lúc phiên hết hạn, của đúng người đang đăng nhập — đọc một lần khi trang mở, xoá khỏi bộ nhớ
 * sau khi trang đã gắn. `null` khi không có. Trang tự kiểm hình dạng trước khi dùng.
 */
export function useRescuedDraft(key: string): unknown {
  const [draft] = useState(() => peekRescuedDraft(key, draftOwnerOf(useSessionStore.getState())));
  useEffect(() => forgetRescuedDraft(key), [key]);
  return draft;
}

/**
 * Đăng ký hàm chụp nội dung trang `key` trong lúc trang mở; phiên hết hạn thì nội dung được cất lại. Hàm chụp trả `null`
 * khi không có gì cần cất (chưa sửa gì).
 */
export function useDraftSnapshot(key: string, snapshot: () => unknown): void {
  const latest = useRef(snapshot);
  useEffect(() => {
    latest.current = snapshot;
  });
  useEffect(() => registerDraftSnapshot(key, () => latest.current()), [key]);
}
