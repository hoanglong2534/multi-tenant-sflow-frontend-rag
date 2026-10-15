/**
 * Khung chung của một khối trên SCR-28: số thứ tự ①–④ + tiêu đề + luận điểm mà khối chứng minh. Mỗi khối lỗi riêng
 * (MSG-50) mà không kéo các khối khác theo (02 SCR-28 mục f).
 */
import { Flex, theme, Typography } from 'antd';
import type { ReactNode } from 'react';

import { SectionCard } from '@/components/page/SectionCard';

/** Props của `IsolationBlock`. */
interface IsolationBlockProps {
  /** Số thứ tự hiển thị, ví dụ `①`. */
  marker: string;
  /** Tiêu đề khối. */
  title: ReactNode;
  /** Một câu nói khối này chứng minh điều gì. */
  claim: ReactNode;
  /** Nội dung khối. */
  children: ReactNode;
}

/** Thẻ của một khối kiểm chứng. */
export function IsolationBlock({ marker, title, claim, children }: IsolationBlockProps) {
  const { token } = theme.useToken();
  return (
    <SectionCard
      title={
        <Flex align="baseline" gap={token.marginXS}>
          <span aria-hidden>{marker}</span>
          <span>{title}</span>
        </Flex>
      }
    >
      <Flex vertical gap={token.margin}>
        <Typography.Text type="secondary">{claim}</Typography.Text>
        {children}
      </Flex>
    </SectionCard>
  );
}
