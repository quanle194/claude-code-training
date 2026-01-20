/**
 * Tests for RBAC validation schemas
 */

import { describe, it, expect } from 'vitest';
import {
  scopeTypeSchema,
  accessLevelSchema,
  granteeTypeSchema,
  createRoleSchema,
  updateRoleSchema,
  assignRoleSchema,
  grantProjectAccessSchema,
  updateProjectAccessSchema,
} from './rbac-validation';

describe('scopeTypeSchema', () => {
  it('should accept valid scope types', () => {
    const validTypes = ['company', 'department', 'project'];

    validTypes.forEach((type) => {
      const result = scopeTypeSchema.safeParse(type);
      expect(result.success).toBe(true);
    });
  });

  it('should reject invalid scope types', () => {
    const invalidTypes = ['team', 'organization', 'user', ''];

    invalidTypes.forEach((type) => {
      const result = scopeTypeSchema.safeParse(type);
      expect(result.success).toBe(false);
    });
  });
});

describe('accessLevelSchema', () => {
  it('should accept valid access levels', () => {
    const validLevels = ['view', 'upload', 'edit', 'approve', 'admin'];

    validLevels.forEach((level) => {
      const result = accessLevelSchema.safeParse(level);
      expect(result.success).toBe(true);
    });
  });

  it('should reject invalid access levels', () => {
    const invalidLevels = ['read', 'write', 'delete', 'owner', ''];

    invalidLevels.forEach((level) => {
      const result = accessLevelSchema.safeParse(level);
      expect(result.success).toBe(false);
    });
  });
});

describe('granteeTypeSchema', () => {
  it('should accept valid grantee types', () => {
    const validTypes = ['user', 'department'];

    validTypes.forEach((type) => {
      const result = granteeTypeSchema.safeParse(type);
      expect(result.success).toBe(true);
    });
  });

  it('should reject invalid grantee types', () => {
    const invalidTypes = ['team', 'group', 'role', ''];

    invalidTypes.forEach((type) => {
      const result = granteeTypeSchema.safeParse(type);
      expect(result.success).toBe(false);
    });
  });
});

describe('createRoleSchema', () => {
  const validInput = {
    name: 'Project Manager',
    permission_ids: ['550e8400-e29b-41d4-a716-446655440000'],
  };

  it('should accept valid role data', () => {
    const result = createRoleSchema.safeParse(validInput);
    expect(result.success).toBe(true);
  });

  it('should accept optional description', () => {
    const result = createRoleSchema.safeParse({
      ...validInput,
      description: 'Manages projects and teams',
    });
    expect(result.success).toBe(true);
  });

  it('should accept multiple permission IDs', () => {
    const result = createRoleSchema.safeParse({
      ...validInput,
      permission_ids: [
        '550e8400-e29b-41d4-a716-446655440000',
        '550e8400-e29b-41d4-a716-446655440001',
      ],
    });
    expect(result.success).toBe(true);
  });

  it('should reject empty role name', () => {
    const result = createRoleSchema.safeParse({
      ...validInput,
      name: '',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Role name is required');
    }
  });

  it('should reject role name exceeding 100 characters', () => {
    const result = createRoleSchema.safeParse({
      ...validInput,
      name: 'a'.repeat(101),
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe(
        'Role name must be 100 characters or less'
      );
    }
  });

  it('should reject description exceeding 500 characters', () => {
    const result = createRoleSchema.safeParse({
      ...validInput,
      description: 'a'.repeat(501),
    });
    expect(result.success).toBe(false);
  });

  it('should reject empty permission_ids array', () => {
    const result = createRoleSchema.safeParse({
      ...validInput,
      permission_ids: [],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe(
        'At least one permission is required'
      );
    }
  });

  it('should reject invalid permission UUID', () => {
    const result = createRoleSchema.safeParse({
      ...validInput,
      permission_ids: ['not-a-uuid'],
    });
    expect(result.success).toBe(false);
  });

  it('should reject missing permission_ids', () => {
    const result = createRoleSchema.safeParse({
      name: 'Test Role',
    });
    expect(result.success).toBe(false);
  });
});

describe('updateRoleSchema', () => {
  it('should accept partial updates', () => {
    const result = updateRoleSchema.safeParse({
      name: 'Updated Role',
    });
    expect(result.success).toBe(true);
  });

  it('should accept nullable description', () => {
    const result = updateRoleSchema.safeParse({
      description: null,
    });
    expect(result.success).toBe(true);
  });

  it('should accept empty permission_ids array', () => {
    const result = updateRoleSchema.safeParse({
      permission_ids: [],
    });
    expect(result.success).toBe(true);
  });

  it('should accept empty object', () => {
    const result = updateRoleSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it('should reject empty role name', () => {
    const result = updateRoleSchema.safeParse({
      name: '',
    });
    expect(result.success).toBe(false);
  });

  it('should reject role name exceeding 100 characters', () => {
    const result = updateRoleSchema.safeParse({
      name: 'a'.repeat(101),
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid permission UUID', () => {
    const result = updateRoleSchema.safeParse({
      permission_ids: ['not-a-uuid'],
    });
    expect(result.success).toBe(false);
  });
});

describe('assignRoleSchema', () => {
  const baseInput = {
    user_id: '550e8400-e29b-41d4-a716-446655440000',
    role_id: '550e8400-e29b-41d4-a716-446655440001',
  };

  describe('company scope', () => {
    it('should accept company scope without scope_id', () => {
      const result = assignRoleSchema.safeParse({
        ...baseInput,
        scope_type: 'company',
      });
      expect(result.success).toBe(true);
    });

    it('should reject company scope with scope_id', () => {
      const result = assignRoleSchema.safeParse({
        ...baseInput,
        scope_type: 'company',
        scope_id: '550e8400-e29b-41d4-a716-446655440002',
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].message).toContain(
          'Scope ID is required for department and project scopes'
        );
      }
    });
  });

  describe('department scope', () => {
    it('should accept department scope with scope_id', () => {
      const result = assignRoleSchema.safeParse({
        ...baseInput,
        scope_type: 'department',
        scope_id: '550e8400-e29b-41d4-a716-446655440002',
      });
      expect(result.success).toBe(true);
    });

    it('should reject department scope without scope_id', () => {
      const result = assignRoleSchema.safeParse({
        ...baseInput,
        scope_type: 'department',
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].message).toContain(
          'Scope ID is required for department and project scopes'
        );
      }
    });
  });

  describe('project scope', () => {
    it('should accept project scope with scope_id', () => {
      const result = assignRoleSchema.safeParse({
        ...baseInput,
        scope_type: 'project',
        scope_id: '550e8400-e29b-41d4-a716-446655440002',
      });
      expect(result.success).toBe(true);
    });

    it('should reject project scope without scope_id', () => {
      const result = assignRoleSchema.safeParse({
        ...baseInput,
        scope_type: 'project',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('validity dates', () => {
    it('should accept optional valid_from', () => {
      const result = assignRoleSchema.safeParse({
        ...baseInput,
        scope_type: 'company',
        valid_from: '2024-01-01T00:00:00Z',
      });
      expect(result.success).toBe(true);
    });

    it('should accept optional valid_until', () => {
      const result = assignRoleSchema.safeParse({
        ...baseInput,
        scope_type: 'company',
        valid_until: '2024-12-31T23:59:59Z',
      });
      expect(result.success).toBe(true);
    });

    it('should accept valid date range', () => {
      const result = assignRoleSchema.safeParse({
        ...baseInput,
        scope_type: 'company',
        valid_from: '2024-01-01T00:00:00Z',
        valid_until: '2024-12-31T23:59:59Z',
      });
      expect(result.success).toBe(true);
    });

    it('should reject valid_until before valid_from', () => {
      const result = assignRoleSchema.safeParse({
        ...baseInput,
        scope_type: 'company',
        valid_from: '2024-12-31T23:59:59Z',
        valid_until: '2024-01-01T00:00:00Z',
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].message).toBe(
          'Valid until date must be after valid from date'
        );
      }
    });

    it('should reject invalid datetime format', () => {
      const result = assignRoleSchema.safeParse({
        ...baseInput,
        scope_type: 'company',
        valid_from: '2024-01-01',
      });
      expect(result.success).toBe(false);
    });
  });

  it('should reject invalid user_id UUID', () => {
    const result = assignRoleSchema.safeParse({
      ...baseInput,
      user_id: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid role_id UUID', () => {
    const result = assignRoleSchema.safeParse({
      ...baseInput,
      role_id: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid scope_id UUID', () => {
    const result = assignRoleSchema.safeParse({
      ...baseInput,
      scope_type: 'project',
      scope_id: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });
});

describe('grantProjectAccessSchema', () => {
  const validInput = {
    project_id: '550e8400-e29b-41d4-a716-446655440000',
    grantee_type: 'user' as const,
    grantee_id: '550e8400-e29b-41d4-a716-446655440001',
    access_level: 'edit' as const,
  };

  it('should accept valid project access grant', () => {
    const result = grantProjectAccessSchema.safeParse(validInput);
    expect(result.success).toBe(true);
  });

  it('should accept all access levels', () => {
    const levels = ['view', 'upload', 'edit', 'approve', 'admin'] as const;

    levels.forEach((level) => {
      const result = grantProjectAccessSchema.safeParse({
        ...validInput,
        access_level: level,
      });
      expect(result.success).toBe(true);
    });
  });

  it('should accept both grantee types', () => {
    const types = ['user', 'department'] as const;

    types.forEach((type) => {
      const result = grantProjectAccessSchema.safeParse({
        ...validInput,
        grantee_type: type,
      });
      expect(result.success).toBe(true);
    });
  });

  it('should accept optional expires_at in future', () => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 7);

    const result = grantProjectAccessSchema.safeParse({
      ...validInput,
      expires_at: futureDate.toISOString(),
    });
    expect(result.success).toBe(true);
  });

  it('should reject expires_at in the past', () => {
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 1);

    const result = grantProjectAccessSchema.safeParse({
      ...validInput,
      expires_at: pastDate.toISOString(),
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe(
        'Expiration date must be in the future'
      );
    }
  });

  it('should reject invalid project_id UUID', () => {
    const result = grantProjectAccessSchema.safeParse({
      ...validInput,
      project_id: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid grantee_id UUID', () => {
    const result = grantProjectAccessSchema.safeParse({
      ...validInput,
      grantee_id: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid grantee_type', () => {
    const result = grantProjectAccessSchema.safeParse({
      ...validInput,
      grantee_type: 'team',
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid access_level', () => {
    const result = grantProjectAccessSchema.safeParse({
      ...validInput,
      access_level: 'owner',
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid datetime format', () => {
    const result = grantProjectAccessSchema.safeParse({
      ...validInput,
      expires_at: '2024-01-01',
    });
    expect(result.success).toBe(false);
  });
});

describe('updateProjectAccessSchema', () => {
  it('should accept partial updates', () => {
    const result = updateProjectAccessSchema.safeParse({
      access_level: 'admin',
    });
    expect(result.success).toBe(true);
  });

  it('should accept nullable expires_at', () => {
    const result = updateProjectAccessSchema.safeParse({
      expires_at: null,
    });
    expect(result.success).toBe(true);
  });

  it('should accept empty object', () => {
    const result = updateProjectAccessSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it('should accept all access levels', () => {
    const levels = ['view', 'upload', 'edit', 'approve', 'admin'] as const;

    levels.forEach((level) => {
      const result = updateProjectAccessSchema.safeParse({
        access_level: level,
      });
      expect(result.success).toBe(true);
    });
  });

  it('should reject invalid access_level', () => {
    const result = updateProjectAccessSchema.safeParse({
      access_level: 'invalid',
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid datetime format', () => {
    const result = updateProjectAccessSchema.safeParse({
      expires_at: '2024-01-01',
    });
    expect(result.success).toBe(false);
  });
});
