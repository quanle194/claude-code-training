/**
 * Server actions for role and permission management
 */

'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requirePermission, getUserCompanyId } from '@/lib/services/permission-service';
import { logAudit } from '@/lib/services/audit-service';
import { AUDIT_ACTIONS, RESOURCE_TYPES } from '@/types/audit';
import type { ActionResponse } from '@/types/action-response';
import type {
  Role,
  RoleWithPermissions,
  Permission,
  CreateRoleInput,
  UpdateRoleInput,
  AssignRoleInput,
  UserRole,
  UserRoleWithDetails,
} from '@/types/rbac';
import {
  createRoleSchema,
  updateRoleSchema,
  assignRoleSchema,
} from '@/lib/validations/rbac-validation';

/**
 * Get all permissions
 */
export const getAllPermissions = async (): Promise<
  ActionResponse<Permission[]>
> => {
  try {
    const supabase = await createClient();

    const { data: permissions, error } = await supabase
      .from('permissions')
      .select('*')
      .order('category, name');

    if (error) {
      console.error('Get permissions error:', error);
      return { error: 'Failed to get permissions' };
    }

    return { data: permissions };
  } catch (error) {
    console.error('Get permissions error:', error);
    return { error: 'An unexpected error occurred' };
  }
};

/**
 * Get all roles for the company (including system roles)
 */
export const getCompanyRoles = async (): Promise<
  ActionResponse<RoleWithPermissions[]>
> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    const companyId = await getUserCompanyId(user.id);

    const { data: roles, error } = await supabase
      .from('roles')
      .select(
        `
        *,
        permissions:role_permissions(
          permission:permissions(*)
        )
      `
      )
      .or(`company_id.eq.${companyId},is_system.eq.true`)
      .order('is_system', { ascending: false })
      .order('name');

    if (error) {
      console.error('Get roles error:', error);
      return { error: 'Failed to get roles' };
    }

    // Transform data
    const rolesWithPermissions: RoleWithPermissions[] = (roles || []).map(
      (role: any) => ({
        id: role.id,
        company_id: role.company_id,
        name: role.name,
        description: role.description,
        is_system: role.is_system,
        created_at: role.created_at,
        updated_at: role.updated_at,
        permissions: role.permissions.map((rp: any) => rp.permission),
      })
    );

    return { data: rolesWithPermissions };
  } catch (error) {
    console.error('Get roles error:', error);
    return { error: 'An unexpected error occurred' };
  }
};

/**
 * Create a custom role
 */
export const createRole = async (
  input: CreateRoleInput
): Promise<ActionResponse<Role>> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Validate input
    const validatedInput = createRoleSchema.parse(input);

    // Check permission
    await requirePermission(user.id, 'manage_roles');

    const companyId = await getUserCompanyId(user.id);
    if (!companyId) {
      return { error: 'Company not found' };
    }

    // Create role
    const { data: role, error: roleError } = await supabase
      .from('roles')
      .insert({
        company_id: companyId,
        name: validatedInput.name,
        description: validatedInput.description,
        is_system: false,
      })
      .select()
      .single();

    if (roleError) {
      console.error('Create role error:', roleError);
      return { error: 'Failed to create role' };
    }

    // Assign permissions to role
    const rolePermissions = validatedInput.permission_ids.map(
      (permissionId) => ({
        role_id: role.id,
        permission_id: permissionId,
      })
    );

    const { error: permError } = await supabase
      .from('role_permissions')
      .insert(rolePermissions);

    if (permError) {
      console.error('Assign role permissions error:', permError);
      // Rollback role creation
      await supabase.from('roles').delete().eq('id', role.id);
      return { error: 'Failed to assign permissions' };
    }

    // Log audit event
    await logAudit(user.id, companyId, {
      action: AUDIT_ACTIONS.ROLE_CREATE,
      resource_type: RESOURCE_TYPES.ROLE,
      resource_id: role.id,
      resource_name: role.name,
    });

    revalidatePath('/admin/roles');

    return { data: role };
  } catch (error: any) {
    console.error('Create role error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};

/**
 * Update a custom role
 */
export const updateRole = async (
  roleId: string,
  input: UpdateRoleInput
): Promise<ActionResponse<Role>> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Validate input
    const validatedInput = updateRoleSchema.parse(input);

    // Check permission
    await requirePermission(user.id, 'manage_roles');

    // Check if role is system role
    const { data: role } = await supabase
      .from('roles')
      .select('is_system, name')
      .eq('id', roleId)
      .single();

    if (role?.is_system) {
      return { error: 'Cannot modify system roles' };
    }

    // Update role
    if (validatedInput.name || validatedInput.description !== undefined) {
      const { error: updateError } = await supabase
        .from('roles')
        .update({
          name: validatedInput.name,
          description: validatedInput.description,
        })
        .eq('id', roleId);

      if (updateError) {
        console.error('Update role error:', updateError);
        return { error: 'Failed to update role' };
      }
    }

    // Update permissions if provided
    if (validatedInput.permission_ids) {
      // Remove existing permissions
      await supabase.from('role_permissions').delete().eq('role_id', roleId);

      // Add new permissions
      if (validatedInput.permission_ids.length > 0) {
        const rolePermissions = validatedInput.permission_ids.map(
          (permissionId) => ({
            role_id: roleId,
            permission_id: permissionId,
          })
        );

        const { error: permError } = await supabase
          .from('role_permissions')
          .insert(rolePermissions);

        if (permError) {
          console.error('Update role permissions error:', permError);
          return { error: 'Failed to update permissions' };
        }
      }
    }

    // Get updated role
    const { data: updatedRole } = await supabase
      .from('roles')
      .select('*')
      .eq('id', roleId)
      .single();

    // Log audit event
    const companyId = await getUserCompanyId(user.id);
    if (companyId) {
      await logAudit(user.id, companyId, {
        action: AUDIT_ACTIONS.ROLE_UPDATE,
        resource_type: RESOURCE_TYPES.ROLE,
        resource_id: roleId,
        resource_name: role?.name || 'Unknown',
        details: { changes: validatedInput },
      });
    }

    revalidatePath('/admin/roles');

    return { data: updatedRole! };
  } catch (error: any) {
    console.error('Update role error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};

/**
 * Delete a custom role
 */
export const deleteRole = async (
  roleId: string
): Promise<ActionResponse<void>> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Check permission
    await requirePermission(user.id, 'manage_roles');

    // Check if role is system role
    const { data: role } = await supabase
      .from('roles')
      .select('is_system, name')
      .eq('id', roleId)
      .single();

    if (role?.is_system) {
      return { error: 'Cannot delete system roles' };
    }

    // Delete role
    const { error } = await supabase.from('roles').delete().eq('id', roleId);

    if (error) {
      console.error('Delete role error:', error);
      return { error: 'Failed to delete role' };
    }

    // Log audit event
    const companyId = await getUserCompanyId(user.id);
    if (companyId) {
      await logAudit(user.id, companyId, {
        action: AUDIT_ACTIONS.ROLE_DELETE,
        resource_type: RESOURCE_TYPES.ROLE,
        resource_id: roleId,
        resource_name: role?.name || 'Unknown',
      });
    }

    revalidatePath('/admin/roles');

    return { data: undefined };
  } catch (error: any) {
    console.error('Delete role error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};

/**
 * Assign a role to a user
 */
export const assignRole = async (
  input: AssignRoleInput
): Promise<ActionResponse<UserRole>> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Validate input
    const validatedInput = assignRoleSchema.parse(input);

    // Check permission
    await requirePermission(user.id, 'manage_roles');

    // Create role assignment
    const { data: userRole, error } = await supabase
      .from('user_roles')
      .insert(validatedInput)
      .select()
      .single();

    if (error) {
      console.error('Assign role error:', error);
      return { error: 'Failed to assign role' };
    }

    // Log audit event
    const companyId = await getUserCompanyId(user.id);
    if (companyId) {
      await logAudit(user.id, companyId, {
        action: AUDIT_ACTIONS.ROLE_ASSIGN,
        resource_type: RESOURCE_TYPES.USER,
        resource_id: validatedInput.user_id,
        details: { role_id: validatedInput.role_id, scope: validatedInput.scope_type },
      });
    }

    revalidatePath(`/admin/users/${validatedInput.user_id}`);

    return { data: userRole };
  } catch (error: any) {
    console.error('Assign role error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};

/**
 * Revoke a role from a user
 */
export const revokeRole = async (
  userRoleId: string
): Promise<ActionResponse<void>> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Check permission
    await requirePermission(user.id, 'manage_roles');

    // Get user role details for audit
    const { data: userRole } = await supabase
      .from('user_roles')
      .select('user_id, role_id')
      .eq('id', userRoleId)
      .single();

    // Delete role assignment
    const { error } = await supabase
      .from('user_roles')
      .delete()
      .eq('id', userRoleId);

    if (error) {
      console.error('Revoke role error:', error);
      return { error: 'Failed to revoke role' };
    }

    // Log audit event
    if (userRole) {
      const companyId = await getUserCompanyId(user.id);
      if (companyId) {
        await logAudit(user.id, companyId, {
          action: AUDIT_ACTIONS.ROLE_REVOKE,
          resource_type: RESOURCE_TYPES.USER,
          resource_id: userRole.user_id,
          details: { role_id: userRole.role_id },
        });
      }

      revalidatePath(`/admin/users/${userRole.user_id}`);
    }

    return { data: undefined };
  } catch (error: any) {
    console.error('Revoke role error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};

/**
 * Get user's role assignments
 */
export const getUserRoles = async (
  userId: string
): Promise<ActionResponse<UserRoleWithDetails[]>> => {
  try {
    const supabase = await createClient();

    const { data: userRoles, error } = await supabase
      .from('user_roles')
      .select(
        `
        *,
        role:roles(*)
      `
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Get user roles error:', error);
      return { error: 'Failed to get user roles' };
    }

    return { data: userRoles as UserRoleWithDetails[] };
  } catch (error) {
    console.error('Get user roles error:', error);
    return { error: 'An unexpected error occurred' };
  }
};
