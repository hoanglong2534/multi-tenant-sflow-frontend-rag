/**
 * Ô tìm mã đơn trên thanh trên của khu doanh nghiệp: gõ đúng mã đơn rồi Enter → mở thẳng trang chi tiết đơn. Chỉ tìm trong
 * những đơn người dùng được xem (toàn bộ nếu có quyền xem toàn bộ; không thì đơn liên quan tới mình rồi đơn của đơn vị mình
 * phụ trách). Không thấy → câu "không tìm thấy" ngay dưới ô. Phím tắt Ctrl+K (⌘K trên máy Mac) đưa con trỏ vào ô.
 */
import { SearchOutlined } from '@ant-design/icons';
import { Input, Tooltip, type InputRef } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { ticketLookupApi, type LookupScope } from '@/lib/directory/ticketLookupApi';
import { useSessionStore } from '@/lib/store/sessionStore';

/** Độ dài tối đa của mã đơn gõ vào. */
const MAX_CODE_LENGTH = 50;
/** Phím đi cùng Ctrl/⌘ để đưa con trỏ vào ô. */
const SHORTCUT_KEY = 'k';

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

/** Ô tìm mã đơn. */
export function TicketCodeSearch({ width }: { width: number }) {
  const { t } = useTranslation('common');
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const scopes = useLookupScopes();
  const inputRef = useRef<InputRef>(null);
  const [code, setCode] = useState('');
  const [searching, setSearching] = useState(false);
  const [notFound, setNotFound] = useState(false);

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
  }, []);

  /** Tra lần lượt từng phạm vi; phạm vi nào lỗi (ví dụ không còn phụ trách đơn vị) thì bỏ qua, tra phạm vi sau. */
  const search = async () => {
    const wanted = code.trim();
    if (!wanted) return;
    setSearching(true);
    setNotFound(false);
    let foundId: number | null = null;
    for (const scope of scopes) {
      foundId = await ticketLookupApi.findInScope(scope, wanted).catch(() => null);
      if (foundId !== null) break;
    }
    setSearching(false);
    if (foundId === null) {
      setNotFound(true);
      return;
    }
    setCode('');
    navigate(screenPath('SCR-54', { ticketId: foundId }));
  };

  return (
    <Tooltip open={notFound} title={<MessageText code="MSG-32" />} placement="bottom" color="red">
      <Input
        ref={inputRef}
        allowClear
        prefix={<SearchOutlined />}
        suffix={<kbd style={{ fontSize: 11, opacity: 0.6 }}>Ctrl K</kbd>}
        placeholder={t('layout.searchTicket')}
        aria-label={t('layout.searchTicket')}
        maxLength={MAX_CODE_LENGTH}
        value={code}
        status={notFound ? 'error' : undefined}
        disabled={searching}
        onChange={(event) => {
          setCode(event.target.value);
          setNotFound(false);
        }}
        onBlur={() => setNotFound(false)}
        onPressEnter={() => void search()}
        style={{ width }}
      />
    </Tooltip>
  );
}
