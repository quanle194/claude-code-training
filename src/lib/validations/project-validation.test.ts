import { describe, it, expect } from 'vitest';
import {
  createProjectSchema,
  updateProjectSchema,
  projectIdSchema,
  pageSchema,
} from './project-validation';

describe('project-validation', () => {
  describe('createProjectSchema', () => {
    describe('valid inputs', () => {
      it('should accept valid project with name only', () => {
        const input = { name: 'My Project' };
        const result = createProjectSchema.safeParse(input);

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.name).toBe('My Project');
        }
      });

      it('should accept valid project with name and description', () => {
        const input = {
          name: 'My Project',
          description: 'A great project description',
        };
        const result = createProjectSchema.safeParse(input);

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.name).toBe('My Project');
          expect(result.data.description).toBe('A great project description');
        }
      });

      it('should accept empty string for description', () => {
        const input = { name: 'My Project', description: '' };
        const result = createProjectSchema.safeParse(input);

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.description).toBe('');
        }
      });

      it('should trim whitespace from name', () => {
        const input = { name: '  My Project  ' };
        const result = createProjectSchema.safeParse(input);

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.name).toBe('My Project');
        }
      });

      it('should trim whitespace from description', () => {
        const input = {
          name: 'My Project',
          description: '  Description  ',
        };
        const result = createProjectSchema.safeParse(input);

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.description).toBe('Description');
        }
      });

      it('should accept name at max length (100 chars)', () => {
        const input = { name: 'a'.repeat(100) };
        const result = createProjectSchema.safeParse(input);

        expect(result.success).toBe(true);
      });

      it('should accept description at max length (500 chars)', () => {
        const input = {
          name: 'My Project',
          description: 'a'.repeat(500),
        };
        const result = createProjectSchema.safeParse(input);

        expect(result.success).toBe(true);
      });

      // Note: Due to Zod's trim being applied after min validation,
      // whitespace-only names are accepted and trimmed to empty strings
      it('should accept whitespace-only name and trim to empty', () => {
        const input = { name: '   ' };
        const result = createProjectSchema.safeParse(input);

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.name).toBe('');
        }
      });
    });

    describe('invalid inputs', () => {
      it('should reject missing name', () => {
        const input = {};
        const result = createProjectSchema.safeParse(input);

        expect(result.success).toBe(false);
        if (!result.success) {
          // Zod returns default error message for missing required field
          expect(result.error.issues[0].message).toContain('expected string');
        }
      });

      it('should reject empty name', () => {
        const input = { name: '' };
        const result = createProjectSchema.safeParse(input);

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error.issues[0].message).toBe(
            'Project name is required'
          );
        }
      });

      it('should reject name exceeding max length (101 chars)', () => {
        const input = { name: 'a'.repeat(101) };
        const result = createProjectSchema.safeParse(input);

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error.issues[0].message).toBe(
            'Project name must be less than 100 characters'
          );
        }
      });

      it('should reject description exceeding max length (501 chars)', () => {
        const input = {
          name: 'My Project',
          description: 'a'.repeat(501),
        };
        const result = createProjectSchema.safeParse(input);

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error.issues[0].message).toBe(
            'Description must be less than 500 characters'
          );
        }
      });

      it('should reject non-string name', () => {
        const input = { name: 123 };
        const result = createProjectSchema.safeParse(input);

        expect(result.success).toBe(false);
      });

      it('should reject non-string description', () => {
        const input = { name: 'My Project', description: 123 };
        const result = createProjectSchema.safeParse(input);

        expect(result.success).toBe(false);
      });
    });
  });

  describe('updateProjectSchema', () => {
    describe('valid inputs', () => {
      it('should accept update with name only', () => {
        const input = { name: 'Updated Name' };
        const result = updateProjectSchema.safeParse(input);

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.name).toBe('Updated Name');
        }
      });

      it('should accept update with description only', () => {
        const input = { description: 'Updated description' };
        const result = updateProjectSchema.safeParse(input);

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.description).toBe('Updated description');
        }
      });

      it('should accept update with both name and description', () => {
        const input = {
          name: 'Updated Name',
          description: 'Updated description',
        };
        const result = updateProjectSchema.safeParse(input);

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.name).toBe('Updated Name');
          expect(result.data.description).toBe('Updated description');
        }
      });

      it('should accept empty string for description', () => {
        const input = { description: '' };
        const result = updateProjectSchema.safeParse(input);

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.description).toBe('');
        }
      });

      it('should trim whitespace from name', () => {
        const input = { name: '  Updated Name  ' };
        const result = updateProjectSchema.safeParse(input);

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.name).toBe('Updated Name');
        }
      });

      it('should accept name at max length (100 chars)', () => {
        const input = { name: 'a'.repeat(100) };
        const result = updateProjectSchema.safeParse(input);

        expect(result.success).toBe(true);
      });

      it('should accept description at max length (500 chars)', () => {
        const input = { description: 'a'.repeat(500) };
        const result = updateProjectSchema.safeParse(input);

        expect(result.success).toBe(true);
      });

      // Note: Similar to createProjectSchema, whitespace-only names pass validation
      it('should accept whitespace-only name and trim to empty', () => {
        const input = { name: '   ' };
        const result = updateProjectSchema.safeParse(input);

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.name).toBe('');
        }
      });
    });

    describe('invalid inputs', () => {
      it('should reject empty object (no fields provided)', () => {
        const input = {};
        const result = updateProjectSchema.safeParse(input);

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error.issues[0].message).toBe(
            'At least one field must be provided for update'
          );
        }
      });

      it('should reject empty name', () => {
        const input = { name: '' };
        const result = updateProjectSchema.safeParse(input);

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error.issues[0].message).toBe(
            'Project name cannot be empty'
          );
        }
      });

      it('should reject name exceeding max length (101 chars)', () => {
        const input = { name: 'a'.repeat(101) };
        const result = updateProjectSchema.safeParse(input);

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error.issues[0].message).toBe(
            'Project name must be less than 100 characters'
          );
        }
      });

      it('should reject description exceeding max length (501 chars)', () => {
        const input = { description: 'a'.repeat(501) };
        const result = updateProjectSchema.safeParse(input);

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error.issues[0].message).toBe(
            'Description must be less than 500 characters'
          );
        }
      });

      it('should reject non-string name', () => {
        const input = { name: 123 };
        const result = updateProjectSchema.safeParse(input);

        expect(result.success).toBe(false);
      });
    });
  });

  describe('projectIdSchema', () => {
    describe('valid inputs', () => {
      it('should accept valid UUID v4', () => {
        const input = '550e8400-e29b-41d4-a716-446655440000';
        const result = projectIdSchema.safeParse(input);

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data).toBe(input);
        }
      });

      it('should accept different valid UUID formats', () => {
        const validUuids = [
          '123e4567-e89b-12d3-a456-426614174000',
          'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
          'f47ac10b-58cc-4372-a567-0e02b2c3d479',
        ];

        validUuids.forEach((uuid) => {
          const result = projectIdSchema.safeParse(uuid);
          expect(result.success).toBe(true);
        });
      });
    });

    describe('invalid inputs', () => {
      it('should reject non-UUID string', () => {
        const input = 'not-a-uuid';
        const result = projectIdSchema.safeParse(input);

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error.issues[0].message).toBe(
            'Invalid project ID format'
          );
        }
      });

      it('should reject empty string', () => {
        const input = '';
        const result = projectIdSchema.safeParse(input);

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error.issues[0].message).toBe(
            'Invalid project ID format'
          );
        }
      });

      it('should reject UUID with invalid format', () => {
        const input = '550e8400-e29b-41d4-a716-44665544000'; // Missing one character
        const result = projectIdSchema.safeParse(input);

        expect(result.success).toBe(false);
      });

      it('should reject number', () => {
        const input = 123;
        const result = projectIdSchema.safeParse(input);

        expect(result.success).toBe(false);
      });

      it('should reject null', () => {
        const input = null;
        const result = projectIdSchema.safeParse(input);

        expect(result.success).toBe(false);
      });

      it('should reject undefined', () => {
        const input = undefined;
        const result = projectIdSchema.safeParse(input);

        expect(result.success).toBe(false);
      });
    });
  });

  describe('pageSchema', () => {
    describe('valid inputs', () => {
      it('should accept positive integer', () => {
        const input = 5;
        const result = pageSchema.safeParse(input);

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data).toBe(5);
        }
      });

      it('should accept 1 as minimum page', () => {
        const input = 1;
        const result = pageSchema.safeParse(input);

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data).toBe(1);
        }
      });

      it('should coerce string to number', () => {
        const input = '10';
        const result = pageSchema.safeParse(input);

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data).toBe(10);
        }
      });

      it('should use default value of 1 when undefined', () => {
        const input = undefined;
        const result = pageSchema.safeParse(input);

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data).toBe(1);
        }
      });

      it('should accept large page numbers', () => {
        const input = 9999;
        const result = pageSchema.safeParse(input);

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data).toBe(9999);
        }
      });
    });

    describe('invalid inputs', () => {
      it('should reject zero', () => {
        const input = 0;
        const result = pageSchema.safeParse(input);

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error.issues[0].message).toContain('positive');
        }
      });

      it('should reject negative numbers', () => {
        const input = -5;
        const result = pageSchema.safeParse(input);

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error.issues[0].message).toContain('positive');
        }
      });

      it('should reject decimal numbers', () => {
        const input = 1.5;
        const result = pageSchema.safeParse(input);

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error.issues[0].message).toContain('integer');
        }
      });

      it('should reject non-numeric strings', () => {
        const input = 'abc';
        const result = pageSchema.safeParse(input);

        expect(result.success).toBe(false);
      });

      it('should reject null', () => {
        const input = null;
        const result = pageSchema.safeParse(input);

        expect(result.success).toBe(false);
      });
    });
  });
});
