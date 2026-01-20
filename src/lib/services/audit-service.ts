/**
 * Audit logging service
 * Handles creation and querying of audit logs
 */

'use server';

import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import type {
  AuditLog,
  AuditLogWithUser,
  CreateAuditLogInput,
  AuditLogFilter,
  PaginatedAuditLogs,
} from '@/types/audit';
import type { ActionResponse } from '@/types/action-response';

/**
 * Log an audit event
 * Creates an immutable audit log entry
 * @param userId - The user who performed the action (null for system actions)
 * @param companyId - The company ID
 * @param data - Audit log data
 * @returns ActionResponse indicating success or failure
 */
export const logAudit = async (
  userId: string | null,
  companyId: string,
  data: CreateAuditLogInput
): Promise<ActionResponse<AuditLog>> => {
  try {
    const supabase = await createClient();
    const headersList = await headers();

    // Extract IP address and user agent from headers
    const ipAddress =
      headersList.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      headersList.get('x-real-ip') ||
      'unknown';
    const userAgent = headersList.get('user-agent') || 'unknown';

    const { data: auditLog, error } = await supabase
      .from('audit_logs')
      .insert({
        company_id: companyId,
        user_id: userId,
        action: data.action,
        resource_type: data.resource_type,
        resource_id: data.resource_id || null,
        resource_name: data.resource_name || null,
        details: data.details || null,
        ip_address: ipAddress,
        user_agent: userAgent,
      })
      .select()
      .single();

    if (error) {
      console.error('Audit log creation error:', error);
      return {
        success: false,
        error: 'Failed to create audit log',
      };
    }

    return {
      success: true,
      data: auditLog,
    };
  } catch (error) {
    console.error('Audit log error:', error);
    return {
      success: false,
      error: 'An unexpected error occurred',
    };
  }
};

/**
 * Query audit logs with filtering and pagination
 * @param companyId - The company ID to filter by
 * @param filter - Filter options
 * @returns Paginated audit logs
 */
export const queryAuditLogs = async (
  companyId: string,
  filter: AuditLogFilter
): Promise<ActionResponse<PaginatedAuditLogs>> => {
  try {
    const supabase = await createClient();

    // Build query
    let query = supabase
      .from('audit_logs')
      .select(
        `
        *,
        user:user_profiles!audit_logs_user_id_fkey(
          email,
          first_name,
          last_name
        )
      `,
        { count: 'exact' }
      )
      .eq('company_id', companyId);

    // Apply filters
    if (filter.user_id) {
      query = query.eq('user_id', filter.user_id);
    }

    if (filter.action) {
      query = query.eq('action', filter.action);
    }

    if (filter.resource_type) {
      query = query.eq('resource_type', filter.resource_type);
    }

    if (filter.resource_id) {
      query = query.eq('resource_id', filter.resource_id);
    }

    if (filter.start_date) {
      query = query.gte('created_at', filter.start_date.toISOString());
    }

    if (filter.end_date) {
      query = query.lte('created_at', filter.end_date.toISOString());
    }

    // Apply pagination
    const page = filter.page || 1;
    const pageSize = filter.page_size || 50;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    query = query.order('created_at', { ascending: false }).range(from, to);

    const { data: rawLogs, error, count } = await query;

    if (error) {
      console.error('Query audit logs error:', error);
      return {
        success: false,
        error: 'Failed to query audit logs',
      };
    }

    // Transform data to include user info
    const logs: AuditLogWithUser[] = (rawLogs || []).map((log: any) => ({
      id: log.id,
      company_id: log.company_id,
      user_id: log.user_id,
      action: log.action,
      resource_type: log.resource_type,
      resource_id: log.resource_id,
      resource_name: log.resource_name,
      details: log.details,
      ip_address: log.ip_address,
      user_agent: log.user_agent,
      created_at: log.created_at,
      user_email: log.user?.email || null,
      user_name: log.user
        ? `${log.user.first_name} ${log.user.last_name}`
        : null,
    }));

    const totalCount = count || 0;
    const totalPages = Math.ceil(totalCount / pageSize);

    return {
      success: true,
      data: {
        logs,
        total_count: totalCount,
        page,
        page_size: pageSize,
        total_pages: totalPages,
      },
    };
  } catch (error) {
    console.error('Query audit logs error:', error);
    return {
      success: false,
      error: 'An unexpected error occurred',
    };
  }
};

/**
 * Get recent audit logs for a user
 * @param companyId - The company ID
 * @param userId - The user ID
 * @param limit - Maximum number of logs to return (default: 20)
 * @returns Recent audit logs
 */
export const getUserRecentAudit = async (
  companyId: string,
  userId: string,
  limit: number = 20
): Promise<ActionResponse<AuditLogWithUser[]>> => {
  return queryAuditLogs(companyId, {
    user_id: userId,
    page: 1,
    page_size: limit,
  }).then((response) => {
    if (!response.success) {
      return response;
    }
    return {
      success: true,
      data: response.data!.logs,
    };
  });
};

/**
 * Get audit logs for a specific resource
 * @param companyId - The company ID
 * @param resourceType - The resource type
 * @param resourceId - The resource ID
 * @returns Audit logs for the resource
 */
export const getResourceAudit = async (
  companyId: string,
  resourceType: string,
  resourceId: string
): Promise<ActionResponse<AuditLogWithUser[]>> => {
  return queryAuditLogs(companyId, {
    resource_type: resourceType,
    resource_id: resourceId,
    page: 1,
    page_size: 100,
  }).then((response) => {
    if (!response.success) {
      return response;
    }
    return {
      success: true,
      data: response.data!.logs,
    };
  });
};

/**
 * Get audit log statistics for a date range
 * @param companyId - The company ID
 * @param startDate - Start date
 * @param endDate - End date
 * @returns Action counts by type
 */
export const getAuditStatistics = async (
  companyId: string,
  startDate: Date,
  endDate: Date
): Promise<
  ActionResponse<{ action: string; count: number; resource_type: string }[]>
> => {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from('audit_logs')
      .select('action, resource_type')
      .eq('company_id', companyId)
      .gte('created_at', startDate.toISOString())
      .lte('created_at', endDate.toISOString());

    if (error) {
      console.error('Get audit statistics error:', error);
      return {
        success: false,
        error: 'Failed to get audit statistics',
      };
    }

    // Count actions
    const actionCounts: Record<
      string,
      { action: string; count: number; resource_type: string }
    > = {};

    (data || []).forEach((log) => {
      const key = `${log.action}:${log.resource_type}`;
      if (!actionCounts[key]) {
        actionCounts[key] = {
          action: log.action,
          resource_type: log.resource_type,
          count: 0,
        };
      }
      actionCounts[key].count++;
    });

    const statistics = Object.values(actionCounts).sort(
      (a, b) => b.count - a.count
    );

    return {
      success: true,
      data: statistics,
    };
  } catch (error) {
    console.error('Get audit statistics error:', error);
    return {
      success: false,
      error: 'An unexpected error occurred',
    };
  }
};
