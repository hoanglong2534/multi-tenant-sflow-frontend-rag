/**
 * Ô tìm kiếm của màn danh sách: tìm trên mã và tên, chờ 400 ms sau phím cuối mới áp dụng.
 * Giữ chữ đang gõ ở trạng thái riêng; khi giá trị ngoài đổi (xoá bộ lọc, mở lại từ địa chỉ) thì ô cập nhật theo.
 */
import { SearchOutlined } from '@ant-design/icons';
import { Input } from 'antd';
import { useEffect, useRef, useState } from 'react';

/** Chờ bấy nhiêu mili giây sau phím cuối mới tìm. */
const SEARCH_DEBOUNCE_MS = 400;
/** Độ dài tối đa của từ khoá. */
const MAX_QUERY_LENGTH = 100;
/** Bề rộng ô tìm kiếm; khung hẹp hơn (điện thoại) thì co theo khung. */
const SEARCH_WIDTH = 280;

/** Props của `SearchInput`. */
interface SearchInputProps {
  /** Từ khoá đang áp dụng (thường đọc từ địa chỉ); rỗng = không tìm. */
  value: string;
  /** Áp dụng từ khoá mới — gọi sau khi người dùng ngừng gõ 400 ms. */
  onSearch: (query: string) => void;
  /** Chữ mờ gợi ý, ví dụ "Tìm theo mã hoặc tên". */
  placeholder: string;
  /** Nhãn cho trình đọc màn hình. */
  ariaLabel: string;
}

/** Ô tìm kiếm có chờ gõ xong mới tìm. */
export function SearchInput({ value, onSearch, placeholder, ariaLabel }: SearchInputProps) {
  const [text, setText] = useState(value);
  // Giữ hàm áp dụng mới nhất mà không phải khởi động lại bộ đếm giờ mỗi lần cha vẽ lại
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;

  useEffect(() => {
    setText(value);
  }, [value]);

  useEffect(() => {
    if (text.trim() === value) return;
    const timer = window.setTimeout(() => onSearchRef.current(text.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [text, value]);

  return (
    <Input
      allowClear
      prefix={<SearchOutlined />}
      placeholder={placeholder}
      aria-label={ariaLabel}
      maxLength={MAX_QUERY_LENGTH}
      value={text}
      onChange={(event) => setText(event.target.value)}
      style={{ width: SEARCH_WIDTH, maxWidth: '100%' }}
    />
  );
}
