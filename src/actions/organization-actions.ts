/**
 * Server actions for organization management (companies and departments)
 */

'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireCompanyAdmin, getUserCompanyId } from '@/lib/services/permission-service';
import { logAudit } from '@/lib/services/audit-service';
import { AUDIT_ACTIONS, RESOURCE_TYPES } from '@/types/audit';
import type { ActionResponse } from '@/types/action-response';
import type {
  Company,
  UpdateCompanyInput,
  Department,
  CreateDepartmentInput,
  UpdateDepartmentInput,
  DepartmentTree,
} from '@/types/organization';
import {
  updateCompanySchema,
  createDepartmentSchema,
  updateDepartmentSchema,
} from '@/lib/validations/organization-validation';

/**
 * Get current user's company
 */
export const getCurrentCompany = async (): Promise<
  ActionResponse<Company>
> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    const { data: profile, error: profileError } = await supabase
      .from('user_profiles')
      .select('company_id')
      .eq('id', user.id)
      .single();

    if (profileError) {
      return { error: 'Profile not found' };
    }

    const { data: company, error: companyError } = await supabase
      .from('companies')
      .select('*')
      .eq('id', profile.company_id)
      .single();

    if (companyError) {
      return { error: 'Company not found' };
    }

    return { data: company };
  } catch (error) {
    console.error('Get current company error:', error);
    return { error: 'An unexpected error occurred' };
  }
};

/**
 * Update company details
 */
export const updateCompany = async (
  companyId: string,
  input: UpdateCompanyInput
): Promise<ActionResponse<Company>> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Validate input
    const validatedInput = updateCompanySchema.parse(input);

    // Check permission
    await requireCompanyAdmin(user.id);

    // Update company
    const { data: company, error } = await supabase
      .from('companies')
      .update(validatedInput)
      .eq('id', companyId)
      .select()
      .single();

    if (error) {
      console.error('Update company error:', error);
      return { error: 'Failed to update company' };
    }

    // Log audit event
    const userCompanyId = await getUserCompanyId(user.id);
    if (userCompanyId) {
      await logAudit(user.id, userCompanyId, {
        action: AUDIT_ACTIONS.COMPANY_UPDATE,
        resource_type: RESOURCE_TYPES.COMPANY,
        resource_id: company.id,
        resource_name: company.name,
        details: { changes: validatedInput },
      });
    }

    revalidatePath('/admin/company');

    return { data: company };
  } catch (error: any) {
    console.error('Update company error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};

/**
 * Get all departments for current company
 */
export const getDepartments = async (): Promise<
  ActionResponse<Department[]>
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

    const { data: departments, error } = await supabase
      .from('departments')
      .select('*')
      .eq('company_id', companyId)
      .order('name');

    if (error) {
      console.error('Get departments error:', error);
      return { error: 'Failed to get departments' };
    }

    return { data: departments };
  } catch (error) {
    console.error('Get departments error:', error);
    return { error: 'An unexpected error occurred' };
  }
};

/**
 * Get department tree (hierarchical structure)
 */
export const getDepartmentTree = async (): Promise<
  ActionResponse<DepartmentTree[]>
> => {
  try {
    const result = await getDepartments();
    if ("error" in result) {
      return result;
    }

    const departments = result.data;

    // Build tree structure
    const buildTree = (parentId: string | null): DepartmentTree[] => {
      return departments
        .filter((dept) => dept.parent_department_id === parentId)
        .map((dept) => ({
          ...dept,
          children: buildTree(dept.id),
        }));
    };

    const tree = buildTree(null);

    return { data: tree };
  } catch (error) {
    console.error('Get department tree error:', error);
    return { error: 'An unexpected error occurred' };
  }
};

/**
 * Create a new department
 */
export const createDepartment = async (
  input: CreateDepartmentInput
): Promise<ActionResponse<Department>> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Validate input
    const validatedInput = createDepartmentSchema.parse(input);

    // Check permission
    await requireCompanyAdmin(user.id);

    const companyId = await getUserCompanyId(user.id);
    if (!companyId) {
      return { error: 'Company not found' };
    }

    // Create department
    const { data: department, error } = await supabase
      .from('departments')
      .insert({
        company_id: companyId,
        ...validatedInput,
      })
      .select()
      .single();

    if (error) {
      console.error('Create department error:', error);
      return { error: 'Failed to create department' };
    }

    // Log audit event
    await logAudit(user.id, companyId, {
      action: AUDIT_ACTIONS.DEPARTMENT_CREATE,
      resource_type: RESOURCE_TYPES.DEPARTMENT,
      resource_id: department.id,
      resource_name: department.name,
    });

    revalidatePath('/admin/departments');

    return { data: department };
  } catch (error: any) {
    console.error('Create department error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};

/**
 * Update a department
 */
export const updateDepartment = async (
  departmentId: string,
  input: UpdateDepartmentInput
): Promise<ActionResponse<Department>> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Validate input
    const validatedInput = updateDepartmentSchema.parse(input);

    // Check permission
    await requireCompanyAdmin(user.id);

    // Update department
    const { data: department, error } = await supabase
      .from('departments')
      .update(validatedInput)
      .eq('id', departmentId)
      .select()
      .single();

    if (error) {
      console.error('Update department error:', error);
      return { error: 'Failed to update department' };
    }

    // Log audit event
    const companyId = await getUserCompanyId(user.id);
    if (companyId) {
      await logAudit(user.id, companyId, {
        action: AUDIT_ACTIONS.DEPARTMENT_UPDATE,
        resource_type: RESOURCE_TYPES.DEPARTMENT,
        resource_id: department.id,
        resource_name: department.name,
        details: { changes: validatedInput },
      });
    }

    revalidatePath('/admin/departments');

    return { data: department };
  } catch (error: any) {
    console.error('Update department error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};

/**
 * Delete a department
 */
export const deleteDepartment = async (
  departmentId: string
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
    await requireCompanyAdmin(user.id);

    // Get department name for audit log
    const { data: department } = await supabase
      .from('departments')
      .select('name')
      .eq('id', departmentId)
      .single();

    // Delete department
    const { error } = await supabase
      .from('departments')
      .delete()
      .eq('id', departmentId);

    if (error) {
      console.error('Delete department error:', error);
      return { error: 'Failed to delete department' };
    }

    // Log audit event
    const companyId = await getUserCompanyId(user.id);
    if (companyId) {
      await logAudit(user.id, companyId, {
        action: AUDIT_ACTIONS.DEPARTMENT_DELETE,
        resource_type: RESOURCE_TYPES.DEPARTMENT,
        resource_id: departmentId,
        resource_name: department?.name || 'Unknown',
      });
    }

    revalidatePath('/admin/departments');

    return { data: undefined };
  } catch (error: any) {
    console.error('Delete department error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};
