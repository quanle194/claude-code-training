/**
 * Role-Based Access Control (RBAC) types
 */

export type ScopeType = 'company' | 'department' | 'project';

export type AccessLevel = 'view' | 'upload' | 'edit' | 'approve' | 'admin';

export type GranteeType = 'user' | 'department';

export type PermissionCategory =
  | 'company'
  | 'project'
  | 'document'
  | 'user'
  | 'audit'
  | 'role';

/**
 * Permission entity
 */
export type Permission = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  category: PermissionCategory;
  created_at: string;
};

/**
 * Role entity
 */
export type Role = {
  id: string;
  company_id: string | null;
  name: string;
  description: string | null;
  is_system: boolean;
  created_at: string;
  updated_at: string;
};

/**
 * Role with permissions
 */
export type RoleWithPermissions = Role & {
  permissions: Permission[];
};

/**
 * Input for creating a new role
 */
export type CreateRoleInput = {
  name: string;
  description?: string;
  permission_ids: string[];
};

/**
 * Input for updating a role
 */
export type UpdateRoleInput = {
  name?: string;
  description?: string;
  permission_ids?: string[];
};

/**
 * Role-permission mapping
 */
export type RolePermission = {
  role_id: string;
  permission_id: string;
};

/**
 * User role assignment
 */
export type UserRole = {
  id: string;
  user_id: string;
  role_id: string;
  scope_type: ScopeType;
  scope_id: string | null;
  valid_from: string;
  valid_until: string | null;
  created_at: string;
};

/**
 * User role with role details
 */
export type UserRoleWithDetails = UserRole & {
  role: Role;
};

/**
 * Input for assigning a role to a user
 */
export type AssignRoleInput = {
  user_id: string;
  role_id: string;
  scope_type: ScopeType;
  scope_id?: string;
  valid_from?: string;
  valid_until?: string;
};

/**
 * Project access grant
 */
export type ProjectAccess = {
  id: string;
  project_id: string;
  grantee_type: GranteeType;
  grantee_id: string;
  access_level: AccessLevel;
  granted_by: string;
  granted_at: string;
  expires_at: string | null;
};

/**
 * Project access with grantee details
 */
export type ProjectAccessWithDetails = ProjectAccess & {
  grantee_name: string;
  granted_by_name: string;
};

/**
 * Input for granting project access
 */
export type GrantProjectAccessInput = {
  project_id: string;
  grantee_type: GranteeType;
  grantee_id: string;
  access_level: AccessLevel;
  expires_at?: string;
};

/**
 * Input for updating project access
 */
export type UpdateProjectAccessInput = {
  access_level?: AccessLevel;
  expires_at?: string;
};

/**
 * Effective permission for a user
 */
export type EffectivePermission = {
  permission_key: string;
  scope_type: ScopeType;
  scope_id: string | null;
};

/**
 * Access level hierarchy (for comparison)
 */
export const ACCESS_LEVEL_HIERARCHY: Record<AccessLevel, number> = {
  view: 1,
  upload: 2,
  edit: 3,
  approve: 4,
  admin: 5,
};

/**
 * Helper to compare access levels
 */
export const isAccessLevelGreaterOrEqual = (
  level1: AccessLevel,
  level2: AccessLevel
): boolean => {
  return ACCESS_LEVEL_HIERARCHY[level1] >= ACCESS_LEVEL_HIERARCHY[level2];
};

/**
 * Helper to get the highest access level
 */
export const getHighestAccessLevel = (
  levels: (AccessLevel | null)[]
): AccessLevel | null => {
  const validLevels = levels.filter((l): l is AccessLevel => l !== null);
  if (validLevels.length === 0) return null;

  return validLevels.reduce((highest, current) =>
    ACCESS_LEVEL_HIERARCHY[current] > ACCESS_LEVEL_HIERARCHY[highest]
      ? current
      : highest
  );
};
