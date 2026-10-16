/**
 * Ảnh đại diện tròn của một người: có ảnh thì hiện ảnh, chưa có thì hiện chữ cái đầu của họ tên trên nền màu cố định theo
 * tên. Dùng ở bảng nhân viên, hồ sơ nhân viên và hồ sơ cá nhân.
 */
import { Avatar } from 'antd';

/** Bảng màu nền cho ảnh chữ cái — chọn theo tên để mỗi người luôn một màu. */
const INITIAL_COLORS = ['#2563EB', '#059669', '#D97706', '#7C3AED', '#DB2777', '#0891B2', '#65A30D', '#DC2626'];

/** Props của `UserAvatar`. */
interface UserAvatarProps {
  /** Họ và tên — lấy chữ cái đầu và màu nền. */
  fullName: string;
  /** Địa chỉ ảnh; `null` thì hiện chữ cái đầu. */
  avatarUrl: string | null;
  /** Cạnh ảnh, điểm ảnh. */
  size?: number;
}

/** Chữ cái đầu của từ cuối trong họ tên (tên gọi theo cách Việt Nam), viết hoa; `?` khi họ tên rỗng. */
function initialOf(fullName: string): string {
  const words = fullName.trim().split(/\s+/);
  const lastWord = words[words.length - 1] ?? '';
  return lastWord.charAt(0).toUpperCase() || '?';
}

/** Màu nền ổn định cho một họ tên. */
function colorOf(fullName: string): string {
  let hash = 0;
  for (const char of fullName) {
    hash = (hash * 31 + char.charCodeAt(0)) % INITIAL_COLORS.length;
  }
  return INITIAL_COLORS[hash] ?? INITIAL_COLORS[0] ?? '#2563EB';
}

/** Ảnh đại diện hoặc chữ cái đầu của một người. */
export function UserAvatar({ fullName, avatarUrl, size = 32 }: UserAvatarProps) {
  if (avatarUrl) {
    return <Avatar src={avatarUrl} alt={fullName} size={size} />;
  }
  return (
    <Avatar size={size} style={{ backgroundColor: colorOf(fullName), flexShrink: 0 }} aria-hidden>
      {initialOf(fullName)}
    </Avatar>
  );
}
