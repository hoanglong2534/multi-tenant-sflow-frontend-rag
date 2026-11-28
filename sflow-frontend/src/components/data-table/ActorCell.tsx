/**
 * Ô "Người thực hiện" của bảng nhật ký: ảnh tròn nhỏ có chữ cái đầu + họ tên, hoặc chữ nghiêng "Hệ thống" khi thao tác do
 * hệ thống tự chạy. Dùng ở nhật ký hoạt động của doanh nghiệp và nhật ký nền tảng.
 */
import { Avatar, Flex, theme, Typography } from 'antd';

/** Props của `ActorCell`. */
interface ActorCellProps {
  /** Người thực hiện; `null` = hệ thống tự chạy. */
  actor: { fullName: string } | null;
  /** Chữ hiện khi `actor` rỗng, ví dụ "Hệ thống". */
  systemLabel: string;
}

/** Chữ cái đầu của tên (từ cuối trong họ tên tiếng Việt) — hiện trong ảnh đại diện nhỏ. */
function initialOf(fullName: string): string {
  const lastWord = fullName.trim().split(/\s+/).at(-1) ?? '';
  return lastWord.charAt(0).toUpperCase();
}

/** Ô người thực hiện của một dòng nhật ký. */
export function ActorCell({ actor, systemLabel }: ActorCellProps) {
  const { token } = theme.useToken();
  if (!actor) {
    return (
      <Typography.Text type="secondary" italic>
        {systemLabel}
      </Typography.Text>
    );
  }
  return (
    <Flex align="center" gap={token.marginXS}>
      <Avatar size="small" style={{ background: token.colorPrimaryBg, color: token.colorPrimary, flex: 'none' }}>
        {initialOf(actor.fullName)}
      </Avatar>
      <span>{actor.fullName}</span>
    </Flex>
  );
}
