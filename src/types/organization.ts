/**
 * Organization and company-related types
 */

export type UserGroup =
  | 'owner'
  | 'consultant'
  | 'designer'
  | 'contractor'
  | 'supplier';

/**
 * Company entity as stored in the database
 */
export type Company = {
  id: string;
  name: string;
  slug: string;
  domain: string | null;
  is_active: boolean;
  settings: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

/**
 * Input for creating a new company
 */
export type CreateCompanyInput = {
  name: string;
  slug: string;
  domain?: string;
  settings?: Record<string, unknown>;
};

/**
 * Input for updating a company
 */
export type UpdateCompanyInput = {
  name?: string;
  domain?: string;
  is_active?: boolean;
  settings?: Record<string, unknown>;
};

/**
 * User profile entity with extended information
 */
export type UserProfile = {
  id: string;
  company_id: string;
  email: string;
  first_name: string;
  last_name: string;
  user_group: UserGroup;
  job_title: string | null;
  phone: string | null;
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

/**
 * User profile with company details
 */
export type UserProfileWithCompany = UserProfile & {
  company: Company;
};

/**
 * Input for creating a new user profile
 */
export type CreateUserProfileInput = {
  email: string;
  first_name: string;
  last_name: string;
  user_group: UserGroup;
  job_title?: string;
  phone?: string;
  department_ids?: string[];
};

/**
 * Input for updating a user profile
 */
export type UpdateUserProfileInput = {
  first_name?: string;
  last_name?: string;
  user_group?: UserGroup;
  job_title?: string;
  phone?: string;
  avatar_url?: string;
  is_active?: boolean;
};

/**
 * Department entity
 */
export type Department = {
  id: string;
  company_id: string;
  name: string;
  description: string | null;
  parent_department_id: string | null;
  head_user_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

/**
 * Department with nested children
 */
export type DepartmentTree = Department & {
  children?: DepartmentTree[];
  head_user?: UserProfile;
};

/**
 * Input for creating a new department
 */
export type CreateDepartmentInput = {
  name: string;
  description?: string;
  parent_department_id?: string;
  head_user_id?: string;
};

/**
 * Input for updating a department
 */
export type UpdateDepartmentInput = {
  name?: string;
  description?: string;
  parent_department_id?: string;
  head_user_id?: string;
  is_active?: boolean;
};

/**
 * User-department membership
 */
export type UserDepartment = {
  user_id: string;
  department_id: string;
  created_at: string;
};

/**
 * User invitation entity
 */
export type UserInvitation = {
  id: string;
  company_id: string;
  email: string;
  first_name: string;
  last_name: string;
  user_group: UserGroup;
  invited_by: string;
  token: string;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
};

/**
 * Input for creating a user invitation
 */
export type CreateUserInvitationInput = {
  email: string;
  first_name: string;
  last_name: string;
  user_group: UserGroup;
  department_ids?: string[];
};

/**
 * User with departments
 */
export type UserWithDepartments = UserProfile & {
  departments: Department[];
};
