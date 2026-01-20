'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import {
  createProjectSchema,
  updateProjectSchema,
  projectIdSchema,
} from '@/lib/validations/project-validation';
import type { ActionResponse } from '@/types/action-response';
import type {
  Project,
  PaginatedResponse,
  CreateProjectInput,
  UpdateProjectInput,
} from '@/types/project';

const PAGE_SIZE = 10;

/**
 * Fetches paginated list of projects for the authenticated user
 * Projects are sorted by creation date (newest first)
 *
 * @param page - Page number (1-indexed)
 * @returns Paginated list of projects or error
 */
export const getProjects = async (
  page: number = 1
): Promise<ActionResponse<PaginatedResponse<Project>>> => {
  try {
    const supabase = await createClient();

    // Check authentication
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { error: 'You must be logged in to view projects' };
    }

    // Calculate pagination range
    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    // Fetch projects with count
    const { data, error, count } = await supabase
      .from('projects')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      console.error('Database error fetching projects:', error);
      return { error: 'Failed to fetch projects. Please try again.' };
    }

    return {
      data: {
        data: data || [],
        pagination: {
          page,
          pageSize: PAGE_SIZE,
          totalCount: count || 0,
          totalPages: Math.ceil((count || 0) / PAGE_SIZE),
        },
      },
    };
  } catch (error) {
    console.error('Unexpected error in getProjects:', error);
    return { error: 'An unexpected error occurred while fetching projects' };
  }
};

/**
 * Fetches a single project by ID
 * Only returns project if it belongs to the authenticated user (enforced by RLS)
 *
 * @param id - Project UUID
 * @returns Project or error
 */
export const getProject = async (
  id: string
): Promise<ActionResponse<Project>> => {
  try {
    const supabase = await createClient();

    // Check authentication
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { error: 'You must be logged in to view this project' };
    }

    // Validate project ID
    const validation = projectIdSchema.safeParse(id);
    if (!validation.success) {
      return { error: 'Invalid project ID' };
    }

    // Fetch project
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return { error: 'Project not found' };
      }
      console.error('Database error fetching project:', error);
      return { error: 'Failed to fetch project. Please try again.' };
    }

    return { data };
  } catch (error) {
    console.error('Unexpected error in getProject:', error);
    return { error: 'An unexpected error occurred while fetching the project' };
  }
};

/**
 * Creates a new project for the authenticated user
 *
 * @param input - Project creation data
 * @returns Created project or error
 */
export const createProject = async (
  input: CreateProjectInput
): Promise<ActionResponse<Project>> => {
  try {
    const supabase = await createClient();

    // Check authentication
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { error: 'You must be logged in to create a project' };
    }

    // Validate input
    const validation = createProjectSchema.safeParse(input);
    if (!validation.success) {
      return { error: validation.error.issues[0].message };
    }

    // Insert project
    const { data, error } = await supabase
      .from('projects')
      .insert({
        user_id: user.id,
        name: validation.data.name,
        description: validation.data.description || null,
      })
      .select()
      .single();

    if (error) {
      console.error('Database error creating project:', error);
      return { error: 'Failed to create project. Please try again.' };
    }

    // Revalidate projects list
    revalidatePath('/projects');

    return { data };
  } catch (error) {
    console.error('Unexpected error in createProject:', error);
    return { error: 'An unexpected error occurred while creating the project' };
  }
};

/**
 * Updates an existing project
 * Only updates if project belongs to authenticated user (enforced by RLS)
 *
 * @param id - Project UUID
 * @param input - Fields to update
 * @returns Updated project or error
 */
export const updateProject = async (
  id: string,
  input: UpdateProjectInput
): Promise<ActionResponse<Project>> => {
  try {
    const supabase = await createClient();

    // Check authentication
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { error: 'You must be logged in to update this project' };
    }

    // Validate project ID
    const idValidation = projectIdSchema.safeParse(id);
    if (!idValidation.success) {
      return { error: 'Invalid project ID' };
    }

    // Validate input
    const validation = updateProjectSchema.safeParse(input);
    if (!validation.success) {
      return { error: validation.error.issues[0].message };
    }

    // Prepare update data
    const updateData: Record<string, string | null> = {};
    if (validation.data.name !== undefined) {
      updateData.name = validation.data.name;
    }
    if (validation.data.description !== undefined) {
      updateData.description = validation.data.description || null;
    }

    // Update project
    const { data, error } = await supabase
      .from('projects')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return { error: 'Project not found or you do not have permission' };
      }
      console.error('Database error updating project:', error);
      return { error: 'Failed to update project. Please try again.' };
    }

    // Revalidate affected paths
    revalidatePath('/projects');
    revalidatePath(`/projects/${id}`);

    return { data };
  } catch (error) {
    console.error('Unexpected error in updateProject:', error);
    return { error: 'An unexpected error occurred while updating the project' };
  }
};

/**
 * Deletes a project
 * Only deletes if project belongs to authenticated user (enforced by RLS)
 *
 * @param id - Project UUID
 * @returns Success or error
 */
export const deleteProject = async (
  id: string
): Promise<ActionResponse<{ success: true }>> => {
  try {
    const supabase = await createClient();

    // Check authentication
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { error: 'You must be logged in to delete this project' };
    }

    // Validate project ID
    const validation = projectIdSchema.safeParse(id);
    if (!validation.success) {
      return { error: 'Invalid project ID' };
    }

    // Delete project
    const { error } = await supabase.from('projects').delete().eq('id', id);

    if (error) {
      console.error('Database error deleting project:', error);
      return { error: 'Failed to delete project. Please try again.' };
    }

    // Revalidate projects list
    revalidatePath('/projects');

    return { data: { success: true } };
  } catch (error) {
    console.error('Unexpected error in deleteProject:', error);
    return { error: 'An unexpected error occurred while deleting the project' };
  }
};
