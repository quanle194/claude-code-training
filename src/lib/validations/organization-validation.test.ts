/**
 * Tests for organization validation schemas
 */

import { describe, it, expect } from 'vitest';
import {
  userGroupSchema,
  createCompanySchema,
  updateCompanySchema,
  createUserProfileSchema,
  updateUserProfileSchema,
  createDepartmentSchema,
  updateDepartmentSchema,
  createUserInvitationSchema,
} from './organization-validation';

describe('userGroupSchema', () => {
  it('should accept valid user groups', () => {
    const validGroups = [
      'owner',
      'consultant',
      'designer',
      'contractor',
      'supplier',
    ];

    validGroups.forEach((group) => {
      const result = userGroupSchema.safeParse(group);
      expect(result.success).toBe(true);
    });
  });

  it('should reject invalid user groups', () => {
    const invalidGroups = ['admin', 'user', 'guest', ''];

    invalidGroups.forEach((group) => {
      const result = userGroupSchema.safeParse(group);
      expect(result.success).toBe(false);
    });
  });
});

describe('createCompanySchema', () => {
  const validInput = {
    name: 'Test Company',
    slug: 'test-company',
  };

  it('should accept valid company data', () => {
    const result = createCompanySchema.safeParse(validInput);
    expect(result.success).toBe(true);
  });

  it('should accept optional domain', () => {
    const result = createCompanySchema.safeParse({
      ...validInput,
      domain: 'example.com',
    });
    expect(result.success).toBe(true);
  });


  it('should reject empty company name', () => {
    const result = createCompanySchema.safeParse({
      ...validInput,
      name: '',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Company name is required');
    }
  });

  it('should reject company name exceeding 200 characters', () => {
    const result = createCompanySchema.safeParse({
      ...validInput,
      name: 'a'.repeat(201),
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe(
        'Company name must be 200 characters or less'
      );
    }
  });

  it('should reject slug less than 3 characters', () => {
    const result = createCompanySchema.safeParse({
      ...validInput,
      slug: 'ab',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe(
        'Slug must be at least 3 characters'
      );
    }
  });

  it('should reject slug exceeding 50 characters', () => {
    const result = createCompanySchema.safeParse({
      ...validInput,
      slug: 'a'.repeat(51),
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe(
        'Slug must be 50 characters or less'
      );
    }
  });

  it('should reject slug with uppercase letters', () => {
    const result = createCompanySchema.safeParse({
      ...validInput,
      slug: 'Test-Company',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe(
        'Slug must contain only lowercase letters, numbers, and hyphens'
      );
    }
  });

  it('should reject slug with spaces', () => {
    const result = createCompanySchema.safeParse({
      ...validInput,
      slug: 'test company',
    });
    expect(result.success).toBe(false);
  });

  it('should reject slug with special characters', () => {
    const result = createCompanySchema.safeParse({
      ...validInput,
      slug: 'test_company!',
    });
    expect(result.success).toBe(false);
  });

  it('should accept slug with numbers and hyphens', () => {
    const result = createCompanySchema.safeParse({
      ...validInput,
      slug: 'test-company-123',
    });
    expect(result.success).toBe(true);
  });

  it('should reject invalid domain format', () => {
    const result = createCompanySchema.safeParse({
      ...validInput,
      domain: 'not-a-domain',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Invalid domain format');
    }
  });

  it('should reject domain with uppercase', () => {
    const result = createCompanySchema.safeParse({
      ...validInput,
      domain: 'Example.COM',
    });
    expect(result.success).toBe(false);
  });

  it('should accept valid domain formats', () => {
    const validDomains = [
      'example.com',
      'sub.example.com',
      'example.co.uk',
      'test-site.example.io',
    ];

    validDomains.forEach((domain) => {
      const result = createCompanySchema.safeParse({
        ...validInput,
        domain,
      });
      expect(result.success).toBe(true);
    });
  });
});

describe('updateCompanySchema', () => {
  it('should accept partial updates', () => {
    const result = updateCompanySchema.safeParse({
      name: 'Updated Company',
    });
    expect(result.success).toBe(true);
  });

  it('should accept is_active boolean', () => {
    const result = updateCompanySchema.safeParse({
      is_active: false,
    });
    expect(result.success).toBe(true);
  });

  it('should accept null domain', () => {
    const result = updateCompanySchema.safeParse({
      domain: null,
    });
    expect(result.success).toBe(true);
  });

  it('should accept empty object', () => {
    const result = updateCompanySchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it('should reject empty company name', () => {
    const result = updateCompanySchema.safeParse({
      name: '',
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid domain format', () => {
    const result = updateCompanySchema.safeParse({
      domain: 'not-a-domain',
    });
    expect(result.success).toBe(false);
  });
});

describe('createUserProfileSchema', () => {
  const validInput = {
    email: 'test@example.com',
    first_name: 'John',
    last_name: 'Doe',
    user_group: 'owner' as const,
  };

  it('should accept valid user profile data', () => {
    const result = createUserProfileSchema.safeParse(validInput);
    expect(result.success).toBe(true);
  });

  it('should accept optional fields', () => {
    const result = createUserProfileSchema.safeParse({
      ...validInput,
      job_title: 'Software Engineer',
      phone: '+1234567890',
      department_ids: ['550e8400-e29b-41d4-a716-446655440000'],
    });
    expect(result.success).toBe(true);
  });

  it('should reject invalid email', () => {
    const result = createUserProfileSchema.safeParse({
      ...validInput,
      email: 'not-an-email',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Invalid email address');
    }
  });

  it('should reject empty first name', () => {
    const result = createUserProfileSchema.safeParse({
      ...validInput,
      first_name: '',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('First name is required');
    }
  });

  it('should reject empty last name', () => {
    const result = createUserProfileSchema.safeParse({
      ...validInput,
      last_name: '',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Last name is required');
    }
  });

  it('should reject first name exceeding 100 characters', () => {
    const result = createUserProfileSchema.safeParse({
      ...validInput,
      first_name: 'a'.repeat(101),
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe(
        'First name must be 100 characters or less'
      );
    }
  });

  it('should reject last name exceeding 100 characters', () => {
    const result = createUserProfileSchema.safeParse({
      ...validInput,
      last_name: 'a'.repeat(101),
    });
    expect(result.success).toBe(false);
  });

  it('should reject job title exceeding 100 characters', () => {
    const result = createUserProfileSchema.safeParse({
      ...validInput,
      job_title: 'a'.repeat(101),
    });
    expect(result.success).toBe(false);
  });

  it('should reject phone exceeding 20 characters', () => {
    const result = createUserProfileSchema.safeParse({
      ...validInput,
      phone: '1'.repeat(21),
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid department UUID', () => {
    const result = createUserProfileSchema.safeParse({
      ...validInput,
      department_ids: ['not-a-uuid'],
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid user group', () => {
    const result = createUserProfileSchema.safeParse({
      ...validInput,
      user_group: 'invalid',
    });
    expect(result.success).toBe(false);
  });
});

describe('updateUserProfileSchema', () => {
  it('should accept partial updates', () => {
    const result = updateUserProfileSchema.safeParse({
      first_name: 'Jane',
    });
    expect(result.success).toBe(true);
  });

  it('should accept nullable fields', () => {
    const result = updateUserProfileSchema.safeParse({
      job_title: null,
      phone: null,
      avatar_url: null,
    });
    expect(result.success).toBe(true);
  });

  it('should accept is_active boolean', () => {
    const result = updateUserProfileSchema.safeParse({
      is_active: false,
    });
    expect(result.success).toBe(true);
  });

  it('should accept valid avatar URL', () => {
    const result = updateUserProfileSchema.safeParse({
      avatar_url: 'https://example.com/avatar.jpg',
    });
    expect(result.success).toBe(true);
  });

  it('should reject invalid avatar URL', () => {
    const result = updateUserProfileSchema.safeParse({
      avatar_url: 'not-a-url',
    });
    expect(result.success).toBe(false);
  });

  it('should reject empty first name', () => {
    const result = updateUserProfileSchema.safeParse({
      first_name: '',
    });
    expect(result.success).toBe(false);
  });

  it('should reject empty last name', () => {
    const result = updateUserProfileSchema.safeParse({
      last_name: '',
    });
    expect(result.success).toBe(false);
  });
});

describe('createDepartmentSchema', () => {
  const validInput = {
    name: 'Engineering',
  };

  it('should accept valid department data', () => {
    const result = createDepartmentSchema.safeParse(validInput);
    expect(result.success).toBe(true);
  });

  it('should accept optional fields', () => {
    const result = createDepartmentSchema.safeParse({
      ...validInput,
      description: 'Engineering department',
      parent_department_id: '550e8400-e29b-41d4-a716-446655440000',
      head_user_id: '550e8400-e29b-41d4-a716-446655440001',
    });
    expect(result.success).toBe(true);
  });

  it('should accept null parent_department_id', () => {
    const result = createDepartmentSchema.safeParse({
      ...validInput,
      parent_department_id: null,
    });
    expect(result.success).toBe(true);
  });

  it('should accept null head_user_id', () => {
    const result = createDepartmentSchema.safeParse({
      ...validInput,
      head_user_id: null,
    });
    expect(result.success).toBe(true);
  });

  it('should reject empty department name', () => {
    const result = createDepartmentSchema.safeParse({
      name: '',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe(
        'Department name is required'
      );
    }
  });

  it('should reject department name exceeding 100 characters', () => {
    const result = createDepartmentSchema.safeParse({
      name: 'a'.repeat(101),
    });
    expect(result.success).toBe(false);
  });

  it('should reject description exceeding 500 characters', () => {
    const result = createDepartmentSchema.safeParse({
      ...validInput,
      description: 'a'.repeat(501),
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid parent_department_id UUID', () => {
    const result = createDepartmentSchema.safeParse({
      ...validInput,
      parent_department_id: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid head_user_id UUID', () => {
    const result = createDepartmentSchema.safeParse({
      ...validInput,
      head_user_id: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });
});

describe('updateDepartmentSchema', () => {
  it('should accept partial updates', () => {
    const result = updateDepartmentSchema.safeParse({
      name: 'Updated Department',
    });
    expect(result.success).toBe(true);
  });

  it('should accept nullable fields', () => {
    const result = updateDepartmentSchema.safeParse({
      description: null,
      parent_department_id: null,
      head_user_id: null,
    });
    expect(result.success).toBe(true);
  });

  it('should accept is_active boolean', () => {
    const result = updateDepartmentSchema.safeParse({
      is_active: false,
    });
    expect(result.success).toBe(true);
  });

  it('should reject empty department name', () => {
    const result = updateDepartmentSchema.safeParse({
      name: '',
    });
    expect(result.success).toBe(false);
  });

  it('should reject name exceeding 100 characters', () => {
    const result = updateDepartmentSchema.safeParse({
      name: 'a'.repeat(101),
    });
    expect(result.success).toBe(false);
  });
});

describe('createUserInvitationSchema', () => {
  const validInput = {
    email: 'newuser@example.com',
    first_name: 'Jane',
    last_name: 'Smith',
    user_group: 'designer' as const,
  };

  it('should accept valid invitation data', () => {
    const result = createUserInvitationSchema.safeParse(validInput);
    expect(result.success).toBe(true);
  });

  it('should accept optional department_ids', () => {
    const result = createUserInvitationSchema.safeParse({
      ...validInput,
      department_ids: ['550e8400-e29b-41d4-a716-446655440000'],
    });
    expect(result.success).toBe(true);
  });

  it('should reject invalid email', () => {
    const result = createUserInvitationSchema.safeParse({
      ...validInput,
      email: 'not-an-email',
    });
    expect(result.success).toBe(false);
  });

  it('should reject empty first name', () => {
    const result = createUserInvitationSchema.safeParse({
      ...validInput,
      first_name: '',
    });
    expect(result.success).toBe(false);
  });

  it('should reject empty last name', () => {
    const result = createUserInvitationSchema.safeParse({
      ...validInput,
      last_name: '',
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid user group', () => {
    const result = createUserInvitationSchema.safeParse({
      ...validInput,
      user_group: 'invalid',
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid department UUID', () => {
    const result = createUserInvitationSchema.safeParse({
      ...validInput,
      department_ids: ['not-a-uuid'],
    });
    expect(result.success).toBe(false);
  });
});
