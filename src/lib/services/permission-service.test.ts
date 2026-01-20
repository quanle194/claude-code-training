/**
 * Tests for permission service
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  checkPermission,
  getProjectAccessLevel,
  getUserCompanyId,
  getEffectivePermissions,
  canAccessProject,
  canEditProject,
  canDeleteProject,
  isCompanyAdmin,
  canManageUsers,
  canViewAudit,
  requirePermission,
  requireCompanyAdmin,
  requireProjectAccess,
} from './permission-service';

// Mock the Supabase server client
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}));

const { createClient } = await import('@/lib/supabase/server');

describe('checkPermission', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return true when user has permission', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: true, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await checkPermission('user-id', 'manage_users');

    expect(result).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith('has_permission', {
      p_user_id: 'user-id',
      p_permission_key: 'manage_users',
      p_project_id: null,
    });
  });

  it('should return false when user does not have permission', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: false, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await checkPermission('user-id', 'manage_users');

    expect(result).toBe(false);
  });

  it('should include project_id when provided', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: true, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    await checkPermission('user-id', 'view_project', 'project-id');

    expect(mockRpc).toHaveBeenCalledWith('has_permission', {
      p_user_id: 'user-id',
      p_permission_key: 'view_project',
      p_project_id: 'project-id',
    });
  });

  it('should return false on database error', async () => {
    const mockRpc = vi
      .fn()
      .mockResolvedValue({ data: null, error: new Error('DB error') });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await checkPermission('user-id', 'manage_users');

    expect(result).toBe(false);
  });

  it('should return false when data is null', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: null, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await checkPermission('user-id', 'manage_users');

    expect(result).toBe(false);
  });
});

describe('getProjectAccessLevel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return access level when user has access', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: 'edit', error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await getProjectAccessLevel('user-id', 'project-id');

    expect(result).toBe('edit');
    expect(mockRpc).toHaveBeenCalledWith('get_project_access_level', {
      p_user_id: 'user-id',
      p_project_id: 'project-id',
    });
  });

  it('should return null when user has no access', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: null, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await getProjectAccessLevel('user-id', 'project-id');

    expect(result).toBe(null);
  });

  it('should return null on database error', async () => {
    const mockRpc = vi
      .fn()
      .mockResolvedValue({ data: null, error: new Error('DB error') });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await getProjectAccessLevel('user-id', 'project-id');

    expect(result).toBe(null);
  });

  it('should handle all access levels', async () => {
    const levels = ['view', 'upload', 'edit', 'approve', 'admin'] as const;

    for (const level of levels) {
      const mockRpc = vi.fn().mockResolvedValue({ data: level, error: null });
      vi.mocked(createClient).mockResolvedValue({
        rpc: mockRpc,
      } as any);

      const result = await getProjectAccessLevel('user-id', 'project-id');

      expect(result).toBe(level);
    }
  });
});

describe('getUserCompanyId', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return company ID when user has profile', async () => {
    const mockFrom = vi.fn().mockReturnThis();
    const mockSelect = vi.fn().mockReturnThis();
    const mockEq = vi.fn().mockReturnThis();
    const mockSingle = vi.fn().mockResolvedValue({
      data: { company_id: 'company-id' },
      error: null,
    });

    vi.mocked(createClient).mockResolvedValue({
      from: mockFrom,
    } as any);

    mockFrom.mockReturnValue({
      select: mockSelect,
    });
    mockSelect.mockReturnValue({
      eq: mockEq,
    });
    mockEq.mockReturnValue({
      single: mockSingle,
    });

    const result = await getUserCompanyId('user-id');

    expect(result).toBe('company-id');
    expect(mockFrom).toHaveBeenCalledWith('user_profiles');
    expect(mockSelect).toHaveBeenCalledWith('company_id');
    expect(mockEq).toHaveBeenCalledWith('id', 'user-id');
  });

  it('should return null when profile not found', async () => {
    const mockSingle = vi.fn().mockResolvedValue({
      data: null,
      error: new Error('Not found'),
    });

    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: mockSingle,
          }),
        }),
      }),
    } as any);

    const result = await getUserCompanyId('user-id');

    expect(result).toBe(null);
  });

  it('should return null when company_id is null', async () => {
    const mockSingle = vi.fn().mockResolvedValue({
      data: { company_id: null },
      error: null,
    });

    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: mockSingle,
          }),
        }),
      }),
    } as any);

    const result = await getUserCompanyId('user-id');

    expect(result).toBe(null);
  });
});

describe('getEffectivePermissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return effective permissions array', async () => {
    const mockPermissions = [
      { permission_key: 'manage_users', scope_type: 'company' },
      { permission_key: 'view_project', scope_type: 'project' },
    ];

    const mockRpc = vi
      .fn()
      .mockResolvedValue({ data: mockPermissions, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await getEffectivePermissions('user-id');

    expect(result).toEqual(mockPermissions);
    expect(mockRpc).toHaveBeenCalledWith('get_effective_permissions', {
      p_user_id: 'user-id',
    });
  });

  it('should return empty array on error', async () => {
    const mockRpc = vi
      .fn()
      .mockResolvedValue({ data: null, error: new Error('DB error') });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await getEffectivePermissions('user-id');

    expect(result).toEqual([]);
  });

  it('should return empty array when data is null', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: null, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await getEffectivePermissions('user-id');

    expect(result).toEqual([]);
  });
});

describe('canAccessProject', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return true when user has any access level', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: 'view', error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await canAccessProject('user-id', 'project-id');

    expect(result).toBe(true);
  });

  it('should return false when user has no access', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: null, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await canAccessProject('user-id', 'project-id');

    expect(result).toBe(false);
  });
});

describe('canEditProject', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return true for edit access level', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: 'edit', error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await canEditProject('user-id', 'project-id');

    expect(result).toBe(true);
  });

  it('should return true for approve access level', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: 'approve', error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await canEditProject('user-id', 'project-id');

    expect(result).toBe(true);
  });

  it('should return true for admin access level', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: 'admin', error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await canEditProject('user-id', 'project-id');

    expect(result).toBe(true);
  });

  it('should return false for view access level', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: 'view', error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await canEditProject('user-id', 'project-id');

    expect(result).toBe(false);
  });

  it('should return false for upload access level', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: 'upload', error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await canEditProject('user-id', 'project-id');

    expect(result).toBe(false);
  });

  it('should return false when user has no access', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: null, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await canEditProject('user-id', 'project-id');

    expect(result).toBe(false);
  });
});

describe('canDeleteProject', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return true for admin access level', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: 'admin', error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await canDeleteProject('user-id', 'project-id');

    expect(result).toBe(true);
  });

  it('should return false for non-admin access levels', async () => {
    const nonAdminLevels = ['view', 'upload', 'edit', 'approve'];

    for (const level of nonAdminLevels) {
      const mockRpc = vi.fn().mockResolvedValue({ data: level, error: null });
      vi.mocked(createClient).mockResolvedValue({
        rpc: mockRpc,
      } as any);

      const result = await canDeleteProject('user-id', 'project-id');

      expect(result).toBe(false);
    }
  });

  it('should return false when user has no access', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: null, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await canDeleteProject('user-id', 'project-id');

    expect(result).toBe(false);
  });
});

describe('isCompanyAdmin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return true when user has manage_company permission', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: true, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await isCompanyAdmin('user-id');

    expect(result).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith('has_permission', {
      p_user_id: 'user-id',
      p_permission_key: 'manage_company',
      p_project_id: null,
    });
  });

  it('should return false when user lacks manage_company permission', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: false, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await isCompanyAdmin('user-id');

    expect(result).toBe(false);
  });
});

describe('canManageUsers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return true when user has manage_users permission', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: true, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await canManageUsers('user-id');

    expect(result).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith('has_permission', {
      p_user_id: 'user-id',
      p_permission_key: 'manage_users',
      p_project_id: null,
    });
  });
});

describe('canViewAudit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return true when user has view_audit permission', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: true, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    const result = await canViewAudit('user-id');

    expect(result).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith('has_permission', {
      p_user_id: 'user-id',
      p_permission_key: 'view_audit',
      p_project_id: null,
    });
  });
});

describe('requirePermission', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should not throw when user has permission', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: true, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    await expect(
      requirePermission('user-id', 'manage_users')
    ).resolves.not.toThrow();
  });

  it('should throw when user lacks permission', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: false, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    await expect(requirePermission('user-id', 'manage_users')).rejects.toThrow(
      'Permission denied'
    );
  });

  it('should pass project_id when provided', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: true, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    await requirePermission('user-id', 'view_project', 'project-id');

    expect(mockRpc).toHaveBeenCalledWith('has_permission', {
      p_user_id: 'user-id',
      p_permission_key: 'view_project',
      p_project_id: 'project-id',
    });
  });
});

describe('requireCompanyAdmin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should not throw when user is company admin', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: true, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    await expect(requireCompanyAdmin('user-id')).resolves.not.toThrow();
  });

  it('should throw when user is not company admin', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: false, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    await expect(requireCompanyAdmin('user-id')).rejects.toThrow(
      'Company admin permission required'
    );
  });
});

describe('requireProjectAccess', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should not throw when user has sufficient access', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: 'edit', error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    await expect(
      requireProjectAccess('user-id', 'project-id', 'view')
    ).resolves.not.toThrow();
  });

  it('should throw when user has no access', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: null, error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    await expect(
      requireProjectAccess('user-id', 'project-id', 'view')
    ).rejects.toThrow('Project not found or access denied');
  });

  it('should throw when user has insufficient access level', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: 'view', error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    await expect(
      requireProjectAccess('user-id', 'project-id', 'edit')
    ).rejects.toThrow('Insufficient access level. Required: edit');
  });

  it('should validate access level hierarchy correctly', async () => {
    // Test each level can access lower levels
    const hierarchy: Array<{ has: any; requires: any; shouldPass: boolean }> = [
      { has: 'admin', requires: 'approve', shouldPass: true },
      { has: 'admin', requires: 'edit', shouldPass: true },
      { has: 'admin', requires: 'upload', shouldPass: true },
      { has: 'admin', requires: 'view', shouldPass: true },
      { has: 'approve', requires: 'edit', shouldPass: true },
      { has: 'approve', requires: 'admin', shouldPass: false },
      { has: 'edit', requires: 'upload', shouldPass: true },
      { has: 'edit', requires: 'approve', shouldPass: false },
      { has: 'upload', requires: 'view', shouldPass: true },
      { has: 'upload', requires: 'edit', shouldPass: false },
      { has: 'view', requires: 'upload', shouldPass: false },
    ];

    for (const test of hierarchy) {
      const mockRpc = vi
        .fn()
        .mockResolvedValue({ data: test.has, error: null });
      vi.mocked(createClient).mockResolvedValue({
        rpc: mockRpc,
      } as any);

      if (test.shouldPass) {
        await expect(
          requireProjectAccess('user-id', 'project-id', test.requires)
        ).resolves.not.toThrow();
      } else {
        await expect(
          requireProjectAccess('user-id', 'project-id', test.requires)
        ).rejects.toThrow();
      }
    }
  });

  it('should default to view access level', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: 'view', error: null });
    vi.mocked(createClient).mockResolvedValue({
      rpc: mockRpc,
    } as any);

    await expect(
      requireProjectAccess('user-id', 'project-id')
    ).resolves.not.toThrow();
  });
});
