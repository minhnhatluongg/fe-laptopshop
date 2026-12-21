import { apiClient, API_V1, unwrap } from "./client";
import type { ApiResponse, PagedResult } from "./types";

export interface MyPermissions {
  userId: number;
  roleId: number;
  roleCode: string;
  roleName: string;
  isSuperAdmin: boolean;
  /** Có ít nhất một quyền quản trị → được vào /admin. */
  isStaff: boolean;
  permissions: string[];
}

export interface PermissionInfo {
  code: string;
  name: string;
  description: string;
}

export interface PermissionGroup {
  key: string;
  name: string;
  permissions: PermissionInfo[];
}

export interface RolePermissions {
  roleId: number;
  roleCode: string;
  roleName: string;
  isActive: boolean;
  /** Super Admin: luôn toàn quyền, không chỉnh được. */
  isLocked: boolean;
  /** Vai trò của khách: không có quyền quản trị. */
  isCustomerRole: boolean;
  userCount: number;
  permissions: string[];
  defaultPermissions: string[];
}

export interface AuditLog {
  id: number;
  userId?: number | null;
  userName?: string | null;
  userEmail?: string | null;
  entityName: string;
  entityId?: string | null;
  action: string;
  oldValues?: string | null;
  newValues?: string | null;
  ipAddress?: string | null;
  createdAt: string;
}

export interface AuditLogQuery {
  entity?: string;
  userId?: number;
  search?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

const BASE = `${API_V1}/permissions`;

export const permissionApi = {
  me: () => unwrap(apiClient.get<ApiResponse<MyPermissions>>(`${BASE}/me`)),

  catalog: () => unwrap(apiClient.get<ApiResponse<PermissionGroup[]>>(`${BASE}/catalog`)),

  roles: () => unwrap(apiClient.get<ApiResponse<RolePermissions[]>>(`${BASE}/roles`)),

  updateRole: (roleId: number, permissions: string[]) =>
    unwrap(apiClient.put<ApiResponse<RolePermissions>>(`${BASE}/roles/${roleId}`, { permissions })),

  auditLogs: (query: AuditLogQuery = {}) =>
    unwrap(apiClient.get<ApiResponse<PagedResult<AuditLog>>>(`${API_V1}/audit-logs`, { params: query })),
};
