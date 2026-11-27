/**
 * Hook dữ liệu của các trang vai trò: bảng vai trò, một vai trò, danh mục quyền, tạo, sửa, xoá vai trò. Sửa tập quyền xong
 * thì nạp lại phiên — người đang đăng nhập có thể vừa bị đổi quyền, menu phải đổi theo ngay.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import type { PageQuery } from '@/lib/api/pagination';
import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';
import { refreshSession } from '@/lib/store/sessionActions';
import { useSessionStore } from '@/lib/store/sessionStore';

import type { RoleInput } from '../types/rbac';

import { roleApi } from './roleApi';

/** Mọi thay đổi vai trò làm mới cả nhóm cơ cấu: số người giữ, vai trò mặc định của chức danh, bảng nhân viên. */
const ORGANIZATION_KEYS = [queryKeys.organization.all];

/** Số vai trò tối đa nạp cho ô chọn vai trò — doanh nghiệp hiếm khi có nhiều hơn. */
const ROLE_PICK_LIMIT = 100;

/**
 * Một trang bảng vai trò.
 * @param enabled `false` để chưa nạp (ví dụ popup chưa mở).
 */
export function useRoleList(query: PageQuery, enabled = true) {
  return useQuery({
    queryKey: queryKeys.organization.roleList(query),
    queryFn: () => roleApi.listRoles(query),
    placeholderData: keepPreviousData,
    enabled,
    meta: { errorMode: 'inline' },
  });
}

/** Mọi vai trò của doanh nghiệp — cho ô chọn vai trò ở bộ lọc và popup gán vai trò. */
export function useAllRoles(enabled = true) {
  return useRoleList({ page: 0, size: ROLE_PICK_LIMIT, sort: ['roleName,asc'] }, enabled);
}

/** Cách nạp một vai trò kèm tập mã quyền — dùng chung cho `useRole` và chỗ cần nạp nhiều vai trò một lúc. */
export function roleQueryOptions(id: number) {
  return {
    queryKey: queryKeys.organization.role(id),
    queryFn: () => roleApi.getRole(id),
    meta: { errorMode: 'inline' as const },
  };
}

/**
 * Một vai trò kèm tập mã quyền.
 * @param id `null` khi trang đang ở chế độ tạo mới và không chép từ vai trò nào — không nạp.
 */
export function useRole(id: number | null) {
  return useQuery({ ...roleQueryOptions(id ?? 0), enabled: id !== null });
}

/** Danh mục quyền cố định gom nhóm — nạp lại khi đổi ngôn ngữ vì tên quyền theo ngôn ngữ. */
export function usePermissionCatalog() {
  const language = useSessionStore((state) => state.language);
  return useQuery({
    queryKey: queryKeys.organization.permissions(language),
    queryFn: () => roleApi.listPermissionGroups(),
    meta: { errorMode: 'inline' },
  });
}

/** Tạo vai trò; lỗi trả về để biểu mẫu tự hiện dưới ô. */
export function useCreateRole() {
  return useAppMutation({
    mutationFn: (input: RoleInput) => roleApi.createRole(input),
    successCode: 'MSG-01',
    invalidate: ORGANIZATION_KEYS,
    errorMode: 'inline',
  });
}

/** Sửa vai trò và tập quyền; xong thì nạp lại phiên của chính mình. */
export function useUpdateRole() {
  return useAppMutation({
    mutationFn: ({ id, input }: { id: number; input: RoleInput }) => roleApi.updateRole(id, input),
    successCode: 'MSG-01',
    invalidate: ORGANIZATION_KEYS,
    errorMode: 'inline',
    onSuccess: () => refreshSession(),
  });
}

/** Xoá vai trò không còn người giữ; lỗi trả về để hộp xác nhận hiện danh sách người đang giữ. */
export function useDeleteRole() {
  return useAppMutation({
    mutationFn: (id: number) => roleApi.deleteRole(id),
    invalidate: ORGANIZATION_KEYS,
    errorMode: 'inline',
  });
}
