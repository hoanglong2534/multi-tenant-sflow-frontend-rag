/**
 * Trang trạng thái hệ thống — MỘT màn cho mọi tình huống "không đi tiếp được", 7 biến thể: không có quyền, mô-đun
 * ngoài gói, không tìm thấy, vượt hạn mức, doanh nghiệp bị khoá, đã bị xoá, lỗi máy chủ.
 *
 * Loại lấy từ địa chỉ (chỉ nhận 7 giá trị đã biết); chi tiết lỗi lấy từ `state` của bộ định tuyến, KHÔNG từ địa chỉ,
 * nên không ai chèn được chữ lên trang này qua URL. Mã quyền, mã màn, mã mô-đun được đổi thành tên nghiệp vụ —
 * không hiện tên bảng, tên lớp, vết lỗi. Không phân biệt "không có" với "thuộc doanh nghiệp khác", để không ai dò được dữ liệu.
 */
import {
  ApiOutlined,
  ClockCircleOutlined,
  DisconnectOutlined,
  ExclamationCircleOutlined,
  LockOutlined,
  SearchOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { Button, Flex, Result, theme } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams } from 'react-router';
import { useShallow } from 'zustand/react/shallow';

import { BrandMark } from '@/components/brand/BrandMark';
import { MessageText } from '@/components/feedback/MessageText';
import { SplitText } from '@/components/motion/SplitText';
import { isMsgCode, type MsgCode } from '@/config/messages';
import { homePathOf, pathOf, screenOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import type { StatusPageState } from '@/lib/api/errorHandler';
import { STATUS_KINDS, type StatusKind } from '@/lib/api/errorMapping';
import { logout } from '@/lib/store/sessionActions';
import { useSessionStore } from '@/lib/store/sessionStore';

const DEFAULT_CODE: Record<StatusKind, MsgCode> = {
  forbidden: 'MSG-30',
  module: 'MSG-31',
  'not-found': 'MSG-32',
  quota: 'MSG-40',
  'tenant-locked': 'MSG-13',
  gone: 'MSG-33',
  'server-error': 'MSG-50',
};

const ICONS: Record<StatusKind, ReactNode> = {
  forbidden: <LockOutlined />,
  module: <ApiOutlined />,
  'not-found': <SearchOutlined />,
  quota: <ClockCircleOutlined />,
  'tenant-locked': <StopOutlined />,
  gone: <DisconnectOutlined />,
  'server-error': <ExclamationCircleOutlined />,
};

function isStatusKind(value: string | undefined): value is StatusKind {
  return (STATUS_KINDS as readonly string[]).includes(value ?? '');
}

/** Trang trạng thái hệ thống; biến thể lấy từ địa chỉ, chi tiết lỗi lấy từ `state`. */
export function SystemStatusPage() {
  const { t } = useTranslation(['common']);
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const params = useParams<{ kind: string }>();
  const location = useLocation();
  const session = useSessionStore(useShallow((s) => ({ status: s.status, scope: s.scope, tenantCode: s.tenantCode })));

  const kind: StatusKind = isStatusKind(params.kind) ? params.kind : 'not-found';
  const state = (location.state ?? {}) as StatusPageState;
  const error = state.error && isMsgCode(state.error.code) ? state.error : null;
  const code: MsgCode = error && isMsgCode(error.code) ? error.code : DEFAULT_CODE[kind];

  // Tên dễ đọc cho câu "không đủ quyền" và "mô-đun ngoài gói" — hiện tên chức năng, không hiện mã quyền kỹ thuật
  const screenName = state.screen ? t(`${screenOf(state.screen).ns}:screens.${state.screen}`) : t('common:status.thisFeature');
  const permissionNames = state.permissions?.length
    ? state.permissions.map((code) => t(`common:permission.${code}`)).join(', ')
    : t('common:status.suitablePermission');
  const messageParams = {
    ...(error?.params ?? {}),
    tenChucNang: screenName,
    tenQuyenBangNgonNguNghiepVu: permissionNames,
    tenMoDun: state.module ? t(`common:module.${state.module}`) : t('common:status.thisModule'),
  };

  const authenticated = session.status === 'authenticated' && session.scope !== null;
  const home = authenticated && session.scope ? homePathOf(session.scope, session.tenantCode) : null;

  const back = (
    <Button key="back" onClick={() => navigate(-1)}>
      {t('common:action.back')}
    </Button>
  );
  const goHome = home ? (
    <Button key="home" type="primary" onClick={() => navigate(home)}>
      {t('common:action.home')}
    </Button>
  ) : null;
  const buttons: Record<StatusKind, ReactNode[]> = {
    forbidden: [back, goHome],
    module: [goHome],
    'not-found': [back, goHome],
    quota: [back],
    'tenant-locked': [
      <Button key="relogin" type="primary" onClick={() => void logout()}>
        {t('common:action.loginAgain')}
      </Button>,
    ],
    gone: [
      <Button key="notifications" type="primary" onClick={() => navigate(pathOf('SCR-07', { tenantCode: session.tenantCode ?? '' }))}>
        {t('common:action.toNotifications')}
      </Button>,
    ],
    'server-error': [
      <Button key="retry" onClick={() => window.location.reload()}>
        {t('common:action.retry')}
      </Button>,
      goHome,
    ],
  };

  const content = (
    <Result
      icon={<span style={{ fontSize: token.fontSizeHeading1 * 2, color: token.colorTextTertiary }}>{ICONS[kind]}</span>}
      title={<SplitText key={kind} text={t(`common:status.title.${kind}`)} />}
      subTitle={
        <MessageText
          code={code}
          params={messageParams}
          serverMessage={error?.serverMessage}
          serverAction={error?.serverAction}
          reference={error?.reference}
        />
      }
      extra={<Flex justify="center" gap={token.marginSM} wrap>{buttons[kind]}</Flex>}
    />
  );

  // Chưa đăng nhập (ví dụ mã doanh nghiệp sai ở trang đăng nhập): nhận diện mặc định nền tảng, không có khung trang
  if (!authenticated) {
    return (
      <Flex vertical align="center" justify="center" gap={token.marginLG} style={{ minHeight: '100vh', padding: token.padding }}>
        <BrandMark size="lg" />
        {content}
      </Flex>
    );
  }
  return content;
}
