/**
 * Permission checking service
 * Centralizes all permission logic for consistent authorization
 */

'use server';

import { createClient } from '@/lib/supabase/server';
import type { AccessLevel, EffectivePermission } from '@/types/rbac';

/**
 * Check if a user has a specific permission
 * @param userId - The user's ID
 * @param permissionKey - The permission key to check (e.g., 'manage_users')
 * @param projectId - Optional project ID for project-specific permissions
 * @returns True if user has the permission
 */
export const checkPermission = async (
  userId: string,
  permissionKey: string,
  projectId?: string
): Promise<boolean> => {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('has_permission', {
    p_user_id: userId,
    p_permission_key: permissionKey,
    p_project_id: projectId || null,
  });

  if (error) {
    console.error('Permission check error:', error);
    return false;
  }

  return data || false;
};

/**
 * Get the effective access level for a user on a project
 * Returns the highest access level from all sources (owner, direct grant, department grant)
 * @param userId - The user's ID
 * @param projectId - The project ID
 * @returns The access level or null if no access
 */
export const getProjectAccessLevel = async (
  userId: string,
  projectId: string
): Promise<AccessLevel | null> => {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('get_project_access_level', {
    p_user_id: userId,
    p_project_id: projectId,
  });

  if (error) {
    console.error('Access level check error:', error);
    return null;
  }

  return (data as AccessLevel) || null;
};

/**
 * Get user's company ID
 * @param userId - The user's ID
 * @returns The company ID or null
 */
export const getUserCompanyId = async (
  userId: string
): Promise<string | null> => {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('user_profiles')
    .select('company_id')
    .eq('id', userId)
    .single();

  if (error) {
    console.error('Get user company error:', error);
    return null;
  }

  return data?.company_id || null;
};

/**
 * Get all effective permissions for a user
 * Returns all permissions the user has across all scopes
 * @param userId - The user's ID
 * @returns Array of effective permissions
 */
export const getEffectivePermissions = async (
  userId: string
): Promise<EffectivePermission[]> => {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('get_effective_permissions', {
    p_user_id: userId,
  });

  if (error) {
    console.error('Get effective permissions error:', error);
    return [];
  }

  return (data as EffectivePermission[]) || [];
};

/**
 * Check if user can access a project
 * @param userId - The user's ID
 * @param projectId - The project ID
 * @returns True if user can view the project
 */
export const canAccessProject = async (
  userId: string,
  projectId: string
): Promise<boolean> => {
  const accessLevel = await getProjectAccessLevel(userId, projectId);
  return accessLevel !== null;
};

/**
 * Check if user can edit a project
 * @param userId - The user's ID
 * @param projectId - The project ID
 * @returns True if user has edit access or higher
 */
export const canEditProject = async (
  userId: string,
  projectId: string
): Promise<boolean> => {
  const accessLevel = await getProjectAccessLevel(userId, projectId);
  if (!accessLevel) return false;

  const editLevels: AccessLevel[] = ['edit', 'approve', 'admin'];
  return editLevels.includes(accessLevel);
};

/**
 * Check if user can delete a project
 * @param userId - The user's ID
 * @param projectId - The project ID
 * @returns True if user has admin access
 */
export const canDeleteProject = async (
  userId: string,
  projectId: string
): Promise<boolean> => {
  const accessLevel = await getProjectAccessLevel(userId, projectId);
  return accessLevel === 'admin';
};

/**
 * Check if user is company admin
 * @param userId - The user's ID
 * @returns True if user has manage_company permission
 */
export const isCompanyAdmin = async (userId: string): Promise<boolean> => {
  return checkPermission(userId, 'manage_company');
};

/**
 * Check if user can manage other users
 * @param userId - The user's ID
 * @returns True if user has manage_users permission
 */
export const canManageUsers = async (userId: string): Promise<boolean> => {
  return checkPermission(userId, 'manage_users');
};

/**
 * Check if user can view audit logs
 * @param userId - The user's ID
 * @returns True if user has view_audit permission
 */
export const canViewAudit = async (userId: string): Promise<boolean> => {
  return checkPermission(userId, 'view_audit');
};

/**
 * Require permission or throw error
 * Utility function for server actions that require specific permissions
 * @param userId - The user's ID
 * @param permissionKey - The required permission key
 * @param projectId - Optional project ID
 * @throws Error if permission check fails
 */
export const requirePermission = async (
  userId: string,
  permissionKey: string,
  projectId?: string
): Promise<void> => {
  const hasPermission = await checkPermission(userId, permissionKey, projectId);
  if (!hasPermission) {
    throw new Error('Permission denied');
  }
};

/**
 * Require company admin or throw error
 * @param userId - The user's ID
 * @throws Error if user is not company admin
 */
export const requireCompanyAdmin = async (userId: string): Promise<void> => {
  const isAdmin = await isCompanyAdmin(userId);
  if (!isAdmin) {
    throw new Error('Company admin permission required');
  }
};

/**
 * Require project access or throw error
 * @param userId - The user's ID
 * @param projectId - The project ID
 * @param minimumLevel - Minimum required access level
 * @throws Error if user doesn't have sufficient access
 */
export const requireProjectAccess = async (
  userId: string,
  projectId: string,
  minimumLevel: AccessLevel = 'view'
): Promise<void> => {
  const accessLevel = await getProjectAccessLevel(userId, projectId);

  if (!accessLevel) {
    throw new Error('Project not found or access denied');
  }

  const levelHierarchy: Record<AccessLevel, number> = {
    view: 1,
    upload: 2,
    edit: 3,
    approve: 4,
    admin: 5,
  };

  if (levelHierarchy[accessLevel] < levelHierarchy[minimumLevel]) {
    throw new Error(`Insufficient access level. Required: ${minimumLevel}`);
  }
};
