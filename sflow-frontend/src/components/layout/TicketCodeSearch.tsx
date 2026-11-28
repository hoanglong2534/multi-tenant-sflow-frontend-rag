/**
 * Ô tìm mã đơn trên thanh trên của khu doanh nghiệp: gõ đúng mã đơn rồi Enter → mở thẳng trang chi tiết đơn. Chỉ tìm trong
 * những đơn người dùng được xem (toàn bộ nếu có quyền xem toàn bộ; không thì đơn liên quan tới mình rồi đơn của đơn vị mình
 * phụ trách). Không thấy → câu "không tìm thấy" ngay dưới ô; máy chủ lỗi → câu "không tải được dữ liệu", để người dùng không
 * tưởng đơn không tồn tại. Phím tắt Ctrl+K (⌘K trên máy Mac) đưa con trỏ vào ô.
 */
import { SearchOutlined } from '@ant-design/icons';
import { Input, Tooltip, type InputRef } from 'antd';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import type { MsgCode } from '@/config/messages';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { isAppError } from '@/lib/api/envelope';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { ticketLookupApi, type LookupScope } from '@/lib/directory/ticketLookupApi';
import { useSessionStore } from '@/lib/store/sessionStore';

/** Độ dài tối đa của mã đơn gõ vào. */
const MAX_CODE_LENGTH = 50;
/** Phím đi cùng Ctrl/⌘ để đưa con trỏ vào ô. */
const SHORTCUT_KEY = 'k';
/** Mã HTTP của một phạm vi không tra được vì thiếu quyền hoặc không còn — bỏ qua, tra phạm vi sau. */
const SKIPPABLE_STATUSES = [403, 404];
/** Câu báo dưới ô khi không phạm vi nào có đơn mang mã này ("Không tìm thấy…"). */
const NOT_FOUND_MESSAGE: MsgCode = 'MSG-32';
/** Câu báo dưới ô khi máy chủ lỗi nên chưa tra được ("Không tải được dữ liệu…"). */
const LOAD_FAILED_MESSAGE: MsgCode = 'MSG-50';

/** Các phạm vi lần lượt tra theo quyền của người dùng. */
function useLookupScopes(): LookupScope[] {
  const canViewAll = usePermission('TICKET_VIEW_ALL');
  const canViewDept = usePermission('TICKET_VIEW_DEPT');
  const managed = useSessionStore((state) => state.managedDepartmentIds);
  if (canViewAll) return ['all'];
  const scopes: LookupScope[] = ['related'];
  if (canViewDept && managed.length > 0) scopes.push('department');
  return scopes;
}

/** Tham số của ô tìm mã đơn. */
interface TicketCodeSearchProps {
  /** Bề rộng ô: số điểm ảnh, hoặc `'100%'` khi nằm trong ngăn kéo tìm kiếm trên điện thoại. */
  width: number | string;
  /** Ô nhập của nơi chứa muốn tự đặt con trỏ (ngăn kéo tìm kiếm trên điện thoại đặt khi đã mở xong). */
  inputRef?: RefObject<InputRef>;
  /** Gọi khi đã tìm thấy và chuyển sang trang chi tiết đơn — để nơi chứa đóng ngăn kéo. */
  onFound?: () => void;
  /** Ẩn gợi ý phím tắt Ctrl K — điện thoại không có bàn phím vật lý. */
  hideShortcut?: boolean;
}

/** Ô tìm mã đơn. */
export function TicketCodeSearch({ width, inputRef: outerRef, onFound, hideShortcut = false }: TicketCodeSearchProps) {
  const { t } = useTranslation('common');
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const scopes = useLookupScopes();
  const ownRef = useRef<InputRef>(null);
  const inputRef = outerRef ?? ownRef;
  const [code, setCode] = useState('');
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState<MsgCode | null>(null);

  // Phím tắt Ctrl+K / ⌘K ở mọi chỗ trong trang
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === SHORTCUT_KEY) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inputRef]);

  /**
   * Tra lần lượt từng phạm vi. Phạm vi bị từ chối quyền hoặc không còn (ví dụ thôi phụ trách đơn vị) thì tra phạm vi sau;
   * lỗi khác (máy chủ hỏng, mất mạng) thì dừng và báo không tải được — không báo nhầm thành "không tìm thấy".
   */
  const search = async () => {
    const wanted = code.trim();
    if (!wanted) return;
    setSearching(true);
    setNotice(null);
    let foundId: number | null = null;
    let failed = false;
    for (const scope of scopes) {
      try {
        foundId = await ticketLookupApi.findInScope(scope, wanted);
      } catch (error) {
        if (isAppError(error) && SKIPPABLE_STATUSES.includes(error.status)) continue;
        failed = true;
        break;
      }
      if (foundId !== null) break;
    }
    setSearching(false);
    if (failed) {
      setNotice(LOAD_FAILED_MESSAGE);
      return;
    }
    if (foundId === null) {
      setNotice(NOT_FOUND_MESSAGE);
      return;
    }
    setCode('');
    onFound?.();
    navigate(screenPath('SCR-54', { ticketId: foundId }));
  };

  return (
    <Tooltip open={notice !== null} title={notice ? <MessageText code={notice} /> : null} placement="bottom" color="red">
      <Input
        ref={inputRef}
        allowClear
        prefix={<SearchOutlined />}
        suffix={hideShortcut ? undefined : <kbd style={{ fontSize: 11, opacity: 0.6 }}>Ctrl K</kbd>}
        placeholder={t('layout.searchTicket')}
        aria-label={t('layout.searchTicket')}
        maxLength={MAX_CODE_LENGTH}
        value={code}
        status={notice ? 'error' : undefined}
        disabled={searching}
        onChange={(event) => {
          setCode(event.target.value);
          setNotice(null);
        }}
        onBlur={() => setNotice(null)}
        onPressEnter={() => void search()}
        style={{ width }}
      />
    </Tooltip>
  );
}
