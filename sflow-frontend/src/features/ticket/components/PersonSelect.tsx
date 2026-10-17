/**
 * Ô chọn một người nhận việc có tìm theo họ tên: mỗi lựa chọn hiện ảnh, họ tên, đơn vị · chức danh, và (tuỳ chọn) số việc
 * đang tồn để chọn người rảnh. Danh sách do máy chủ lọc sẵn theo quy tắc của từng thao tác — ô này chỉ hiển thị. Dùng trong
 * các popup chuyển tiếp, ghi đè, xin chuyển việc, chấp thuận chuyển việc và trang uỷ quyền.
 */
import { Flex, Select, Typography, theme } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { UserAvatar } from '@/components/user/UserAvatar';

import type { CandidatePerson } from '../types/ticket';

const AVATAR_SIZE = 20;

/** Props của `PersonSelect`. */
interface PersonSelectProps {
  /** Khoá người đang chọn — `Form.Item` truyền vào. */
  value?: number | null;
  /** Đổi người chọn — `Form.Item` truyền vào. */
  onChange?: (value: number | null) => void;
  /** Các người chọn được (đã lọc theo từ khoá). */
  people: CandidatePerson[];
  /** Đang tải danh sách. */
  loading: boolean;
  /** Người dùng gõ từ khoá. */
  onSearch: (q: string) => void;
  /** Hiện số việc đang tồn của từng người. */
  showLoad?: boolean;
  /** Người điền sẵn (ví dụ người được đề xuất) — để ô hiện đúng tên khi danh sách chưa tải. */
  initialPerson?: CandidatePerson | null;
  /** Cho xoá lựa chọn. */
  allowClear?: boolean;
  /** Chữ gợi ý khi chưa chọn. */
  placeholder?: string;
  /** Mã ô để nhãn trỏ vào. */
  id?: string;
  /** Khoá ô. */
  disabled?: boolean;
}

/** Ô chọn một người kèm đơn vị, chức danh, số việc đang tồn. */
export function PersonSelect({ value, onChange, people, loading, onSearch, showLoad, initialPerson, allowClear, placeholder, id, disabled }: PersonSelectProps) {
  const { t } = useTranslation('f_ticket');
  const { token } = theme.useToken();
  // Giữ người đã chọn để ô vẫn hiện tên khi từ khoá mới lọc mất người đó khỏi danh sách
  const [picked, setPicked] = useState<CandidatePerson | null>(initialPerson ?? null);
  const options = picked && !people.some((person) => person.id === picked.id) ? [picked, ...people] : people;

  return (
    <Select<number>
      id={id}
      showSearch
      allowClear={allowClear}
      disabled={disabled}
      value={value ?? undefined}
      placeholder={placeholder ?? t('person.placeholder')}
      filterOption={false}
      loading={loading}
      onSearch={onSearch}
      notFoundContent={loading ? null : t('person.empty')}
      optionLabelProp="label"
      onChange={(next) => {
        setPicked(options.find((person) => person.id === next) ?? null);
        onChange?.(next ?? null);
      }}
      options={options.map((person) => {
        const detail = [person.departmentName, person.positionName].filter(Boolean).join(' · ');
        return {
          value: person.id,
          label: person.fullName,
          title: person.fullName,
          'data-testid': 'person-option',
          display: (
            <Flex align="center" gap={token.marginXS}>
              <UserAvatar fullName={person.fullName} avatarUrl={person.avatarUrl} size={AVATAR_SIZE} />
              <Flex vertical>
                <Typography.Text>{person.fullName}</Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
                  {detail}
                  {showLoad ? `${detail ? ' · ' : ''}${t('person.load', { n: person.openStepCount })}` : ''}
                </Typography.Text>
              </Flex>
            </Flex>
          ),
        };
      })}
      optionRender={(option) => option.data.display}
    />
  );
}
