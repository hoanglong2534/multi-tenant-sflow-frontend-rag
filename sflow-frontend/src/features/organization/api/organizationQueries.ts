/** Hook dữ liệu của các trang cơ cấu tổ chức: cấp tổ chức, cây và bảng đơn vị, chức danh, danh sách vai trò, nhận diện doanh nghiệp. */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';
import { refreshSession } from '@/lib/store/sessionActions';

import type { BrandingInput } from '../types/branding';
import type {
  DepartmentInput,
  DepartmentMoveInput,
  DepartmentQuery,
  OrgLevelInput,
  PositionInput,
  PositionQuery,
} from '../types/organization';

import { brandingApi } from './brandingApi';
import { departmentApi } from './departmentApi';
import { orgLevelApi } from './orgLevelApi';
import { positionApi } from './positionApi';
import { roleApi } from './roleApi';

/** Số vai trò tối đa nạp cho ô chọn vai trò mặc định — doanh nghiệp hiếm khi có nhiều hơn. */
const ROLE_OPTION_LIMIT = 100;

/** Mọi thay đổi cơ cấu làm mới cả nhóm: số đơn vị của cấp, cây, bảng, số người giữ chức danh đều liên quan nhau. */
const ORGANIZATION_KEYS = [queryKeys.organization.all];

// ─── Cấp tổ chức ──────────────────────────────────────────────────────────────────────────────────────

/** Danh mục cấp tổ chức, sắp theo thứ tự cấp. */
export function useOrgLevels() {
  return useQuery({
    queryKey: queryKeys.organization.levels,
    queryFn: () => orgLevelApi.listOrgLevels(),
    meta: { errorMode: 'inline' },
  });
}

/** Thêm cấp tổ chức; lỗi trả về để biểu mẫu tự hiện dưới ô. */
export function useCreateOrgLevel() {
  return useAppMutation({
    mutationFn: (input: OrgLevelInput) => orgLevelApi.createOrgLevel(input),
    successCode: 'MSG-01',
    invalidate: ORGANIZATION_KEYS,
    errorMode: 'inline',
  });
}

/** Sửa tên và mô tả cấp tổ chức. */
export function useUpdateOrgLevel() {
  return useAppMutation({
    mutationFn: ({ id, input }: { id: number; input: OrgLevelInput }) => orgLevelApi.updateOrgLevel(id, input),
    successCode: 'MSG-01',
    invalidate: ORGANIZATION_KEYS,
    errorMode: 'inline',
  });
}

/** Đổi thứ tự cấp; bị chặn thì bộ xử lý chung báo lỗi và trang vẽ lại thứ tự cũ. */
export function useReorderOrgLevels() {
  return useAppMutation({
    mutationFn: (orderedIds: number[]) => orgLevelApi.reorderOrgLevels(orderedIds),
    successCode: 'MSG-01',
    invalidate: ORGANIZATION_KEYS,
  });
}

/** Xoá cấp tổ chức chưa có đơn vị. */
export function useDeleteOrgLevel() {
  return useAppMutation({
    mutationFn: (id: number) => orgLevelApi.deleteOrgLevel(id),
    invalidate: ORGANIZATION_KEYS,
  });
}

// ─── Đơn vị ───────────────────────────────────────────────────────────────────────────────────────────

/** Cả cây đơn vị. */
export function useDepartmentTree() {
  return useQuery({
    queryKey: queryKeys.organization.tree,
    queryFn: () => departmentApi.getDepartmentTree(),
    meta: { errorMode: 'inline' },
  });
}

/**
 * Một trang bảng đơn vị; đổi trang, đổi lọc vẫn giữ bảng cũ trên màn trong lúc tải.
 * @param enabled `false` khi trang đang ở chế độ cây — không gọi máy chủ.
 */
export function useDepartments(query: DepartmentQuery, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.organization.departments(query),
    queryFn: () => departmentApi.listDepartments(query),
    placeholderData: keepPreviousData,
    enabled,
    meta: { errorMode: 'inline' },
  });
}

/** Thêm đơn vị; lỗi trả về để biểu mẫu tự hiện. */
export function useCreateDepartment() {
  return useAppMutation({
    mutationFn: (input: DepartmentInput) => departmentApi.createDepartment(input),
    successCode: 'MSG-01',
    invalidate: ORGANIZATION_KEYS,
    errorMode: 'inline',
  });
}

/** Sửa đơn vị; lỗi trả về để biểu mẫu tự hiện. */
export function useUpdateDepartment() {
  return useAppMutation({
    mutationFn: ({ id, input }: { id: number; input: DepartmentInput }) => departmentApi.updateDepartment(id, input),
    successCode: 'MSG-01',
    invalidate: ORGANIZATION_KEYS,
    errorMode: 'inline',
  });
}

/** Kéo thả đổi đơn vị cha; bị chặn thì bộ xử lý chung báo lỗi, cây nạp lại thứ tự cũ. */
export function useMoveDepartment() {
  return useAppMutation({
    mutationFn: ({ id, input }: { id: number; input: DepartmentMoveInput }) => departmentApi.moveDepartment(id, input),
    successCode: 'MSG-01',
    invalidate: ORGANIZATION_KEYS,
  });
}

/** Xoá đơn vị không còn nhân viên và đơn vị con. */
export function useDeleteDepartment() {
  return useAppMutation({
    mutationFn: (id: number) => departmentApi.deleteDepartment(id),
    invalidate: ORGANIZATION_KEYS,
  });
}

// ─── Chức danh và vai trò ──────────────────────────────────────────────────────────────────────────

/**
 * Một trang danh mục chức danh.
 * @param enabled `false` thì không gọi máy chủ — người xem không có quyền xem chức danh.
 */
export function usePositions(query: PositionQuery, enabled = true) {
  return useQuery({
    queryKey: queryKeys.organization.positions(query),
    queryFn: () => positionApi.listPositions(query),
    placeholderData: keepPreviousData,
    enabled,
    meta: { errorMode: 'inline' },
  });
}

/**
 * Mọi chức danh, sắp theo thứ bậc — cho khối xem trước thang bậc và ô chọn chức danh.
 * @param enabled `false` thì không gọi máy chủ — người xem không có quyền xem chức danh.
 */
export function usePositionLadder(enabled = true) {
  const MAX_PAGE_SIZE = 100;
  return usePositions({ page: 0, size: MAX_PAGE_SIZE, sort: ['rankLevel,asc', 'positionName,asc'] }, enabled);
}

/** Thêm chức danh; lỗi trả về để biểu mẫu tự hiện. */
export function useCreatePosition() {
  return useAppMutation({
    mutationFn: (input: PositionInput) => positionApi.createPosition(input),
    successCode: 'MSG-01',
    invalidate: ORGANIZATION_KEYS,
    errorMode: 'inline',
  });
}

/** Sửa chức danh; lỗi trả về để biểu mẫu tự hiện. */
export function useUpdatePosition() {
  return useAppMutation({
    mutationFn: ({ id, input }: { id: number; input: PositionInput }) => positionApi.updatePosition(id, input),
    successCode: 'MSG-01',
    invalidate: ORGANIZATION_KEYS,
    errorMode: 'inline',
  });
}

/** Xoá chức danh không còn người giữ. */
export function useDeletePosition() {
  return useAppMutation({
    mutationFn: (id: number) => positionApi.deletePosition(id),
    invalidate: ORGANIZATION_KEYS,
  });
}

/**
 * Danh sách vai trò để chọn vai trò mặc định của chức danh.
 * @param enabled chỉ nạp khi người dùng mở biểu mẫu chức danh.
 */
export function useRoleOptions(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.organization.roles,
    queryFn: () => roleApi.listRoles({ page: 0, size: ROLE_OPTION_LIMIT }),
    enabled,
    meta: { errorMode: 'inline' },
  });
}

// ─── Nhận diện doanh nghiệp ─────────────────────────────────────────────────────────────────────────

/** Cấu hình nhận diện hiện tại. */
export function useBranding() {
  return useQuery({
    queryKey: queryKeys.branding,
    queryFn: () => brandingApi.getBranding(),
    meta: { errorMode: 'inline' },
  });
}

/** Nạp lại phiên để khung ứng dụng (logo, màu, tên trên thanh bên) đổi theo nhận diện mới ngay. */
async function applyToShell(): Promise<void> {
  await refreshSession();
}

/** Lưu màu và tên hiển thị. */
export function useSaveBranding() {
  return useAppMutation({
    mutationFn: (input: BrandingInput) => brandingApi.saveBranding(input),
    successCode: 'MSG-01',
    invalidate: [queryKeys.branding],
    onSuccess: applyToShell,
  });
}

/** Tải logo mới; lỗi trả về để trang hiện câu báo cạnh ô tải. */
export function useUploadLogo() {
  return useAppMutation({
    mutationFn: (file: File) => brandingApi.uploadLogo(file),
    invalidate: [queryKeys.branding],
    errorMode: 'inline',
    onSuccess: applyToShell,
  });
}

/** Khôi phục nhận diện mặc định của nền tảng. */
export function useResetBranding() {
  return useAppMutation({
    mutationFn: () => brandingApi.resetBranding(),
    successCode: 'MSG-01',
    invalidate: [queryKeys.branding],
    onSuccess: applyToShell,
  });
}
