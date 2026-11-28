/**
 * Ảnh đại diện kèm nút đổi ảnh và xoá ảnh ở trang Hồ sơ cá nhân. Kiểm ảnh ngay ở trình duyệt (đuôi jpg, jpeg, png; tối đa
 * 2 MB; cạnh ngắn từ 100 điểm ảnh) để báo sớm — máy chủ kiểm lại.
 */
import { DeleteOutlined, UploadOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Space, theme } from 'antd';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { UserAvatar } from '@/components/user/UserAvatar';
import { isMsgCode } from '@/config/messages';
import { useCompactButtonSize } from '@/hooks/useViewport';
import { isAppError } from '@/lib/api/envelope';
import { BYTES_PER_MB } from '@/utils/file/fileSize';
import { fileExtension, readImageSize } from '@/utils/file/imageFile';

import { useDeleteAvatar, useUploadAvatar } from '../api/profileQueries';
import { AVATAR_EXTENSIONS, AVATAR_MAX_MB, AVATAR_MIN_EDGE_PX } from '../types/profile';

/** Cạnh ảnh đại diện trên trang hồ sơ, điểm ảnh. */
const AVATAR_SIZE = 96;

/** Tham số câu báo tệp ảnh không hợp lệ: đuôi nhận được, dung lượng tối đa, đuôi và dung lượng thật. */
function invalidFileParams(file: File) {
  const sizeMb = Math.round((file.size / BYTES_PER_MB) * 100) / 100;
  return { danhSachDuoi: AVATAR_EXTENSIONS.join(', '), n: AVATAR_MAX_MB, duoiThat: fileExtension(file.name) || '—', kichThuocThat: sizeMb };
}

/** `true` khi tệp ảnh đạt đuôi, dung lượng và kích thước tối thiểu. */
async function isAcceptableAvatar(file: File): Promise<boolean> {
  const isAllowedType = (AVATAR_EXTENSIONS as readonly string[]).includes(fileExtension(file.name));
  if (!isAllowedType || file.size > AVATAR_MAX_MB * BYTES_PER_MB) return false;
  const size = await readImageSize(file);
  return size !== null && Math.min(size.width, size.height) >= AVATAR_MIN_EDGE_PX;
}

/** Props của `AvatarUpload`. */
interface AvatarUploadProps {
  /** Họ tên — cho ảnh chữ cái khi chưa có ảnh. */
  fullName: string;
  /** Địa chỉ ảnh hiện tại; `null` khi chưa có. */
  avatarUrl: string | null;
}

/** Ảnh đại diện có nút đổi, xoá. */
export function AvatarUpload({ fullName, avatarUrl }: AvatarUploadProps) {
  const { t } = useTranslation('b_auth');
  const { token } = theme.useToken();
  const inputRef = useRef<HTMLInputElement>(null);
  const upload = useUploadAvatar();
  const remove = useDeleteAvatar();
  const buttonSize = useCompactButtonSize();
  const [rejected, setRejected] = useState<File | null>(null);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setRejected(null);
    upload.reset();
    if (!(await isAcceptableAvatar(file))) {
      setRejected(file);
      return;
    }
    // Lỗi máy chủ hiện dưới ảnh qua `upload.error`
    upload.mutateAsync(file).catch(() => undefined);
  };

  const serverError = isAppError(upload.error) ? upload.error : null;
  return (
    <Flex vertical align="center" gap={token.marginSM}>
      <UserAvatar fullName={fullName} avatarUrl={avatarUrl} size={AVATAR_SIZE} />
      <input
        ref={inputRef}
        type="file"
        accept={AVATAR_EXTENSIONS.map((extension) => `.${extension}`).join(',')}
        hidden
        data-testid="avatar-input"
        onChange={(event) => {
          void choose(event.target.files?.[0]);
          // Cho phép chọn lại đúng tệp vừa chọn
          event.target.value = '';
        }}
      />
      <Space>
        <Button size={buttonSize} icon={<UploadOutlined />} loading={upload.isPending} onClick={() => inputRef.current?.click()}>
          {t('profile.changeAvatar')}
        </Button>
        {avatarUrl ? (
          <Button size={buttonSize} icon={<DeleteOutlined />} loading={remove.isPending} onClick={() => remove.mutate()}>
            {t('profile.removeAvatar')}
          </Button>
        ) : null}
      </Space>
      {rejected ? <Alert type="error" showIcon message={<MessageText code="MSG-84" params={invalidFileParams(rejected)} />} /> : null}
      {serverError?.code && isMsgCode(serverError.code) ? <Alert type="error" showIcon message={<MessageText code={serverError.code} params={serverError.params} serverMessage={serverError.serverMessage} reference={serverError.reference} />} /> : null}
    </Flex>
  );
}
