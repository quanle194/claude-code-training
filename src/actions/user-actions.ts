/**
 * Server actions for user management
 */

'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requirePermission, getUserCompanyId } from '@/lib/services/permission-service';
import { logAudit } from '@/lib/services/audit-service';
import { AUDIT_ACTIONS, RESOURCE_TYPES } from '@/types/audit';
import type { ActionResponse } from '@/types/action-response';
import type {
  UserProfile,
  UserWithDepartments,
  CreateUserProfileInput,
  UpdateUserProfileInput,
  CreateUserInvitationInput,
  UserInvitation,
} from '@/types/organization';
import {
  createUserProfileSchema,
  updateUserProfileSchema,
  createUserInvitationSchema,
} from '@/lib/validations/organization-validation';
import { randomBytes } from 'crypto';

/**
 * Get all users in the company
 */
export const getCompanyUsers = async (): Promise<
  ActionResponse<UserProfile[]>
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
    if (!companyId) {
      return { error: 'Company not found' };
    }

    const { data: users, error } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('company_id', companyId)
      .order('first_name');

    if (error) {
      console.error('Get company users error:', error);
      return { error: 'Failed to get users' };
    }

    return { data: users };
  } catch (error) {
    console.error('Get company users error:', error);
    return { error: 'An unexpected error occurred' };
  }
};

/**
 * Get user by ID with departments
 */
export const getUserWithDepartments = async (
  userId: string
): Promise<ActionResponse<UserWithDepartments>> => {
  try {
    const supabase = await createClient();

    const { data: user, error } = await supabase
      .from('user_profiles')
      .select(
        `
        *,
        departments:user_departments(
          department_id,
          department:departments(*)
        )
      `
      )
      .eq('id', userId)
      .single();

    if (error) {
      console.error('Get user with departments error:', error);
      return { error: 'User not found' };
    }

    // Transform the data
    const departments = (user.departments || []).map(
      (ud: any) => ud.department
    );

    const userWithDepartments: UserWithDepartments = {
      ...user,
      departments,
    };

    return { data: userWithDepartments };
  } catch (error) {
    console.error('Get user with departments error:', error);
    return { error: 'An unexpected error occurred' };
  }
};

/**
 * Update user profile
 */
export const updateUserProfile = async (
  userId: string,
  input: UpdateUserProfileInput
): Promise<ActionResponse<UserProfile>> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Validate input
    const validatedInput = updateUserProfileSchema.parse(input);

    // Check permission (user can update own profile, or admin can update any)
    if (user.id !== userId) {
      await requirePermission(user.id, 'manage_users');
    }

    // Update profile
    const { data: profile, error } = await supabase
      .from('user_profiles')
      .update(validatedInput)
      .eq('id', userId)
      .select()
      .single();

    if (error) {
      console.error('Update user profile error:', error);
      return { error: 'Failed to update profile' };
    }

    // Log audit event
    const companyId = await getUserCompanyId(user.id);
    if (companyId) {
      await logAudit(user.id, companyId, {
        action: AUDIT_ACTIONS.USER_UPDATE,
        resource_type: RESOURCE_TYPES.USER,
        resource_id: profile.id,
        resource_name: `${profile.first_name} ${profile.last_name}`,
        details: { changes: validatedInput },
      });
    }

    revalidatePath('/admin/users');
    revalidatePath(`/admin/users/${userId}`);

    return { data: profile };
  } catch (error: any) {
    console.error('Update user profile error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};

/**
 * Invite a new user to the company
 */
export const inviteUser = async (
  input: CreateUserInvitationInput
): Promise<ActionResponse<UserInvitation>> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Validate input
    const validatedInput = createUserInvitationSchema.parse(input);

    // Check permission
    await requirePermission(user.id, 'manage_users');

    const companyId = await getUserCompanyId(user.id);
    if (!companyId) {
      return { error: 'Company not found' };
    }

    // Check if user already exists
    const { data: existingProfile } = await supabase
      .from('user_profiles')
      .select('id')
      .eq('company_id', companyId)
      .eq('email', validatedInput.email)
      .single();

    if (existingProfile) {
      return { error: 'User already exists in your company' };
    }

    // Generate invitation token
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 days expiration

    // Create invitation
    const { data: invitation, error } = await supabase
      .from('user_invitations')
      .insert({
        company_id: companyId,
        email: validatedInput.email,
        first_name: validatedInput.first_name,
        last_name: validatedInput.last_name,
        user_group: validatedInput.user_group,
        invited_by: user.id,
        token,
        expires_at: expiresAt.toISOString(),
      })
      .select()
      .single();

    if (error) {
      console.error('Create invitation error:', error);
      return { error: 'Failed to create invitation' };
    }

    // Log audit event
    await logAudit(user.id, companyId, {
      action: AUDIT_ACTIONS.USER_INVITE,
      resource_type: RESOURCE_TYPES.USER,
      resource_name: `${validatedInput.first_name} ${validatedInput.last_name}`,
      details: { email: validatedInput.email },
    });

    revalidatePath('/admin/users');

    return { data: invitation };
  } catch (error: any) {
    console.error('Invite user error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};

/**
 * Assign user to departments
 */
export const assignUserDepartments = async (
  userId: string,
  departmentIds: string[]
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
    await requirePermission(user.id, 'manage_users');

    // Remove existing assignments
    await supabase.from('user_departments').delete().eq('user_id', userId);

    // Create new assignments
    if (departmentIds.length > 0) {
      const assignments = departmentIds.map((departmentId) => ({
        user_id: userId,
        department_id: departmentId,
      }));

      const { error } = await supabase
        .from('user_departments')
        .insert(assignments);

      if (error) {
        console.error('Assign departments error:', error);
        return { error: 'Failed to assign departments' };
      }
    }

    revalidatePath(`/admin/users/${userId}`);

    return { data: undefined };
  } catch (error: any) {
    console.error('Assign user departments error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};

/**
 * Deactivate a user
 */
export const deactivateUser = async (
  userId: string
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
    await requirePermission(user.id, 'manage_users');

    // Cannot deactivate self
    if (user.id === userId) {
      return { error: 'Cannot deactivate your own account' };
    }

    // Get user name for audit log
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('first_name, last_name')
      .eq('id', userId)
      .single();

    // Deactivate user
    const { error } = await supabase
      .from('user_profiles')
      .update({ is_active: false })
      .eq('id', userId);

    if (error) {
      console.error('Deactivate user error:', error);
      return { error: 'Failed to deactivate user' };
    }

    // Log audit event
    const companyId = await getUserCompanyId(user.id);
    if (companyId) {
      await logAudit(user.id, companyId, {
        action: AUDIT_ACTIONS.USER_DEACTIVATE,
        resource_type: RESOURCE_TYPES.USER,
        resource_id: userId,
        resource_name: profile
          ? `${profile.first_name} ${profile.last_name}`
          : 'Unknown',
      });
    }

    revalidatePath('/admin/users');
    revalidatePath(`/admin/users/${userId}`);

    return { data: undefined };
  } catch (error: any) {
    console.error('Deactivate user error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};
