/**
 * Discriminated union for Server Action responses
 * Ensures type-safe error handling across all server actions
 *
 * @example Success response
 * { data: project }
 *
 * @example Error response
 * { error: 'Failed to create project' }
 */
export type ActionResponse<T> =
  | { data: T; error?: never }
  | { data?: never; error: string };
