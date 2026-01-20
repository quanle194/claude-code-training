/**
 * Validation schemas for organization entities
 */

import { z } from 'zod';

/**
 * User group enum
 */
export const userGroupSchema = z.enum([
  'owner',
  'consultant',
  'designer',
  'contractor',
  'supplier',
]);

/**
 * Company validation schemas
 */
export const createCompanySchema = z.object({
  name: z
    .string()
    .min(1, 'Company name is required')
    .max(200, 'Company name must be 200 characters or less'),
  slug: z
    .string()
    .min(3, 'Slug must be at least 3 characters')
    .max(50, 'Slug must be 50 characters or less')
    .regex(/^[a-z0-9-]+$/, 'Slug must contain only lowercase letters, numbers, and hyphens'),
  domain: z
    .string()
    .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, 'Invalid domain format')
    .optional(),
  settings: z.record(z.unknown()).optional(),
});

export const updateCompanySchema = z.object({
  name: z
    .string()
    .min(1, 'Company name is required')
    .max(200, 'Company name must be 200 characters or less')
    .optional(),
  domain: z
    .string()
    .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, 'Invalid domain format')
    .nullable()
    .optional(),
  is_active: z.boolean().optional(),
  settings: z.record(z.unknown()).optional(),
});

/**
 * User profile validation schemas
 */
export const createUserProfileSchema = z.object({
  email: z.string().email('Invalid email address'),
  first_name: z
    .string()
    .min(1, 'First name is required')
    .max(100, 'First name must be 100 characters or less'),
  last_name: z
    .string()
    .min(1, 'Last name is required')
    .max(100, 'Last name must be 100 characters or less'),
  user_group: userGroupSchema,
  job_title: z
    .string()
    .max(100, 'Job title must be 100 characters or less')
    .optional(),
  phone: z
    .string()
    .max(20, 'Phone must be 20 characters or less')
    .optional(),
  department_ids: z.array(z.string().uuid()).optional(),
});

export const updateUserProfileSchema = z.object({
  first_name: z
    .string()
    .min(1, 'First name is required')
    .max(100, 'First name must be 100 characters or less')
    .optional(),
  last_name: z
    .string()
    .min(1, 'Last name is required')
    .max(100, 'Last name must be 100 characters or less')
    .optional(),
  user_group: userGroupSchema.optional(),
  job_title: z
    .string()
    .max(100, 'Job title must be 100 characters or less')
    .nullable()
    .optional(),
  phone: z
    .string()
    .max(20, 'Phone must be 20 characters or less')
    .nullable()
    .optional(),
  avatar_url: z.string().url('Invalid URL').nullable().optional(),
  is_active: z.boolean().optional(),
});

/**
 * Department validation schemas
 */
export const createDepartmentSchema = z.object({
  name: z
    .string()
    .min(1, 'Department name is required')
    .max(100, 'Department name must be 100 characters or less'),
  description: z
    .string()
    .max(500, 'Description must be 500 characters or less')
    .optional(),
  parent_department_id: z.string().uuid().nullable().optional(),
  head_user_id: z.string().uuid().nullable().optional(),
});

export const updateDepartmentSchema = z.object({
  name: z
    .string()
    .min(1, 'Department name is required')
    .max(100, 'Department name must be 100 characters or less')
    .optional(),
  description: z
    .string()
    .max(500, 'Description must be 500 characters or less')
    .nullable()
    .optional(),
  parent_department_id: z.string().uuid().nullable().optional(),
  head_user_id: z.string().uuid().nullable().optional(),
  is_active: z.boolean().optional(),
});

/**
 * User invitation validation schemas
 */
export const createUserInvitationSchema = z.object({
  email: z.string().email('Invalid email address'),
  first_name: z
    .string()
    .min(1, 'First name is required')
    .max(100, 'First name must be 100 characters or less'),
  last_name: z
    .string()
    .min(1, 'Last name is required')
    .max(100, 'Last name must be 100 characters or less'),
  user_group: userGroupSchema,
  department_ids: z.array(z.string().uuid()).optional(),
});

/**
 * Type exports
 */
export type CreateCompanyInput = z.infer<typeof createCompanySchema>;
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;
export type CreateUserProfileInput = z.infer<typeof createUserProfileSchema>;
export type UpdateUserProfileInput = z.infer<typeof updateUserProfileSchema>;
export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;
export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>;
export type CreateUserInvitationInput = z.infer<
  typeof createUserInvitationSchema
>;
