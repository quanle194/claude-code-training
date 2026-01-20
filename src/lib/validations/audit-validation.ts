/**
 * Validation schemas for audit logging
 */

import { z } from 'zod';

/**
 * Audit log creation schema
 */
export const createAuditLogSchema = z.object({
  action: z.string().min(1, 'Action is required'),
  resource_type: z.string().min(1, 'Resource type is required'),
  resource_id: z.string().uuid().optional(),
  resource_name: z.string().optional(),
  details: z.record(z.unknown()).optional(),
});

/**
 * Audit log filter schema
 */
export const auditLogFilterSchema = z.object({
  user_id: z.string().uuid().optional(),
  action: z.string().optional(),
  resource_type: z.string().optional(),
  resource_id: z.string().uuid().optional(),
  start_date: z.coerce.date().optional(),
  end_date: z.coerce.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(1000).default(50),
}).refine(
  (data) => {
    // If both dates are provided, end_date must be after start_date
    if (data.start_date && data.end_date) {
      return data.end_date >= data.start_date;
    }
    return true;
  },
  {
    message: 'End date must be after or equal to start date',
  }
);

/**
 * Type exports
 */
export type CreateAuditLogInput = z.infer<typeof createAuditLogSchema>;
export type AuditLogFilter = z.infer<typeof auditLogFilterSchema>;
