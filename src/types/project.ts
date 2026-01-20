/**
 * Project entity as stored in the database
 * Represents a complete project record with all database fields
 */
export type Project = {
  id: string;
  user_id: string;
  company_id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
};

/**
 * Input for creating a new project
 * Only includes user-provided fields, excludes auto-generated fields (id, timestamps)
 */
export type CreateProjectInput = {
  name: string;
  description?: string;
};

/**
 * Input for updating an existing project
 * All fields are optional to support partial updates
 */
export type UpdateProjectInput = {
  name?: string;
  description?: string;
};

/**
 * Pagination metadata returned with paginated results
 */
export type PaginationMeta = {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
};

/**
 * Generic paginated response wrapper
 * Used for list endpoints with pagination
 */
export type PaginatedResponse<T> = {
  data: T[];
  pagination: PaginationMeta;
};
