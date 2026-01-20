/**
 * Audit logging types
 */

/**
 * Audit log entity
 */
export type AuditLog = {
  id: string;
  company_id: string;
  user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  resource_name: string | null;
  details: Record<string, unknown> | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
};

/**
 * Audit log with user details
 */
export type AuditLogWithUser = AuditLog & {
  user_email: string | null;
  user_name: string | null;
};

/**
 * Input for creating an audit log entry
 */
export type CreateAuditLogInput = {
  action: string;
  resource_type: string;
  resource_id?: string;
  resource_name?: string;
  details?: Record<string, unknown>;
};

/**
 * Audit log filter options
 */
export type AuditLogFilter = {
  user_id?: string;
  action?: string;
  resource_type?: string;
  resource_id?: string;
  start_date?: Date;
  end_date?: Date;
  page?: number;
  page_size?: number;
};

/**
 * Paginated audit log response
 */
export type PaginatedAuditLogs = {
  logs: AuditLogWithUser[];
  total_count: number;
  page: number;
  page_size: number;
  total_pages: number;
};

/**
 * Audit action constants
 */
export const AUDIT_ACTIONS = {
  // User actions
  USER_LOGIN: 'user.login',
  USER_LOGOUT: 'user.logout',
  USER_CREATE: 'user.create',
  USER_UPDATE: 'user.update',
  USER_DEACTIVATE: 'user.deactivate',
  USER_INVITE: 'user.invite',

  // Company actions
  COMPANY_UPDATE: 'company.update',

  // Department actions
  DEPARTMENT_CREATE: 'department.create',
  DEPARTMENT_UPDATE: 'department.update',
  DEPARTMENT_DELETE: 'department.delete',

  // Project actions
  PROJECT_CREATE: 'project.create',
  PROJECT_UPDATE: 'project.update',
  PROJECT_DELETE: 'project.delete',
  PROJECT_ACCESS_GRANT: 'project.access.grant',
  PROJECT_ACCESS_REVOKE: 'project.access.revoke',
  PROJECT_ACCESS_UPDATE: 'project.access.update',

  // Role actions
  ROLE_CREATE: 'role.create',
  ROLE_UPDATE: 'role.update',
  ROLE_DELETE: 'role.delete',
  ROLE_ASSIGN: 'role.assign',
  ROLE_REVOKE: 'role.revoke',

  // Document actions (for future)
  DOCUMENT_UPLOAD: 'document.upload',
  DOCUMENT_UPDATE: 'document.update',
  DOCUMENT_DELETE: 'document.delete',
  DOCUMENT_DOWNLOAD: 'document.download',
  DOCUMENT_APPROVE: 'document.approve',
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

/**
 * Resource type constants
 */
export const RESOURCE_TYPES = {
  USER: 'user',
  COMPANY: 'company',
  DEPARTMENT: 'department',
  PROJECT: 'project',
  ROLE: 'role',
  DOCUMENT: 'document',
  PROJECT_ACCESS: 'project_access',
} as const;

export type ResourceType =
  (typeof RESOURCE_TYPES)[keyof typeof RESOURCE_TYPES];
