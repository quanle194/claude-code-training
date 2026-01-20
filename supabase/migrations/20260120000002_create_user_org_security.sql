-- ===================================
-- USER, ORGANIZATION & SECURITY SYSTEM
-- Migration: 20260120000002
-- Description: Complete multi-tenant RBAC system with audit logging
-- ===================================

BEGIN;

-- ===================================
-- 1. COMPANIES TABLE
-- ===================================
CREATE TABLE companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(name) > 0 AND char_length(name) <= 200),
  slug TEXT UNIQUE NOT NULL CHECK (char_length(slug) >= 3 AND char_length(slug) <= 50 AND slug ~ '^[a-z0-9-]+$'),
  domain TEXT CHECK (domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  is_active BOOLEAN NOT NULL DEFAULT true,
  settings JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_companies_slug ON companies(slug);
CREATE INDEX idx_companies_domain ON companies(domain) WHERE domain IS NOT NULL;
CREATE INDEX idx_companies_active ON companies(is_active) WHERE is_active = true;

COMMENT ON TABLE companies IS 'Multi-tenant company/organization records';
COMMENT ON COLUMN companies.slug IS 'URL-safe company identifier (e.g., acme-corp)';
COMMENT ON COLUMN companies.domain IS 'Company email domain for auto-assignment';

-- ===================================
-- 2. USER PROFILES TABLE
-- ===================================
CREATE TABLE user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  email TEXT NOT NULL CHECK (email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  first_name TEXT NOT NULL CHECK (char_length(first_name) >= 1 AND char_length(first_name) <= 100),
  last_name TEXT NOT NULL CHECK (char_length(last_name) >= 1 AND char_length(last_name) <= 100),
  user_group TEXT NOT NULL CHECK (user_group IN ('owner', 'consultant', 'designer', 'contractor', 'supplier')),
  job_title TEXT CHECK (char_length(job_title) <= 100),
  phone TEXT CHECK (char_length(phone) <= 20),
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, email)
);

CREATE INDEX idx_user_profiles_company ON user_profiles(company_id);
CREATE INDEX idx_user_profiles_email ON user_profiles(email);
CREATE INDEX idx_user_profiles_group ON user_profiles(user_group);
CREATE INDEX idx_user_profiles_active ON user_profiles(is_active) WHERE is_active = true;

COMMENT ON TABLE user_profiles IS 'Extended user information linked to companies';
COMMENT ON COLUMN user_profiles.user_group IS 'User classification: owner, consultant, designer, contractor, supplier';

-- ===================================
-- 3. DEPARTMENTS TABLE
-- ===================================
CREATE TABLE departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) >= 1 AND char_length(name) <= 100),
  description TEXT CHECK (char_length(description) <= 500),
  parent_department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
  head_user_id UUID REFERENCES user_profiles(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, name)
);

CREATE INDEX idx_departments_company ON departments(company_id);
CREATE INDEX idx_departments_parent ON departments(parent_department_id);
CREATE INDEX idx_departments_head ON departments(head_user_id);
CREATE INDEX idx_departments_active ON departments(is_active) WHERE is_active = true;

COMMENT ON TABLE departments IS 'Organizational departments with optional hierarchy';
COMMENT ON COLUMN departments.parent_department_id IS 'Self-referencing FK for department hierarchy';

-- ===================================
-- 4. USER DEPARTMENTS (Junction)
-- ===================================
CREATE TABLE user_departments (
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, department_id)
);

CREATE INDEX idx_user_departments_user ON user_departments(user_id);
CREATE INDEX idx_user_departments_dept ON user_departments(department_id);

COMMENT ON TABLE user_departments IS 'Many-to-many relationship between users and departments';

-- ===================================
-- 5. PERMISSIONS TABLE
-- ===================================
CREATE TABLE permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT UNIQUE NOT NULL CHECK (key ~ '^[a-z_]+$'),
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL CHECK (category IN ('company', 'project', 'document', 'user', 'audit', 'role')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_permissions_category ON permissions(category);
CREATE INDEX idx_permissions_key ON permissions(key);

COMMENT ON TABLE permissions IS 'System-wide permission definitions';
COMMENT ON COLUMN permissions.key IS 'Unique permission identifier (e.g., manage_users, view_audit)';

-- ===================================
-- 6. ROLES TABLE
-- ===================================
CREATE TABLE roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) >= 1 AND char_length(name) <= 100),
  description TEXT CHECK (char_length(description) <= 500),
  is_system BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, name),
  CHECK (
    (is_system = true AND company_id IS NULL) OR
    (is_system = false AND company_id IS NOT NULL)
  )
);

CREATE INDEX idx_roles_company ON roles(company_id);
CREATE INDEX idx_roles_system ON roles(is_system) WHERE is_system = true;

COMMENT ON TABLE roles IS 'Role definitions (system and company-specific)';
COMMENT ON COLUMN roles.is_system IS 'System roles (e.g., Company Admin) cannot be modified';

-- ===================================
-- 7. ROLE PERMISSIONS (Junction)
-- ===================================
CREATE TABLE role_permissions (
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE INDEX idx_role_permissions_role ON role_permissions(role_id);
CREATE INDEX idx_role_permissions_perm ON role_permissions(permission_id);

COMMENT ON TABLE role_permissions IS 'Permissions assigned to each role';

-- ===================================
-- 8. USER ROLES TABLE
-- ===================================
CREATE TABLE user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  scope_type TEXT NOT NULL CHECK (scope_type IN ('company', 'department', 'project')),
  scope_id UUID,
  valid_from TIMESTAMPTZ NOT NULL DEFAULT now(),
  valid_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (scope_type = 'company' AND scope_id IS NULL) OR
    (scope_type = 'department' AND scope_id IS NOT NULL) OR
    (scope_type = 'project' AND scope_id IS NOT NULL)
  ),
  CHECK (valid_until IS NULL OR valid_until > valid_from),
  UNIQUE(user_id, role_id, scope_type, scope_id)
);

CREATE INDEX idx_user_roles_user ON user_roles(user_id);
CREATE INDEX idx_user_roles_role ON user_roles(role_id);
CREATE INDEX idx_user_roles_scope ON user_roles(scope_type, scope_id);
CREATE INDEX idx_user_roles_valid ON user_roles(valid_from, valid_until);

COMMENT ON TABLE user_roles IS 'Role assignments at company, department, or project scope';
COMMENT ON COLUMN user_roles.scope_type IS 'Where role applies: company, department, or project';
COMMENT ON COLUMN user_roles.valid_until IS 'Optional expiration date for temporary access';

-- ===================================
-- 9. UPDATE PROJECTS TABLE
-- ===================================
ALTER TABLE projects
  ADD COLUMN company_id UUID REFERENCES companies(id) ON DELETE CASCADE;

CREATE INDEX idx_projects_company_id ON projects(company_id);

COMMENT ON COLUMN projects.company_id IS 'Company that owns this project';

-- ===================================
-- 10. PROJECT ACCESS TABLE
-- ===================================
CREATE TYPE access_level AS ENUM ('view', 'upload', 'edit', 'approve', 'admin');

CREATE TABLE project_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  grantee_type TEXT NOT NULL CHECK (grantee_type IN ('user', 'department')),
  grantee_id UUID NOT NULL,
  access_level access_level NOT NULL,
  granted_by UUID NOT NULL REFERENCES user_profiles(id),
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ,
  CHECK (expires_at IS NULL OR expires_at > granted_at),
  UNIQUE(project_id, grantee_type, grantee_id)
);

CREATE INDEX idx_project_access_project ON project_access(project_id);
CREATE INDEX idx_project_access_grantee ON project_access(grantee_type, grantee_id);
CREATE INDEX idx_project_access_expires ON project_access(expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX idx_project_access_level ON project_access(access_level);

COMMENT ON TABLE project_access IS 'Explicit access grants for projects';
COMMENT ON COLUMN project_access.grantee_type IS 'Grant to user or department';
COMMENT ON COLUMN project_access.access_level IS 'View, upload, edit, approve, or admin';

-- ===================================
-- 11. AUDIT LOGS TABLE
-- ===================================
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id UUID REFERENCES user_profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id UUID,
  resource_name TEXT,
  details JSONB,
  ip_address INET,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_company ON audit_logs(company_id);
CREATE INDEX idx_audit_logs_user ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_created ON audit_logs(created_at DESC);
CREATE INDEX idx_audit_logs_resource ON audit_logs(resource_type, resource_id);
CREATE INDEX idx_audit_logs_action ON audit_logs(action);

COMMENT ON TABLE audit_logs IS 'Immutable audit trail of all user actions';
COMMENT ON COLUMN audit_logs.user_id IS 'NULL for system-initiated actions';

-- ===================================
-- 12. USER INVITATIONS TABLE
-- ===================================
CREATE TABLE user_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  email TEXT NOT NULL CHECK (email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  user_group TEXT NOT NULL CHECK (user_group IN ('owner', 'consultant', 'designer', 'contractor', 'supplier')),
  invited_by UUID NOT NULL REFERENCES user_profiles(id),
  token TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, email)
);

CREATE INDEX idx_user_invitations_company ON user_invitations(company_id);
CREATE INDEX idx_user_invitations_token ON user_invitations(token);
CREATE INDEX idx_user_invitations_email ON user_invitations(email);
CREATE INDEX idx_user_invitations_expires ON user_invitations(expires_at);

COMMENT ON TABLE user_invitations IS 'Pending user invitations';
COMMENT ON COLUMN user_invitations.token IS 'Unique token for invitation link';

-- ===================================
-- HELPER FUNCTIONS
-- ===================================

-- Function to get user's company ID
CREATE OR REPLACE FUNCTION get_user_company_id(p_user_id UUID)
RETURNS UUID AS $$
BEGIN
  RETURN (
    SELECT company_id
    FROM user_profiles
    WHERE id = p_user_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

COMMENT ON FUNCTION get_user_company_id IS 'Returns the company_id for a given user';

-- Function to check if user has a specific permission
CREATE OR REPLACE FUNCTION has_permission(
  p_user_id UUID,
  p_permission_key TEXT,
  p_project_id UUID DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
  has_perm BOOLEAN;
BEGIN
  -- Check if user has permission via any role
  SELECT EXISTS (
    SELECT 1
    FROM user_roles ur
    JOIN role_permissions rp ON ur.role_id = rp.role_id
    JOIN permissions p ON rp.permission_id = p.id
    WHERE ur.user_id = p_user_id
      AND p.key = p_permission_key
      AND (ur.valid_until IS NULL OR ur.valid_until > now())
      AND (
        -- Company-level role
        ur.scope_type = 'company'
        OR
        -- Department-level role (if project specified, check department has access)
        (ur.scope_type = 'department' AND (
          p_project_id IS NULL OR
          EXISTS (
            SELECT 1 FROM project_access pa
            WHERE pa.project_id = p_project_id
              AND pa.grantee_type = 'department'
              AND pa.grantee_id = ur.scope_id
              AND (pa.expires_at IS NULL OR pa.expires_at > now())
          )
        ))
        OR
        -- Project-level role
        (ur.scope_type = 'project' AND ur.scope_id = p_project_id)
      )
  ) INTO has_perm;

  RETURN has_perm;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

COMMENT ON FUNCTION has_permission IS 'Checks if user has a specific permission';

-- Function to get user's effective project access level
CREATE OR REPLACE FUNCTION get_project_access_level(
  p_user_id UUID,
  p_project_id UUID
)
RETURNS access_level AS $$
DECLARE
  access access_level;
  direct_access access_level;
  dept_access access_level;
BEGIN
  -- Check if user is project owner
  IF EXISTS (
    SELECT 1 FROM projects
    WHERE id = p_project_id AND user_id = p_user_id
  ) THEN
    RETURN 'admin';
  END IF;

  -- Get direct user access grant
  SELECT pa.access_level INTO direct_access
  FROM project_access pa
  WHERE pa.project_id = p_project_id
    AND pa.grantee_type = 'user'
    AND pa.grantee_id = p_user_id
    AND (pa.expires_at IS NULL OR pa.expires_at > now());

  -- Get department access grant (highest level)
  SELECT MAX(pa.access_level)::access_level INTO dept_access
  FROM project_access pa
  JOIN user_departments ud ON pa.grantee_id = ud.department_id
  WHERE pa.project_id = p_project_id
    AND pa.grantee_type = 'department'
    AND ud.user_id = p_user_id
    AND (pa.expires_at IS NULL OR pa.expires_at > now());

  -- Return highest access level
  access := GREATEST(direct_access, dept_access);

  RETURN access;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

COMMENT ON FUNCTION get_project_access_level IS 'Returns the effective access level for a user on a project';

-- Function to get all effective permissions for a user
CREATE OR REPLACE FUNCTION get_effective_permissions(p_user_id UUID)
RETURNS TABLE(permission_key TEXT, scope_type TEXT, scope_id UUID) AS $$
BEGIN
  RETURN QUERY
  SELECT DISTINCT
    p.key AS permission_key,
    ur.scope_type,
    ur.scope_id
  FROM user_roles ur
  JOIN role_permissions rp ON ur.role_id = rp.role_id
  JOIN permissions p ON rp.permission_id = p.id
  WHERE ur.user_id = p_user_id
    AND (ur.valid_until IS NULL OR ur.valid_until > now());
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

COMMENT ON FUNCTION get_effective_permissions IS 'Returns all effective permissions for a user';

-- ===================================
-- TRIGGERS
-- ===================================

-- Updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply updated_at triggers
CREATE TRIGGER set_companies_updated_at
  BEFORE UPDATE ON companies
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER set_user_profiles_updated_at
  BEFORE UPDATE ON user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER set_departments_updated_at
  BEFORE UPDATE ON departments
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER set_roles_updated_at
  BEFORE UPDATE ON roles
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Prevent audit log modification
CREATE OR REPLACE FUNCTION prevent_audit_log_modification()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs are immutable';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER prevent_audit_update
  BEFORE UPDATE ON audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_log_modification();

CREATE TRIGGER prevent_audit_delete
  BEFORE DELETE ON audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_log_modification();

-- ===================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ===================================

-- Enable RLS on all tables
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_invitations ENABLE ROW LEVEL SECURITY;

-- ===================================
-- COMPANIES RLS POLICIES
-- ===================================
CREATE POLICY "Users can view their own company"
  ON companies FOR SELECT
  USING (
    id IN (
      SELECT company_id FROM user_profiles
      WHERE id = auth.uid()
    )
  );

CREATE POLICY "Company admins can update company"
  ON companies FOR UPDATE
  USING (
    id IN (
      SELECT company_id FROM user_profiles
      WHERE id = auth.uid()
    )
    AND has_permission(auth.uid(), 'manage_company')
  );

-- ===================================
-- USER PROFILES RLS POLICIES
-- ===================================
CREATE POLICY "Users can view profiles in their company"
  ON user_profiles FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM user_profiles
      WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can update their own profile"
  ON user_profiles FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND company_id = (SELECT company_id FROM user_profiles WHERE id = auth.uid()));

CREATE POLICY "Admins can manage company users"
  ON user_profiles FOR ALL
  USING (
    company_id IN (
      SELECT company_id FROM user_profiles
      WHERE id = auth.uid()
    )
    AND has_permission(auth.uid(), 'manage_users')
  );

-- ===================================
-- DEPARTMENTS RLS POLICIES
-- ===================================
CREATE POLICY "Users can view departments in their company"
  ON departments FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM user_profiles
      WHERE id = auth.uid()
    )
  );

CREATE POLICY "Admins can manage departments"
  ON departments FOR ALL
  USING (
    company_id IN (
      SELECT company_id FROM user_profiles
      WHERE id = auth.uid()
    )
    AND has_permission(auth.uid(), 'manage_departments')
  );

-- ===================================
-- USER DEPARTMENTS RLS POLICIES
-- ===================================
CREATE POLICY "Users can view user-department assignments in their company"
  ON user_departments FOR SELECT
  USING (
    user_id IN (
      SELECT id FROM user_profiles
      WHERE company_id = get_user_company_id(auth.uid())
    )
  );

CREATE POLICY "Admins can manage user-department assignments"
  ON user_departments FOR ALL
  USING (
    user_id IN (
      SELECT id FROM user_profiles
      WHERE company_id = get_user_company_id(auth.uid())
    )
    AND has_permission(auth.uid(), 'manage_users')
  );

-- ===================================
-- PERMISSIONS RLS POLICIES
-- ===================================
CREATE POLICY "All users can view permissions"
  ON permissions FOR SELECT
  USING (true);

-- ===================================
-- ROLES RLS POLICIES
-- ===================================
CREATE POLICY "Users can view roles in their company and system roles"
  ON roles FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM user_profiles
      WHERE id = auth.uid()
    )
    OR is_system = true
  );

CREATE POLICY "Admins can manage custom roles"
  ON roles FOR ALL
  USING (
    is_system = false
    AND company_id IN (
      SELECT company_id FROM user_profiles
      WHERE id = auth.uid()
    )
    AND has_permission(auth.uid(), 'manage_roles')
  );

-- ===================================
-- ROLE PERMISSIONS RLS POLICIES
-- ===================================
CREATE POLICY "Users can view role permissions for accessible roles"
  ON role_permissions FOR SELECT
  USING (
    role_id IN (
      SELECT id FROM roles
      WHERE company_id IN (
        SELECT company_id FROM user_profiles
        WHERE id = auth.uid()
      )
      OR is_system = true
    )
  );

CREATE POLICY "Admins can manage role permissions"
  ON role_permissions FOR ALL
  USING (
    role_id IN (
      SELECT id FROM roles
      WHERE is_system = false
        AND company_id = get_user_company_id(auth.uid())
    )
    AND has_permission(auth.uid(), 'manage_roles')
  );

-- ===================================
-- USER ROLES RLS POLICIES
-- ===================================
CREATE POLICY "Users can view role assignments in their company"
  ON user_roles FOR SELECT
  USING (
    user_id IN (
      SELECT id FROM user_profiles
      WHERE company_id = get_user_company_id(auth.uid())
    )
  );

CREATE POLICY "Admins can manage role assignments"
  ON user_roles FOR ALL
  USING (
    user_id IN (
      SELECT id FROM user_profiles
      WHERE company_id = get_user_company_id(auth.uid())
    )
    AND has_permission(auth.uid(), 'manage_roles')
  );

-- ===================================
-- PROJECTS RLS POLICIES (Enhanced)
-- ===================================

-- Drop existing project policies if they exist
DROP POLICY IF EXISTS "Users can view own projects" ON projects;
DROP POLICY IF EXISTS "Users can insert own projects" ON projects;
DROP POLICY IF EXISTS "Users can update own projects" ON projects;
DROP POLICY IF EXISTS "Users can delete own projects" ON projects;

CREATE POLICY "Users can view projects in their company with access"
  ON projects FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM user_profiles
      WHERE id = auth.uid()
    )
    AND (
      -- Owner can see
      user_id = auth.uid()
      OR
      -- Direct access grant
      id IN (
        SELECT project_id FROM project_access
        WHERE grantee_type = 'user'
          AND grantee_id = auth.uid()
          AND (expires_at IS NULL OR expires_at > now())
      )
      OR
      -- Department access grant
      id IN (
        SELECT pa.project_id
        FROM project_access pa
        JOIN user_departments ud ON pa.grantee_id = ud.department_id
        WHERE pa.grantee_type = 'department'
          AND ud.user_id = auth.uid()
          AND (pa.expires_at IS NULL OR pa.expires_at > now())
      )
      OR
      -- Company-wide role with view permission
      has_permission(auth.uid(), 'view_all_projects')
    )
  );

CREATE POLICY "Users can create projects in their company"
  ON projects FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM user_profiles
      WHERE id = auth.uid()
    )
    AND user_id = auth.uid()
    AND (has_permission(auth.uid(), 'create_project') OR true)
  );

CREATE POLICY "Users can update projects with edit access"
  ON projects FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM user_profiles
      WHERE id = auth.uid()
    )
    AND (
      user_id = auth.uid()
      OR
      get_project_access_level(auth.uid(), id) >= 'edit'
      OR
      has_permission(auth.uid(), 'edit_project')
    )
  );

CREATE POLICY "Users can delete projects with admin access"
  ON projects FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM user_profiles
      WHERE id = auth.uid()
    )
    AND (
      user_id = auth.uid()
      OR
      get_project_access_level(auth.uid(), id) = 'admin'
      OR
      has_permission(auth.uid(), 'delete_project')
    )
  );

-- ===================================
-- PROJECT ACCESS RLS POLICIES
-- ===================================
CREATE POLICY "Users can view project access for accessible projects"
  ON project_access FOR SELECT
  USING (
    project_id IN (
      SELECT id FROM projects
      -- Projects table already has RLS, so this implicitly filters
    )
  );

CREATE POLICY "Project admins can manage access"
  ON project_access FOR ALL
  USING (
    project_id IN (
      SELECT id FROM projects
      WHERE user_id = auth.uid()
        OR get_project_access_level(auth.uid(), id) = 'admin'
        OR has_permission(auth.uid(), 'manage_project_access')
    )
  );

-- ===================================
-- AUDIT LOGS RLS POLICIES
-- ===================================
CREATE POLICY "Users with audit permission can view logs"
  ON audit_logs FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM user_profiles
      WHERE id = auth.uid()
    )
    AND has_permission(auth.uid(), 'view_audit')
  );

CREATE POLICY "System can insert audit logs"
  ON audit_logs FOR INSERT
  WITH CHECK (true);

-- ===================================
-- USER INVITATIONS RLS POLICIES
-- ===================================
CREATE POLICY "Users can view invitations in their company"
  ON user_invitations FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM user_profiles
      WHERE id = auth.uid()
    )
  );

CREATE POLICY "Admins can manage invitations"
  ON user_invitations FOR ALL
  USING (
    company_id IN (
      SELECT company_id FROM user_profiles
      WHERE id = auth.uid()
    )
    AND has_permission(auth.uid(), 'manage_users')
  );

-- ===================================
-- SEED DATA: System Permissions
-- ===================================
INSERT INTO permissions (key, name, description, category) VALUES
-- Company permissions
('manage_company', 'Manage Company', 'Update company settings and configuration', 'company'),
('manage_users', 'Manage Users', 'Invite, edit, and deactivate users', 'user'),
('manage_departments', 'Manage Departments', 'Create and modify departments', 'company'),
('manage_roles', 'Manage Roles', 'Create and assign custom roles', 'role'),
('view_audit', 'View Audit Logs', 'Access audit trail and compliance reports', 'audit'),

-- Project permissions
('view_all_projects', 'View All Projects', 'View all company projects regardless of access grants', 'project'),
('create_project', 'Create Project', 'Create new projects', 'project'),
('edit_project', 'Edit Project', 'Edit project details and settings', 'project'),
('delete_project', 'Delete Project', 'Delete projects', 'project'),
('manage_project_access', 'Manage Project Access', 'Grant and revoke project access', 'project'),

-- Document permissions (for future)
('upload_document', 'Upload Document', 'Upload documents to projects', 'document'),
('edit_document', 'Edit Document', 'Edit document metadata', 'document'),
('approve_document', 'Approve Document', 'Approve documents for final review', 'document'),
('delete_document', 'Delete Document', 'Delete documents', 'document'),
('download_document', 'Download Document', 'Download document files', 'document'),

-- Comment permissions (for future)
('comment', 'Comment', 'Add comments to documents and projects', 'document');

-- ===================================
-- SEED DATA: System Roles
-- ===================================
INSERT INTO roles (name, description, is_system) VALUES
('Company Admin', 'Full administrative access to company', true),
('Project Manager', 'Manage projects and team collaboration', true),
('Team Member', 'Basic project access', true),
('Viewer', 'Read-only access', true);

-- ===================================
-- SEED DATA: Role Permissions
-- ===================================
WITH role_permission_mappings AS (
  SELECT
    r.id AS role_id,
    p.id AS permission_id
  FROM roles r
  CROSS JOIN permissions p
  WHERE
    -- Company Admin: All permissions
    (r.name = 'Company Admin') OR

    -- Project Manager: All project and document permissions
    (r.name = 'Project Manager' AND p.category IN ('project', 'document')) OR

    -- Team Member: Create projects, upload, edit, comment
    (r.name = 'Team Member' AND p.key IN ('create_project', 'upload_document', 'edit_document', 'comment', 'download_document')) OR

    -- Viewer: Only view and download
    (r.name = 'Viewer' AND p.key IN ('download_document'))
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT role_id, permission_id FROM role_permission_mappings;

COMMIT;
