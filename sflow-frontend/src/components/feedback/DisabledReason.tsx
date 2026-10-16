/**
 * Bọc một nút đang bị khoá để rê chuột vẫn hiện chú giải vì sao bị khoá. Nút bị khoá không nhận sự kiện chuột (Firefox
 * còn không cho sự kiện nổi lên thẻ cha), nên nút được tắt nhận chuột và thẻ bọc ngoài đứng ra nhận thay.
 */
import { Tooltip } from 'antd';
import type { ReactNode } from 'react';

/** Props của `DisabledReason`. */
interface DisabledReasonProps {
  /** Câu giải thích vì sao nút bị khoá. */
  reason: ReactNode;
  /** Nút đang bị khoá. */
  children: ReactNode;
}

/** Nút bị khoá kèm chú giải hiện khi rê chuột. */
export function DisabledReason({ reason, children }: DisabledReasonProps) {
  return (
    <Tooltip title={reason}>
      <span data-disabled-reason style={{ display: 'inline-block', cursor: 'not-allowed' }}>
        <span style={{ pointerEvents: 'none' }}>{children}</span>
      </span>
    </Tooltip>
  );
}
