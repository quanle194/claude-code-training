/**
 * Validation schemas for RBAC entities
 */

import { z } from 'zod';

/**
 * Scope type enum
 */
export const scopeTypeSchema = z.enum(['company', 'department', 'project']);

/**
 * Access level enum (hierarchical)
 */
export const accessLevelSchema = z.enum([
  'view',
  'upload',
  'edit',
  'approve',
  'admin',
]);

/**
 * Grantee type enum
 */
export const granteeTypeSchema = z.enum(['user', 'department']);

/**
 * Role validation schemas
 */
export const createRoleSchema = z.object({
  name: z
    .string()
    .min(1, 'Role name is required')
    .max(100, 'Role name must be 100 characters or less'),
  description: z
    .string()
    .max(500, 'Description must be 500 characters or less')
    .optional(),
  permission_ids: z
    .array(z.string().uuid())
    .min(1, 'At least one permission is required'),
});

export const updateRoleSchema = z.object({
  name: z
    .string()
    .min(1, 'Role name is required')
    .max(100, 'Role name must be 100 characters or less')
    .optional(),
  description: z
    .string()
    .max(500, 'Description must be 500 characters or less')
    .nullable()
    .optional(),
  permission_ids: z.array(z.string().uuid()).optional(),
});

/**
 * User role assignment validation schemas
 */
export const assignRoleSchema = z
  .object({
    user_id: z.string().uuid('Invalid user ID'),
    role_id: z.string().uuid('Invalid role ID'),
    scope_type: scopeTypeSchema,
    scope_id: z.string().uuid('Invalid scope ID').optional(),
    valid_from: z.string().datetime().optional(),
    valid_until: z.string().datetime().optional(),
  })
  .refine(
    (data) => {
      // Company scope must not have scope_id
      if (data.scope_type === 'company' && data.scope_id) {
        return false;
      }
      // Department and project scopes must have scope_id
      if (
        (data.scope_type === 'department' || data.scope_type === 'project') &&
        !data.scope_id
      ) {
        return false;
      }
      return true;
    },
    {
      message:
        'Scope ID is required for department and project scopes, but not for company scope',
    }
  )
  .refine(
    (data) => {
      // If both dates are provided, valid_until must be after valid_from
      if (data.valid_from && data.valid_until) {
        return new Date(data.valid_until) > new Date(data.valid_from);
      }
      return true;
    },
    {
      message: 'Valid until date must be after valid from date',
    }
  );

/**
 * Project access validation schemas
 */
export const grantProjectAccessSchema = z
  .object({
    project_id: z.string().uuid('Invalid project ID'),
    grantee_type: granteeTypeSchema,
    grantee_id: z.string().uuid('Invalid grantee ID'),
    access_level: accessLevelSchema,
    expires_at: z.string().datetime().optional(),
  })
  .refine(
    (data) => {
      // If expires_at is provided, it must be in the future
      if (data.expires_at) {
        return new Date(data.expires_at) > new Date();
      }
      return true;
    },
    {
      message: 'Expiration date must be in the future',
    }
  );

export const updateProjectAccessSchema = z.object({
  access_level: accessLevelSchema.optional(),
  expires_at: z.string().datetime().nullable().optional(),
});

/**
 * Type exports
 */
export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
export type AssignRoleInput = z.infer<typeof assignRoleSchema>;
export type GrantProjectAccessInput = z.infer<typeof grantProjectAccessSchema>;
export type UpdateProjectAccessInput = z.infer<
  typeof updateProjectAccessSchema
>;
