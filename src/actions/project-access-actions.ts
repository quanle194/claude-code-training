/**
 * Server actions for project access management
 */

'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getProjectAccessLevel, requireProjectAccess } from '@/lib/services/permission-service';
import { logAudit } from '@/lib/services/audit-service';
import { AUDIT_ACTIONS, RESOURCE_TYPES } from '@/types/audit';
import type { ActionResponse } from '@/types/action-response';
import type {
  ProjectAccess,
  ProjectAccessWithDetails,
  GrantProjectAccessInput,
  UpdateProjectAccessInput,
} from '@/types/rbac';
import {
  grantProjectAccessSchema,
  updateProjectAccessSchema,
} from '@/lib/validations/rbac-validation';

/**
 * Get all access grants for a project
 */
export const getProjectAccessGrants = async (
  projectId: string
): Promise<ActionResponse<ProjectAccessWithDetails[]>> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Check if user can view this project
    const canView = await getProjectAccessLevel(user.id, projectId);
    if (!canView) {
      return { error: 'Project not found or access denied' };
    }

    const { data: grants, error } = await supabase
      .from('project_access')
      .select(
        `
        *,
        user:user_profiles!project_access_grantee_id_fkey(first_name, last_name, email),
        department:departments!project_access_grantee_id_fkey(name),
        granted_by_user:user_profiles!project_access_granted_by_fkey(first_name, last_name)
      `
      )
      .eq('project_id', projectId)
      .order('granted_at', { ascending: false });

    if (error) {
      console.error('Get project access error:', error);
      return { error: 'Failed to get project access grants' };
    }

    // Transform data
    const grantsWithDetails: ProjectAccessWithDetails[] = (grants || []).map(
      (grant: any) => {
        const granteeName =
          grant.grantee_type === 'user'
            ? grant.user
              ? `${grant.user.first_name} ${grant.user.last_name}`
              : 'Unknown User'
            : grant.department?.name || 'Unknown Department';

        const grantedByName = grant.granted_by_user
          ? `${grant.granted_by_user.first_name} ${grant.granted_by_user.last_name}`
          : 'Unknown';

        return {
          id: grant.id,
          project_id: grant.project_id,
          grantee_type: grant.grantee_type,
          grantee_id: grant.grantee_id,
          access_level: grant.access_level,
          granted_by: grant.granted_by,
          granted_at: grant.granted_at,
          expires_at: grant.expires_at,
          grantee_name: granteeName,
          granted_by_name: grantedByName,
        };
      }
    );

    return { data: grantsWithDetails };
  } catch (error) {
    console.error('Get project access error:', error);
    return { error: 'An unexpected error occurred' };
  }
};

/**
 * Grant access to a project
 */
export const grantProjectAccess = async (
  input: GrantProjectAccessInput
): Promise<ActionResponse<ProjectAccess>> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Validate input
    const validatedInput = grantProjectAccessSchema.parse(input);

    // Check if user has admin access to project
    await requireProjectAccess(user.id, validatedInput.project_id, 'admin');

    // Create access grant
    const { data: grant, error } = await supabase
      .from('project_access')
      .insert({
        project_id: validatedInput.project_id,
        grantee_type: validatedInput.grantee_type,
        grantee_id: validatedInput.grantee_id,
        access_level: validatedInput.access_level,
        granted_by: user.id,
        expires_at: validatedInput.expires_at || null,
      })
      .select()
      .single();

    if (error) {
      console.error('Grant project access error:', error);
      return { error: 'Failed to grant project access' };
    }

    // Get project and grantee details for audit
    const { data: project } = await supabase
      .from('projects')
      .select('name, company_id')
      .eq('id', validatedInput.project_id)
      .single();

    // Log audit event
    if (project) {
      await logAudit(user.id, project.company_id, {
        action: AUDIT_ACTIONS.PROJECT_ACCESS_GRANT,
        resource_type: RESOURCE_TYPES.PROJECT_ACCESS,
        resource_id: grant.id,
        resource_name: project.name,
        details: {
          grantee_type: validatedInput.grantee_type,
          grantee_id: validatedInput.grantee_id,
          access_level: validatedInput.access_level,
        },
      });
    }

    revalidatePath(`/projects/${validatedInput.project_id}`);

    return { data: grant };
  } catch (error: any) {
    console.error('Grant project access error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};

/**
 * Update project access grant
 */
export const updateProjectAccess = async (
  grantId: string,
  input: UpdateProjectAccessInput
): Promise<ActionResponse<ProjectAccess>> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Validate input
    const validatedInput = updateProjectAccessSchema.parse(input);

    // Get grant details
    const { data: existingGrant } = await supabase
      .from('project_access')
      .select('project_id')
      .eq('id', grantId)
      .single();

    if (!existingGrant) {
      return { error: 'Access grant not found' };
    }

    // Check if user has admin access to project
    await requireProjectAccess(user.id, existingGrant.project_id, 'admin');

    // Update grant
    const { data: grant, error } = await supabase
      .from('project_access')
      .update(validatedInput)
      .eq('id', grantId)
      .select()
      .single();

    if (error) {
      console.error('Update project access error:', error);
      return { error: 'Failed to update project access' };
    }

    // Get project details for audit
    const { data: project } = await supabase
      .from('projects')
      .select('name, company_id')
      .eq('id', existingGrant.project_id)
      .single();

    // Log audit event
    if (project) {
      await logAudit(user.id, project.company_id, {
        action: AUDIT_ACTIONS.PROJECT_ACCESS_UPDATE,
        resource_type: RESOURCE_TYPES.PROJECT_ACCESS,
        resource_id: grant.id,
        resource_name: project.name,
        details: { changes: validatedInput },
      });
    }

    revalidatePath(`/projects/${existingGrant.project_id}`);

    return { data: grant };
  } catch (error: any) {
    console.error('Update project access error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};

/**
 * Revoke project access
 */
export const revokeProjectAccess = async (
  grantId: string
): Promise<ActionResponse<void>> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Get grant details
    const { data: grant } = await supabase
      .from('project_access')
      .select('project_id, grantee_type, grantee_id')
      .eq('id', grantId)
      .single();

    if (!grant) {
      return { error: 'Access grant not found' };
    }

    // Check if user has admin access to project
    await requireProjectAccess(user.id, grant.project_id, 'admin');

    // Delete grant
    const { error } = await supabase
      .from('project_access')
      .delete()
      .eq('id', grantId);

    if (error) {
      console.error('Revoke project access error:', error);
      return { error: 'Failed to revoke project access' };
    }

    // Get project details for audit
    const { data: project } = await supabase
      .from('projects')
      .select('name, company_id')
      .eq('id', grant.project_id)
      .single();

    // Log audit event
    if (project) {
      await logAudit(user.id, project.company_id, {
        action: AUDIT_ACTIONS.PROJECT_ACCESS_REVOKE,
        resource_type: RESOURCE_TYPES.PROJECT_ACCESS,
        resource_id: grantId,
        resource_name: project.name,
        details: {
          grantee_type: grant.grantee_type,
          grantee_id: grant.grantee_id,
        },
      });
    }

    revalidatePath(`/projects/${grant.project_id}`);

    return { data: undefined };
  } catch (error: any) {
    console.error('Revoke project access error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};
