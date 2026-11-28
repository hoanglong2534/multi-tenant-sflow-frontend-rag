/**
 * Dựng tuyến từ danh mục màn hình — MỘT chỗ gắn tải lười, ranh giới lỗi và guard cho mọi màn,
 * để ba cây tuyến không lặp lại cùng một khối bọc.
 *
 *   ErrorBoundary (khoá theo đường dẫn) → Suspense → RequireModule → RequirePermission → trang
 * Hai lớp chặn theo mô-đun và quyền chỉ áp ở khu doanh nghiệp: quản trị viên nền tảng không dùng phân quyền theo vai trò.
 */
import { Skeleton } from 'antd';
import { Suspense } from 'react';
import { Navigate, Route, useLocation } from 'react-router';

import { ErrorBoundary } from '@/components/feedback/ErrorBoundary';
import { PageEnter } from '@/components/motion/PageEnter';
import { PageMountSignal } from '@/components/motion/PageMountSignal';
import { PageContainer } from '@/components/page/PageContainer';
import { pathOf, screenOf, type ScreenCode, type Tree } from '@/config/screens';
import { useTenantCode } from '@/hooks/useTenantCode';

import { RequireModule } from './guards/RequireModule';
import { RequirePermission } from './guards/RequirePermission';
import { PAGES } from './pageRegistry';
import type { LazyPage } from './lazyPage';

/** Khung xương hiện trong lúc tải mã của màn. */
function PageFallback() {
  return (
    <PageContainer>
      <Skeleton active paragraph={{ rows: 6 }} />
    </PageContainer>
  );
}

/**
 * Mỗi đường dẫn một ranh giới lỗi riêng. PageEnter cho màn vừa gắn hiệu ứng vào dự phòng (CSS ở motion.css);
 * PageMountSignal báo "màn đã vẽ xong" cho lần chuyển màn đang chờ và cho màn chờ khởi động.
 */
export function LazyScreen({ page: Page }: { page: LazyPage }) {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary key={pathname}>
      <Suspense fallback={<PageFallback />}>
        <PageEnter>
          <Page />
        </PageEnter>
        <PageMountSignal />
      </Suspense>
    </ErrorBoundary>
  );
}

/** Dựng một màn: ở khu doanh nghiệp bọc thêm lớp kiểm quyền và kiểm mô-đun theo danh mục màn, rồi tải trang. */
function ScreenElement({ code, tree }: { code: Exclude<ScreenCode, 'SCR-08'>; tree: Tree }) {
  const { access } = screenOf(code);
  let content = <LazyScreen page={PAGES[code]} />;
  if (tree === 'tenant' && access) {
    if (access.anyOf || access.tenantAdmin) {
      content = (
        <RequirePermission access={access} screen={code}>
          {content}
        </RequirePermission>
      );
    }
    if (access.module) {
      content = (
        <RequireModule module={access.module} screen={code}>
          {content}
        </RequireModule>
      );
    }
  }
  return content;
}

/** Mọi tuyến của các màn trong `codes` thuộc cây `tree`, trừ biến thể toàn màn `/first-login/*` (gắn riêng ngoài khung) */
export function renderScreenRoutes(tree: Tree, codes: readonly Exclude<ScreenCode, 'SCR-08'>[]) {
  return codes.flatMap((code) =>
    screenOf(code)
      .routes.filter((route) => route.tree === tree && !route.path.startsWith('first-login/'))
      .map((route) =>
        route.path === '' ? (
          <Route key={`${code}:index`} index element={<ScreenElement code={code} tree={tree} />} />
        ) : (
          <Route key={`${code}:${route.path}`} path={route.path} element={<ScreenElement code={code} tree={tree} />} />
        ),
      ),
  );
}

/** Địa chỉ không khớp tuyến nào trong một cây → trang Trạng thái hệ thống, biến thể "không tìm thấy", của đúng cây. */
export function NotFoundRedirect({ tree }: { tree: Tree }) {
  const tenantCode = useTenantCode();
  const target =
    tree === 'tenant' && tenantCode
      ? pathOf('SCR-09', { kind: 'not-found', tenantCode }, 'tenant')
      : pathOf('SCR-09', { kind: 'not-found' }, tree === 'admin' ? 'admin' : 'public');
  return <Navigate to={target} replace />;
}
