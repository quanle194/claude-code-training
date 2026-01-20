import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getProjects, getProject, createProject, updateProject, deleteProject } from './project-actions';
import type { Project } from '@/types/project';

// Mock Next.js cache revalidation
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

// Mock Supabase server client
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}));

const mockUser = {
  id: 'user-123',
  email: 'test@example.com',
};

const mockProject: Project = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  user_id: 'user-123',
  name: 'Test Project',
  description: 'Test Description',
  created_at: '2024-01-01T00:00:00.000Z',
  updated_at: '2024-01-01T00:00:00.000Z',
};

const createMockSupabaseClient = (overrides = {}) => {
  const defaults = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: mockUser },
        error: null,
      }),
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      delete: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range: vi.fn().mockReturnThis(),
      single: vi.fn(),
    })),
  };

  return {
    ...defaults,
    ...overrides,
  };
};

describe('project-actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getProjects', () => {
    it('should return paginated projects for authenticated user', async () => {
      const mockProjects = [mockProject, { ...mockProject, id: 'project-2' }];
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        range: vi.fn().mockResolvedValue({
          data: mockProjects,
          error: null,
          count: 25,
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await getProjects(1);

      expect(result.error).toBeUndefined();
      expect(result.data).toBeDefined();
      expect(result.data?.data).toEqual(mockProjects);
      expect(result.data?.pagination).toEqual({
        page: 1,
        pageSize: 10,
        totalCount: 25,
        totalPages: 3,
      });
    });

    it('should calculate correct pagination for page 2', async () => {
      const mockRange = vi.fn().mockResolvedValue({
        data: [mockProject],
        error: null,
        count: 25,
      });

      const mockSupabase = createMockSupabaseClient();
      mockSupabase.from = vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        range: mockRange,
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      await getProjects(2);

      expect(mockSupabase.from).toHaveBeenCalledWith('projects');
      expect(mockRange).toHaveBeenCalledWith(10, 19);
    });

    it('should return empty array when no projects exist', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        range: vi.fn().mockResolvedValue({
          data: [],
          error: null,
          count: 0,
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await getProjects(1);

      expect(result.error).toBeUndefined();
      expect(result.data?.data).toEqual([]);
      expect(result.data?.pagination.totalCount).toBe(0);
      expect(result.data?.pagination.totalPages).toBe(0);
    });

    it('should return error when user is not authenticated', async () => {
      const mockSupabase = createMockSupabaseClient({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: null },
            error: null,
          }),
        },
      });

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await getProjects(1);

      expect(result.error).toBe('You must be logged in to view projects');
      expect(result.data).toBeUndefined();
    });

    it('should return error when authentication fails', async () => {
      const mockSupabase = createMockSupabaseClient({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: null },
            error: { message: 'Auth error' },
          }),
        },
      });

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await getProjects(1);

      expect(result.error).toBe('You must be logged in to view projects');
    });

    it('should return error when database query fails', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        range: vi.fn().mockResolvedValue({
          data: null,
          error: { message: 'Database error' },
          count: null,
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await getProjects(1);

      expect(result.error).toBe('Failed to fetch projects. Please try again.');
    });

    it('should handle unexpected errors', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => {
        throw new Error('Unexpected error');
      });

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await getProjects(1);

      expect(result.error).toBe('An unexpected error occurred while fetching projects');
    });

    it('should default to page 1 when no page provided', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        range: vi.fn().mockResolvedValue({
          data: [],
          error: null,
          count: 0,
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await getProjects();

      expect(result.data?.pagination.page).toBe(1);
    });
  });

  describe('getProject', () => {
    it('should return project for valid ID', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: mockProject,
          error: null,
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await getProject(mockProject.id);

      expect(result.error).toBeUndefined();
      expect(result.data).toEqual(mockProject);
    });

    it('should return error for invalid UUID format', async () => {
      const mockSupabase = createMockSupabaseClient();

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await getProject('invalid-id');

      expect(result.error).toBe('Invalid project ID');
      expect(result.data).toBeUndefined();
    });

    it('should return error when user is not authenticated', async () => {
      const mockSupabase = createMockSupabaseClient({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: null },
            error: null,
          }),
        },
      });

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await getProject(mockProject.id);

      expect(result.error).toBe('You must be logged in to view this project');
    });

    it('should return error when project not found', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: null,
          error: { code: 'PGRST116' },
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await getProject(mockProject.id);

      expect(result.error).toBe('Project not found');
    });

    it('should return error when database query fails', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: null,
          error: { message: 'Database error' },
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await getProject(mockProject.id);

      expect(result.error).toBe('Failed to fetch project. Please try again.');
    });

    it('should handle unexpected errors', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => {
        throw new Error('Unexpected error');
      });

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await getProject(mockProject.id);

      expect(result.error).toBe('An unexpected error occurred while fetching the project');
    });
  });

  describe('createProject', () => {
    it('should create project with valid input', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        insert: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: mockProject,
          error: null,
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const input = { name: 'Test Project', description: 'Test Description' };
      const result = await createProject(input);

      expect(result.error).toBeUndefined();
      expect(result.data).toEqual(mockProject);
    });

    it('should create project with name only', async () => {
      const projectWithoutDesc = { ...mockProject, description: null };
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        insert: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: projectWithoutDesc,
          error: null,
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const input = { name: 'Test Project' };
      const result = await createProject(input);

      expect(result.error).toBeUndefined();
      expect(result.data?.description).toBeNull();
    });

    it('should return error when user is not authenticated', async () => {
      const mockSupabase = createMockSupabaseClient({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: null },
            error: null,
          }),
        },
      });

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const input = { name: 'Test Project' };
      const result = await createProject(input);

      expect(result.error).toBe('You must be logged in to create a project');
    });

    it('should return error for invalid input (empty name)', async () => {
      const mockSupabase = createMockSupabaseClient();

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const input = { name: '' };
      const result = await createProject(input);

      expect(result.error).toBe('Project name is required');
    });

    it('should return error for name exceeding max length', async () => {
      const mockSupabase = createMockSupabaseClient();

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const input = { name: 'a'.repeat(101) };
      const result = await createProject(input);

      expect(result.error).toBe('Project name must be less than 100 characters');
    });

    it('should return error for description exceeding max length', async () => {
      const mockSupabase = createMockSupabaseClient();

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const input = { name: 'Test', description: 'a'.repeat(501) };
      const result = await createProject(input);

      expect(result.error).toBe('Description must be less than 500 characters');
    });

    it('should return error when database insert fails', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        insert: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: null,
          error: { message: 'Database error' },
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const input = { name: 'Test Project' };
      const result = await createProject(input);

      expect(result.error).toBe('Failed to create project. Please try again.');
    });

    it('should call revalidatePath after successful creation', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        insert: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: mockProject,
          error: null,
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const { revalidatePath } = await import('next/cache');

      const input = { name: 'Test Project' };
      await createProject(input);

      expect(revalidatePath).toHaveBeenCalledWith('/projects');
    });

    it('should handle unexpected errors', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => {
        throw new Error('Unexpected error');
      });

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const input = { name: 'Test Project' };
      const result = await createProject(input);

      expect(result.error).toBe('An unexpected error occurred while creating the project');
    });
  });

  describe('updateProject', () => {
    it('should update project with valid input', async () => {
      const updatedProject = { ...mockProject, name: 'Updated Name' };
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        update: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: updatedProject,
          error: null,
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const input = { name: 'Updated Name' };
      const result = await updateProject(mockProject.id, input);

      expect(result.error).toBeUndefined();
      expect(result.data).toEqual(updatedProject);
    });

    it('should update only description', async () => {
      const updatedProject = { ...mockProject, description: 'Updated Description' };
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        update: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: updatedProject,
          error: null,
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const input = { description: 'Updated Description' };
      const result = await updateProject(mockProject.id, input);

      expect(result.error).toBeUndefined();
      expect(result.data?.description).toBe('Updated Description');
    });

    it('should return error for invalid project ID', async () => {
      const mockSupabase = createMockSupabaseClient();

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const input = { name: 'Updated' };
      const result = await updateProject('invalid-id', input);

      expect(result.error).toBe('Invalid project ID');
    });

    it('should return error when user is not authenticated', async () => {
      const mockSupabase = createMockSupabaseClient({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: null },
            error: null,
          }),
        },
      });

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const input = { name: 'Updated' };
      const result = await updateProject(mockProject.id, input);

      expect(result.error).toBe('You must be logged in to update this project');
    });

    it('should return error when no fields provided', async () => {
      const mockSupabase = createMockSupabaseClient();

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const input = {};
      const result = await updateProject(mockProject.id, input);

      expect(result.error).toBe('At least one field must be provided for update');
    });

    it('should return error for empty name', async () => {
      const mockSupabase = createMockSupabaseClient();

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const input = { name: '' };
      const result = await updateProject(mockProject.id, input);

      expect(result.error).toBe('Project name cannot be empty');
    });

    it('should return error when project not found', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        update: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: null,
          error: { code: 'PGRST116' },
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const input = { name: 'Updated' };
      const result = await updateProject(mockProject.id, input);

      expect(result.error).toBe('Project not found or you do not have permission');
    });

    it('should return error when database update fails', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        update: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: null,
          error: { message: 'Database error' },
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const input = { name: 'Updated' };
      const result = await updateProject(mockProject.id, input);

      expect(result.error).toBe('Failed to update project. Please try again.');
    });

    it('should call revalidatePath for both routes after successful update', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        update: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: mockProject,
          error: null,
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const { revalidatePath } = await import('next/cache');

      const input = { name: 'Updated' };
      await updateProject(mockProject.id, input);

      expect(revalidatePath).toHaveBeenCalledWith('/projects');
      expect(revalidatePath).toHaveBeenCalledWith(`/projects/${mockProject.id}`);
    });

    it('should handle unexpected errors', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => {
        throw new Error('Unexpected error');
      });

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const input = { name: 'Updated' };
      const result = await updateProject(mockProject.id, input);

      expect(result.error).toBe('An unexpected error occurred while updating the project');
    });
  });

  describe('deleteProject', () => {
    it('should delete project with valid ID', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        delete: vi.fn().mockReturnThis(),
        eq: vi.fn().mockResolvedValue({
          error: null,
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await deleteProject(mockProject.id);

      expect(result.error).toBeUndefined();
      expect(result.data).toEqual({ success: true });
    });

    it('should return error for invalid project ID', async () => {
      const mockSupabase = createMockSupabaseClient();

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await deleteProject('invalid-id');

      expect(result.error).toBe('Invalid project ID');
    });

    it('should return error when user is not authenticated', async () => {
      const mockSupabase = createMockSupabaseClient({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: null },
            error: null,
          }),
        },
      });

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await deleteProject(mockProject.id);

      expect(result.error).toBe('You must be logged in to delete this project');
    });

    it('should return error when database delete fails', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        delete: vi.fn().mockReturnThis(),
        eq: vi.fn().mockResolvedValue({
          error: { message: 'Database error' },
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await deleteProject(mockProject.id);

      expect(result.error).toBe('Failed to delete project. Please try again.');
    });

    it('should call revalidatePath after successful deletion', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => ({
        delete: vi.fn().mockReturnThis(),
        eq: vi.fn().mockResolvedValue({
          error: null,
        }),
      }));

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const { revalidatePath } = await import('next/cache');

      await deleteProject(mockProject.id);

      expect(revalidatePath).toHaveBeenCalledWith('/projects');
    });

    it('should handle unexpected errors', async () => {
      const mockSupabase = createMockSupabaseClient();

      mockSupabase.from = vi.fn(() => {
        throw new Error('Unexpected error');
      });

      const { createClient } = await import('@/lib/supabase/server');
      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await deleteProject(mockProject.id);

      expect(result.error).toBe('An unexpected error occurred while deleting the project');
    });
  });
});
