import { z } from 'zod';

/**
 * Validation schema for creating a project
 * Enforces business rules: name is required (1-100 chars), description is optional (max 500 chars)
 */
export const createProjectSchema = z.object({
  name: z
    .string()
    .min(1, 'Project name is required')
    .max(100, 'Project name must be less than 100 characters')
    .trim(),
  description: z
    .string()
    .max(500, 'Description must be less than 500 characters')
    .trim()
    .optional()
    .or(z.literal('')),
});

/**
 * Validation schema for updating a project
 * All fields are optional, but at least one field must be provided
 */
export const updateProjectSchema = z
  .object({
    name: z
      .string()
      .min(1, 'Project name cannot be empty')
      .max(100, 'Project name must be less than 100 characters')
      .trim()
      .optional(),
    description: z
      .string()
      .max(500, 'Description must be less than 500 characters')
      .trim()
      .optional()
      .or(z.literal('')),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

/**
 * Validation schema for project ID parameter
 * Ensures ID is a valid UUID format
 */
export const projectIdSchema = z.string().uuid('Invalid project ID format');

/**
 * Validation schema for pagination page parameter
 * Ensures page number is a positive integer
 */
export const pageSchema = z.coerce
  .number()
  .int('Page must be an integer')
  .positive('Page must be positive')
  .default(1);
