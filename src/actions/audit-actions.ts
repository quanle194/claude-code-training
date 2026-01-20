/**
 * Server actions for audit log queries
 */

'use server';

import { createClient } from '@/lib/supabase/server';
import { requirePermission, getUserCompanyId } from '@/lib/services/permission-service';
import { queryAuditLogs, getAuditStatistics } from '@/lib/services/audit-service';
import type { ActionResponse } from '@/types/action-response';
import type { AuditLogFilter, PaginatedAuditLogs } from '@/types/audit';
import { auditLogFilterSchema } from '@/lib/validations/audit-validation';

/**
 * Get audit logs for the company
 */
export const getAuditLogs = async (
  filter: AuditLogFilter
): Promise<ActionResponse<PaginatedAuditLogs>> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Check permission
    await requirePermission(user.id, 'view_audit');

    const companyId = await getUserCompanyId(user.id);
    if (!companyId) {
      return { error: 'Company not found' };
    }

    // Validate filter
    const validatedFilter = auditLogFilterSchema.parse(filter);

    // Query audit logs
    return queryAuditLogs(companyId, validatedFilter);
  } catch (error: any) {
    console.error('Get audit logs error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};

/**
 * Get audit statistics
 */
export const getCompanyAuditStatistics = async (
  startDate: Date,
  endDate: Date
): Promise<
  ActionResponse<{ action: string; count: number; resource_type: string }[]>
> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Check permission
    await requirePermission(user.id, 'view_audit');

    const companyId = await getUserCompanyId(user.id);
    if (!companyId) {
      return { error: 'Company not found' };
    }

    return getAuditStatistics(companyId, startDate, endDate);
  } catch (error: any) {
    console.error('Get audit statistics error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};

/**
 * Export audit logs to CSV
 */
export const exportAuditLogs = async (
  filter: AuditLogFilter
): Promise<ActionResponse<string>> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Check permission
    await requirePermission(user.id, 'view_audit');

    const companyId = await getUserCompanyId(user.id);
    if (!companyId) {
      return { error: 'Company not found' };
    }

    // Get logs (limited to 10,000 records for export)
    const result = await queryAuditLogs(companyId, {
      ...filter,
      page_size: 10000,
      page: 1,
    });

    if ("error" in result) {
      return result as ActionResponse<string>;
    }

    const logs = result.data.logs;

    // Generate CSV
    const headers = [
      'Date/Time',
      'User',
      'Action',
      'Resource Type',
      'Resource Name',
      'IP Address',
    ];

    const rows = logs.map((log) => [
      new Date(log.created_at).toISOString(),
      log.user_name || 'System',
      log.action,
      log.resource_type,
      log.resource_name || '',
      log.ip_address || '',
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
      ),
    ].join('\n');

    return { data: csvContent };
  } catch (error: any) {
    console.error('Export audit logs error:', error);
    return {

error: error.message || 'An unexpected error occurred',
    };
  }
};
