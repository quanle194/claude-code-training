# ADR-002: User, Organization & Security System Architecture

**Status**: Proposed
**Date**: 2026-01-20
**Deciders**: Development Team

## Summary

This ADR documents the architectural decisions for implementing a comprehensive multi-tenant user, organization, and security system in KPOINT. Key decisions include: company-based multi-tenancy with department hierarchy, three-level role-based access control (RBAC), granular project-level permissions, immutable audit logging, and comprehensive Row-Level Security (RLS) policies across all tables. The system transitions from single-user project ownership to a full organizational access control model while maintaining backward compatibility.

**Key Architectural Pillars**:
1. **Company-centric multi-tenancy** with department hierarchy
2. **Three-level RBAC** (Company, Department, Project)
3. **Granular permission system** with inheritance resolution
4. **Immutable audit trail** for compliance
5. **Zero-trust security** with RLS on all tables
6. **Backward-compatible migration** from single-user model

---

## Context

KPOINT has implemented a basic project management feature where each project is owned by a single user (`projects.user_id`). As the product evolves from a single-user tool to a collaborative SaaS platform, we need to introduce:

### Business Requirements

1. **Multi-Tenant Organization Structure**
   - Companies with multiple users
   - Department hierarchies (e.g., Engineering > Frontend Team)
   - User classification by role (Owner, Consultant, Designer, Contractor, Supplier)

2. **Collaborative Project Access**
   - Projects owned by companies, not just individual users
   - Shared access with granular permissions (View, Upload, Edit, Approve, Admin)
   - Department-level and individual-level access grants

3. **Role-Based Access Control**
   - Company-wide roles (e.g., Company Admin manages all company data)
   - Department-level roles (e.g., Engineering Manager manages engineering projects)
   - Project-specific roles (e.g., Contractor has view access to specific project)

4. **Audit Trail & Compliance**
   - Track all user actions on projects and documents
   - Immutable logs for regulatory compliance
   - Export capabilities for audits

5. **Security & Isolation**
   - Complete data isolation between companies
   - Zero-trust permission model
   - Database-enforced security policies

### Technical Constraints

- Existing codebase: Next.js 16 App Router, Supabase, TypeScript strict mode
- Current schema: `projects` table with `user_id` foreign key
- Backward compatibility: Existing single-user projects must continue to work
- Performance: Must handle hundreds of users per company, thousands of projects
- Supabase RLS: Must work within PostgreSQL RLS limitations

### Challenges to Solve

1. **Complex Permission Resolution**: User may have access via company role, department membership, and direct project grants simultaneously
2. **Performance**: Permission checks must be fast (< 50ms) even with complex hierarchies
3. **Audit Volume**: Audit logs will grow unbounded; need efficient querying and retention strategy
4. **Migration Complexity**: Safely migrate existing projects from user-owned to company-owned model
5. **Developer Experience**: Security must not compromise DX; clear patterns for common operations

---

## Decision Drivers

1. **Security First**: Data isolation and access control are non-negotiable
2. **Regulatory Compliance**: Audit trails required for industry regulations
3. **Scalability**: Architecture must scale to 1000+ users per company
4. **Maintainability**: Clear separation of concerns, testable components
5. **Performance**: Permission checks cannot add significant latency
6. **User Experience**: Flexible sharing without compromising security
7. **Developer Experience**: Patterns should be intuitive and hard to misuse
8. **Backward Compatibility**: Existing projects must work without data loss

---

## Architectural Decisions

### Decision 1: Company-Based Multi-Tenancy Model

**Decision**: Implement company-based multi-tenancy where all user data (projects, users, departments) is scoped to a single company.

**Implementation**:

```sql
-- Companies table
CREATE TABLE companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  domain TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  settings JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- User profiles linking auth.users to companies
CREATE TABLE user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  user_group TEXT NOT NULL CHECK (user_group IN ('owner', 'consultant', 'designer', 'contractor', 'supplier')),
  job_title TEXT,
  phone TEXT,
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, email)
);

-- Update projects table to include company_id
ALTER TABLE projects
  ADD COLUMN company_id UUID REFERENCES companies(id) ON DELETE CASCADE;

CREATE INDEX idx_projects_company_id ON projects(company_id);
```

**Rationale**:
- **Clear tenant boundaries**: Every record belongs to exactly one company
- **Data isolation**: RLS policies can efficiently filter by company_id
- **Simplified queries**: Application code doesn't need to manually filter by company
- **Future-proof**: Supports future multi-company user access if needed (user_profiles becomes a junction table)
- **Cascade deletion**: Deleting a company cleanly removes all associated data
- **Audit compliance**: company_id in all tables enables comprehensive audit trails

**Trade-offs**:
- **Schema complexity**: Adds company_id to many tables
- **Migration effort**: Existing projects need company_id populated
- **No multi-company users (initially)**: User can belong to only one company in MVP
- **Cross-company collaboration impossible**: Two companies cannot share projects directly

### Decision 2: Department Hierarchy with Self-Referencing Structure

**Decision**: Use a self-referencing table for departments to support arbitrary nesting depth.

**Implementation**:

```sql
CREATE TABLE departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  parent_department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
  head_user_id UUID REFERENCES user_profiles(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, name)
);

CREATE INDEX idx_departments_company_id ON departments(company_id);
CREATE INDEX idx_departments_parent ON departments(parent_department_id);

-- User-department membership (many-to-many)
CREATE TABLE user_departments (
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, department_id)
);

CREATE INDEX idx_user_departments_user ON user_departments(user_id);
CREATE INDEX idx_user_departments_dept ON user_departments(department_id);
```

**Rationale**:
- **Flexibility**: Supports flat structures (no hierarchy) and deep hierarchies (5+ levels)
- **Standard pattern**: Self-referencing foreign key is well-understood PostgreSQL pattern
- **Future-proof**: Can add recursive queries (WITH RECURSIVE) for permission inheritance if needed
- **Department head**: Optional head_user_id enables organizational chart features
- **Many-to-many membership**: Users can belong to multiple departments (e.g., Frontend + Design)

**Trade-offs**:
- **Circular references possible**: Application must validate parent_department_id to prevent loops
- **Recursive queries expensive**: Deep hierarchies require CTEs which can be slow
- **No built-in hierarchy validation**: Database constraints can't prevent circular structures
- **Deletion complexity**: Deleting parent department requires handling children (SET NULL used)

**Alternative Considered**: Materialized path (store full path as `/eng/frontend/team-a/`) or closure table. Rejected because:
- Materialized path requires path updates on structure changes
- Closure table adds significant complexity for MVP
- Self-referencing FK is simplest and most flexible for initial implementation

### Decision 3: Three-Level RBAC System

**Decision**: Implement role assignments at three distinct scopes: Company, Department, and Project.

**Implementation**:

```sql
-- Role definitions
CREATE TABLE roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  is_system BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, name),
  CHECK (
    (is_system = true AND company_id IS NULL) OR
    (is_system = false AND company_id IS NOT NULL)
  )
);

-- Permission definitions
CREATE TABLE permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Role-permission mapping
CREATE TABLE role_permissions (
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

-- User role assignments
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
  UNIQUE(user_id, role_id, scope_type, scope_id)
);

CREATE INDEX idx_user_roles_user ON user_roles(user_id);
CREATE INDEX idx_user_roles_scope ON user_roles(scope_type, scope_id);
```

**Rationale**:
- **Granular control**: Assign different roles at different scopes (e.g., Admin at company level, Viewer at project level)
- **Permission inheritance**: Company-level roles apply to all projects; department roles to department's projects
- **Temporal access**: valid_from/valid_until support time-limited access (e.g., contractors)
- **System roles**: Predefined roles (Company Admin, Project Manager) vs custom company roles
- **Flexible mapping**: Any role can be assigned at any scope (no role duplication needed)

**Permission Resolution Algorithm**:
```typescript
// Pseudo-code for permission check
const hasPermission = (userId: string, permissionKey: string, projectId?: string) => {
  // 1. Check company-level roles
  const companyRoles = getUserRoles(userId, 'company');
  if (companyRoles.some(role => role.permissions.includes(permissionKey))) {
    return true;
  }

  // 2. Check department-level roles (if user is in any department with access to project)
  if (projectId) {
    const userDepartments = getUserDepartments(userId);
    const deptRoles = getUserRoles(userId, 'department', userDepartments);
    if (deptRoles.some(role => role.permissions.includes(permissionKey))) {
      return true;
    }
  }

  // 3. Check project-level roles
  if (projectId) {
    const projectRoles = getUserRoles(userId, 'project', projectId);
    if (projectRoles.some(role => role.permissions.includes(permissionKey))) {
      return true;
    }
  }

  return false;
};
```

**Trade-offs**:
- **Complex queries**: Permission checks require joins across 5+ tables
- **Performance concerns**: Caching required for frequently-checked permissions
- **Debugging difficulty**: Hard to trace why user has/doesn't have permission
- **Temporal validation**: Must filter by valid_from/valid_until on every check

**Alternative Considered**: Single-level roles with permission inheritance via role hierarchy. Rejected because:
- Doesn't support different roles at different scopes (e.g., Admin on Project A, Viewer on Project B)
- Role hierarchies are complex to model and maintain
- Three-level scoping is more intuitive for users

### Decision 4: Project Access Control with Hierarchical Levels

**Decision**: Implement project-level access grants with five hierarchical permission levels.

**Implementation**:

```sql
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
  UNIQUE(project_id, grantee_type, grantee_id)
);

CREATE INDEX idx_project_access_project ON project_access(project_id);
CREATE INDEX idx_project_access_grantee ON project_access(grantee_type, grantee_id);

-- Project access level hierarchy (highest to lowest):
-- admin > approve > edit > upload > view
```

**Access Level Capabilities**:
- **view**: Read-only access to project and documents
- **upload**: View + upload new documents
- **edit**: Upload + edit existing documents and metadata
- **approve**: Edit + approve documents for final review
- **admin**: Approve + manage project settings, grants, delete project

**Effective Access Calculation**:
```typescript
const getProjectAccessLevel = async (userId: string, projectId: string) => {
  // 1. Owner has admin access
  const project = await getProject(projectId);
  if (project.user_id === userId) {
    return 'admin';
  }

  // 2. Direct user grant
  const userGrant = await getProjectAccess(projectId, 'user', userId);

  // 3. Department grants (take highest)
  const userDepartments = await getUserDepartments(userId);
  const deptGrants = await getProjectAccessForDepartments(projectId, userDepartments);

  // 4. Role-based grants (company and department level roles with project permissions)
  const roleBasedAccess = await getRoleBasedProjectAccess(userId, projectId);

  // Return highest access level from all sources
  return max(userGrant, ...deptGrants, roleBasedAccess);
};
```

**Rationale**:
- **Hierarchical permissions**: Higher levels include all lower level capabilities
- **Multiple grant sources**: Combines direct grants, department grants, and role-based access
- **Time-limited access**: expires_at supports temporary collaboration
- **Audit trail**: granted_by and granted_at track who gave access and when
- **Flexible grantees**: Can grant to individual users or entire departments

**Trade-offs**:
- **Complex access resolution**: Must check 4+ sources to determine effective access
- **Permission changes aren't instant**: Cached permissions may be stale
- **Conflicting grants**: User might have different levels from different sources (we take highest)
- **Department membership changes**: User leaving department doesn't revoke project access immediately

**Alternative Considered**: Single project_members table with just user_id and access_level. Rejected because:
- Doesn't support department-level grants
- Harder to implement time-limited access
- No audit trail of who granted access

### Decision 5: Immutable Audit Log System

**Decision**: Implement append-only audit logs with database triggers to prevent modification.

**Implementation**:

```sql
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

-- Prevent modifications to audit logs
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
```

**Audit Actions to Log**:
```typescript
// lib/constants/audit-actions.ts
export const AUDIT_ACTIONS = {
  // User actions
  USER_LOGIN: 'user.login',
  USER_LOGOUT: 'user.logout',
  USER_CREATE: 'user.create',
  USER_UPDATE: 'user.update',
  USER_DEACTIVATE: 'user.deactivate',
  USER_INVITE: 'user.invite',

  // Project actions
  PROJECT_CREATE: 'project.create',
  PROJECT_UPDATE: 'project.update',
  PROJECT_DELETE: 'project.delete',
  PROJECT_ACCESS_GRANT: 'project.access.grant',
  PROJECT_ACCESS_REVOKE: 'project.access.revoke',

  // Document actions
  DOCUMENT_UPLOAD: 'document.upload',
  DOCUMENT_UPDATE: 'document.update',
  DOCUMENT_DELETE: 'document.delete',
  DOCUMENT_DOWNLOAD: 'document.download',
  DOCUMENT_APPROVE: 'document.approve',

  // Role actions
  ROLE_CREATE: 'role.create',
  ROLE_UPDATE: 'role.update',
  ROLE_DELETE: 'role.delete',
  ROLE_ASSIGN: 'role.assign',
  ROLE_REVOKE: 'role.revoke',

  // Company actions
  COMPANY_UPDATE: 'company.update',
  DEPARTMENT_CREATE: 'department.create',
  DEPARTMENT_UPDATE: 'department.update',
  DEPARTMENT_DELETE: 'department.delete',
} as const;
```

**Audit Service Implementation**:
```typescript
// lib/services/audit-service.ts
'use server';

import { createClient } from '@/lib/supabase/server';
import { headers } from 'next/headers';

export const logAudit = async (
  userId: string | null,
  companyId: string,
  data: {
    action: string;
    resourceType: string;
    resourceId?: string;
    resourceName?: string;
    details?: Record<string, unknown>;
  }
) => {
  const supabase = await createClient();
  const headersList = await headers();

  const ipAddress = headersList.get('x-forwarded-for') ||
                    headersList.get('x-real-ip') ||
                    'unknown';
  const userAgent = headersList.get('user-agent') || 'unknown';

  await supabase.from('audit_logs').insert({
    company_id: companyId,
    user_id: userId,
    action: data.action,
    resource_type: data.resourceType,
    resource_id: data.resourceId,
    resource_name: data.resourceName,
    details: data.details,
    ip_address: ipAddress,
    user_agent: userAgent,
  });
};
```

**Rationale**:
- **Immutability**: Triggers prevent UPDATE/DELETE at database level (even service role can't bypass)
- **Comprehensive context**: Captures who, what, when, where (IP), and how (user agent)
- **Efficient queries**: Indexes on common query patterns (user, date, resource)
- **Compliance ready**: Meets requirements for SOC2, HIPAA, GDPR audit trails
- **System actions**: Allows user_id = NULL for automated/system-initiated actions
- **JSONB details**: Flexible schema for action-specific metadata

**Trade-offs**:
- **Unbounded growth**: Table will grow indefinitely; requires retention policy
- **Write overhead**: Every action writes to audit_logs table
- **No corrections**: Impossible to fix incorrect audit entries (must create correction entry)
- **Query performance**: Large tables require careful index management and partitioning

**Alternative Considered**: External audit service (e.g., separate microservice, third-party SaaS). Rejected because:
- Adds complexity and network latency
- Increases failure points (audit service down = app blocked?)
- Harder to query alongside application data
- Database-level audit is simpler and more reliable for MVP

### Decision 6: Comprehensive RLS Policies for All Tables

**Decision**: Enable RLS on all tables and create policies enforcing company-level isolation and permission checks.

**Implementation**:

```sql
-- ===================================
-- COMPANIES RLS
-- ===================================
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;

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
    AND EXISTS (
      SELECT 1 FROM user_roles ur
      JOIN role_permissions rp ON ur.role_id = rp.role_id
      JOIN permissions p ON rp.permission_id = p.id
      WHERE ur.user_id = auth.uid()
        AND p.key = 'manage_company'
        AND ur.scope_type = 'company'
        AND (ur.valid_until IS NULL OR ur.valid_until > now())
    )
  );

-- ===================================
-- USER PROFILES RLS
-- ===================================
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view profiles in their company"
  ON user_profiles FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM user_profiles
      WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can view their own profile"
  ON user_profiles FOR SELECT
  USING (id = auth.uid());

CREATE POLICY "Users can update their own profile"
  ON user_profiles FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

CREATE POLICY "Admins can manage company users"
  ON user_profiles FOR ALL
  USING (
    company_id IN (
      SELECT company_id FROM user_profiles
      WHERE id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM user_roles ur
      JOIN role_permissions rp ON ur.role_id = rp.role_id
      JOIN permissions p ON rp.permission_id = p.id
      WHERE ur.user_id = auth.uid()
        AND p.key = 'manage_users'
        AND ur.scope_type = 'company'
        AND (ur.valid_until IS NULL OR ur.valid_until > now())
    )
  );

-- ===================================
-- PROJECTS RLS (Enhanced)
-- ===================================
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own projects" ON projects;
DROP POLICY IF EXISTS "Users can insert own projects" ON projects;
DROP POLICY IF EXISTS "Users can update own projects" ON projects;
DROP POLICY IF EXISTS "Users can delete own projects" ON projects;

CREATE POLICY "Users can view projects in their company"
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
      EXISTS (
        SELECT 1 FROM user_roles ur
        JOIN role_permissions rp ON ur.role_id = rp.role_id
        JOIN permissions p ON rp.permission_id = p.id
        WHERE ur.user_id = auth.uid()
          AND p.key = 'view_all_projects'
          AND ur.scope_type = 'company'
          AND (ur.valid_until IS NULL OR ur.valid_until > now())
      )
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
      id IN (
        SELECT project_id FROM project_access
        WHERE grantee_type = 'user'
          AND grantee_id = auth.uid()
          AND access_level IN ('edit', 'approve', 'admin')
          AND (expires_at IS NULL OR expires_at > now())
      )
      OR
      id IN (
        SELECT pa.project_id
        FROM project_access pa
        JOIN user_departments ud ON pa.grantee_id = ud.department_id
        WHERE pa.grantee_type = 'department'
          AND ud.user_id = auth.uid()
          AND pa.access_level IN ('edit', 'approve', 'admin')
          AND (pa.expires_at IS NULL OR pa.expires_at > now())
      )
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
      id IN (
        SELECT project_id FROM project_access
        WHERE grantee_type = 'user'
          AND grantee_id = auth.uid()
          AND access_level = 'admin'
          AND (expires_at IS NULL OR expires_at > now())
      )
    )
  );

-- ===================================
-- DEPARTMENTS RLS
-- ===================================
ALTER TABLE departments ENABLE ROW LEVEL SECURITY;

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
    AND EXISTS (
      SELECT 1 FROM user_roles ur
      JOIN role_permissions rp ON ur.role_id = rp.role_id
      JOIN permissions p ON rp.permission_id = p.id
      WHERE ur.user_id = auth.uid()
        AND p.key = 'manage_departments'
        AND ur.scope_type = 'company'
        AND (ur.valid_until IS NULL OR ur.valid_until > now())
    )
  );

-- ===================================
-- AUDIT LOGS RLS
-- ===================================
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users with audit permission can view logs"
  ON audit_logs FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM user_profiles
      WHERE id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM user_roles ur
      JOIN role_permissions rp ON ur.role_id = rp.role_id
      JOIN permissions p ON rp.permission_id = p.id
      WHERE ur.user_id = auth.uid()
        AND p.key = 'view_audit'
        AND ur.scope_type = 'company'
        AND (ur.valid_until IS NULL OR ur.valid_until > now())
    )
  );

CREATE POLICY "System can insert audit logs"
  ON audit_logs FOR INSERT
  WITH CHECK (true);

-- ===================================
-- ROLES RLS
-- ===================================
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view roles in their company"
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
    AND EXISTS (
      SELECT 1 FROM user_roles ur
      JOIN role_permissions rp ON ur.role_id = rp.role_id
      JOIN permissions p ON rp.permission_id = p.id
      WHERE ur.user_id = auth.uid()
        AND p.key = 'manage_roles'
        AND ur.scope_type = 'company'
        AND (ur.valid_until IS NULL OR ur.valid_until > now())
    )
  );

-- ===================================
-- PROJECT ACCESS RLS
-- ===================================
ALTER TABLE project_access ENABLE ROW LEVEL SECURITY;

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
        OR id IN (
          SELECT project_id FROM project_access
          WHERE grantee_type = 'user'
            AND grantee_id = auth.uid()
            AND access_level = 'admin'
        )
    )
  );
```

**Rationale**:
- **Defense in depth**: Even if application has bugs, database prevents unauthorized access
- **Company isolation**: All queries automatically filter to user's company
- **Permission enforcement**: Complex permission logic in RLS policies, not application code
- **Zero-trust**: Application cannot bypass security even with compromised code
- **Audit integrity**: Only INSERT allowed on audit_logs, preventing tampering
- **System roles**: Special handling for predefined roles (visible to all companies)

**Trade-offs**:
- **Complex policies**: RLS policies are harder to debug than application code
- **Performance overhead**: Every query checks RLS policies (mitigated by indexes)
- **Testing difficulty**: Requires database tests with different user sessions
- **Policy updates**: Changing policies requires migration, can't be done via app code
- **Limited expressiveness**: Some complex permission checks still need application validation

**Alternative Considered**: Application-level permission checks in Server Actions. Rejected because:
- Single layer of security (if app is compromised, database is exposed)
- Must remember to check permissions in every action
- Inconsistent enforcement (different developers implement differently)
- RLS is PostgreSQL's battle-tested security model

### Decision 7: Backward-Compatible Migration Strategy

**Decision**: Migrate existing single-user projects to company-owned model using automatic company creation during onboarding.

**Migration Approach**:

**Phase 1: Schema Migration (Backward Compatible)**
```sql
-- Add company_id to projects (nullable initially)
ALTER TABLE projects
  ADD COLUMN company_id UUID REFERENCES companies(id) ON DELETE CASCADE;

-- Create index but don't enforce NOT NULL yet
CREATE INDEX idx_projects_company_id ON projects(company_id);

-- Existing projects can still be accessed via user_id
-- New projects require company_id
```

**Phase 2: Data Migration (Zero Downtime)**
```sql
-- For each existing user without a company:
-- 1. Create a company (auto-generated from user email domain)
-- 2. Create user_profile linking user to company
-- 3. Update user's projects to reference new company

DO $$
DECLARE
  user_record RECORD;
  new_company_id UUID;
BEGIN
  FOR user_record IN
    SELECT DISTINCT u.id, u.email
    FROM auth.users u
    LEFT JOIN user_profiles up ON u.id = up.id
    WHERE up.id IS NULL
  LOOP
    -- Create company for user (using email domain or user ID)
    INSERT INTO companies (name, slug)
    VALUES (
      SPLIT_PART(user_record.email, '@', 1) || '''s Company',
      'company-' || user_record.id::TEXT
    )
    RETURNING id INTO new_company_id;

    -- Create user profile
    INSERT INTO user_profiles (
      id,
      company_id,
      email,
      first_name,
      last_name,
      user_group
    )
    VALUES (
      user_record.id,
      new_company_id,
      user_record.email,
      SPLIT_PART(user_record.email, '@', 1),
      '',
      'owner'
    );

    -- Update user's projects to reference company
    UPDATE projects
    SET company_id = new_company_id
    WHERE user_id = user_record.id
      AND company_id IS NULL;

  END LOOP;
END $$;

-- After migration, enforce NOT NULL
ALTER TABLE projects
  ALTER COLUMN company_id SET NOT NULL;
```

**Phase 3: Application Code Migration**
```typescript
// Before: User-scoped projects
const getProjects = async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data } = await supabase
    .from('projects')
    .select('*')
    .eq('user_id', user.id); // Old way

  return data;
};

// After: Company-scoped projects with access control
const getProjects = async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  // Get user's company
  const { data: profile } = await supabase
    .from('user_profiles')
    .select('company_id')
    .eq('id', user.id)
    .single();

  // RLS automatically filters to accessible projects
  const { data } = await supabase
    .from('projects')
    .select('*')
    .eq('company_id', profile.company_id); // New way

  return data;
};
```

**Phase 4: Onboarding Flow Update**
```typescript
// On first sign-up, create company automatically
export const completeOnboarding = async (formData: FormData) => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  // Create company
  const { data: company } = await supabase
    .from('companies')
    .insert({
      name: formData.get('company_name'),
      slug: formData.get('company_slug'),
    })
    .select()
    .single();

  // Create user profile
  await supabase
    .from('user_profiles')
    .insert({
      id: user.id,
      company_id: company.id,
      email: user.email,
      first_name: formData.get('first_name'),
      last_name: formData.get('last_name'),
      user_group: 'owner',
    });

  // Assign Company Admin role
  const { data: adminRole } = await supabase
    .from('roles')
    .select('id')
    .eq('is_system', true)
    .eq('name', 'Company Admin')
    .single();

  await supabase
    .from('user_roles')
    .insert({
      user_id: user.id,
      role_id: adminRole.id,
      scope_type: 'company',
    });
};
```

**Rationale**:
- **Zero downtime**: Migration happens without taking app offline
- **Graceful upgrade**: Existing users automatically get companies on next login
- **Data preservation**: All existing projects maintained with original user_id
- **Backward compatible RLS**: Old policies work during transition
- **Auto-generated companies**: No manual data entry required
- **Progressive migration**: Can roll out in phases

**Trade-offs**:
- **Auto-generated company names**: May not match actual company names (fixable by user)
- **Single-user companies initially**: Most companies will start with one user
- **Data migration complexity**: Requires careful testing and rollback plan
- **Temporary dual-path code**: Application must support both old and new patterns during migration

**Alternative Considered**: Hard cutover migration (shut down app, migrate all data, restart). Rejected because:
- Downtime unacceptable for production SaaS
- Higher risk (no rollback if migration fails)
- All users affected simultaneously

---

## Consequences

### Positive Consequences

1. **Enterprise-Ready Multi-Tenancy**
   - Complete data isolation between companies
   - Supports organizational hierarchies (departments, teams)
   - Scalable to thousands of users per company

2. **Granular Access Control**
   - Fine-grained permissions (View, Upload, Edit, Approve, Admin)
   - Multiple access sources (direct, department, role-based)
   - Time-limited access for temporary collaborators

3. **Audit Trail & Compliance**
   - Immutable audit logs for all actions
   - Tracks who did what, when, and from where
   - Meets SOC2, HIPAA, GDPR requirements

4. **Security in Depth**
   - Database-enforced RLS on all tables
   - Zero-trust architecture
   - No client-side permission bypass possible

5. **Flexible Permission Model**
   - Company-wide, department-specific, and project-specific roles
   - Custom roles per company
   - Permission inheritance with clear resolution rules

6. **Backward Compatibility**
   - Existing projects continue to work
   - Seamless migration path
   - No user data loss

7. **Developer Experience**
   - Clear permission patterns (checkPermission utility)
   - Type-safe role and permission definitions
   - Audit logging integrated into Server Actions

### Negative Consequences

1. **Increased Complexity**
   - 10+ new tables vs simple user_id foreign key
   - Complex permission resolution logic
   - Harder to debug permission issues
   - **Mitigation**: Comprehensive documentation, permission debugging tools

2. **Performance Concerns**
   - Permission checks require 5+ table joins
   - RLS policies add query overhead
   - Audit logs add write overhead to every action
   - **Mitigation**: Aggressive caching, database indexes, query optimization

3. **Migration Effort**
   - Significant development time (14 weeks estimated)
   - Data migration risk
   - Testing complexity
   - **Mitigation**: Phased rollout, comprehensive testing, rollback plan

4. **Operational Overhead**
   - Audit log table grows unbounded
   - Requires monitoring and retention policies
   - More complex backup/restore procedures
   - **Mitigation**: Log archival strategy, table partitioning, automated cleanup

5. **Learning Curve**
   - Team must understand multi-tenancy patterns
   - RLS policy debugging is harder than app code
   - Permission resolution requires deep system knowledge
   - **Mitigation**: Training sessions, comprehensive ADR, runbooks

6. **Testing Burden**
   - Must test with multiple companies, users, roles
   - RLS policies require database-level tests
   - Complex edge cases (circular departments, permission conflicts)
   - **Mitigation**: Automated test suite, CI/CD integration, test data generators

7. **Audit Log Query Performance**
   - Large audit_logs table (1M+ rows) queries can be slow
   - Pagination required for all queries
   - Export operations resource-intensive
   - **Mitigation**: Date range filters required, background export jobs, table partitioning

### Neutral Consequences

1. **Single Company Per User (Initially)**
   - User can only belong to one company in MVP
   - Multi-company support requires schema changes
   - **Note**: Acceptable for MVP; can extend later if needed

2. **System Role Management**
   - System roles (Company Admin, etc.) defined in migrations
   - Cannot be modified via UI
   - **Note**: Ensures consistency; custom roles provide flexibility

3. **Permission Caching Strategy**
   - Must implement caching to avoid query overhead
   - Cache invalidation adds complexity
   - **Note**: Standard pattern; well-understood solutions exist

---

## Alternatives Considered

### Alternative 1: Simpler Two-Level Access (Owner + Collaborators)

**Description**: Projects have an owner, and additional users can be added as "collaborators" with a single permission level (edit).

**Pros**:
- Much simpler schema (just project_collaborators table)
- Easier to understand and implement
- Faster permission checks
- Lower learning curve

**Cons**:
- No company structure (can't manage users centrally)
- No department-level sharing
- No granular permissions (can't have view-only or approve-only)
- No time-limited access
- Doesn't support enterprise use cases

**Reason for Rejection**: Too simplistic for target market (construction industry with complex organizational structures). Lacks features required for compliance and enterprise adoption.

### Alternative 2: Attribute-Based Access Control (ABAC)

**Description**: Use attributes (user.department, project.type, time.current) with policy rules to determine access.

**Pros**:
- Extremely flexible (can model any permission rule)
- Centralized policy management
- Fine-grained control over any attribute

**Cons**:
- Complex to implement (need policy engine)
- Difficult to debug ("why doesn't user X have access?")
- Performance concerns (policy evaluation on every request)
- Overkill for current requirements
- Harder for non-technical admins to understand

**Reason for Rejection**: ABAC is more powerful than needed and significantly more complex. RBAC with three-level scoping provides sufficient flexibility while remaining understandable.

### Alternative 3: External Permission Service (e.g., AuthZ, Oso, Permit.io)

**Description**: Use a third-party authorization service instead of database-level RLS.

**Pros**:
- Offloads complexity to specialized service
- Better tooling for policy management
- Centralized audit across multiple apps
- Often includes SDKs and admin UIs

**Cons**:
- External dependency (service outage = app down)
- Network latency on every permission check
- Additional cost (per-user pricing)
- Vendor lock-in
- Data leaves infrastructure (potential compliance issue)

**Reason for Rejection**: Adds external dependency and latency. For MVP, keeping permissions in database provides better performance and simpler architecture. Can reconsider if permission logic becomes unmanageable.

### Alternative 4: Role Hierarchy Instead of Three-Level Scoping

**Description**: Roles inherit from other roles (e.g., Admin inherits from Editor inherits from Viewer).

**Pros**:
- Single role assignment per user (simpler model)
- Clear hierarchy (easy to visualize)
- Industry-standard pattern

**Cons**:
- Can't have different roles in different contexts (Admin on Project A, Viewer on Project B)
- Hierarchy becomes complex with many roles
- Changing hierarchy affects all users
- Doesn't map well to organizational structure

**Reason for Rejection**: Role hierarchy doesn't support context-specific permissions. Three-level scoping (company/department/project) better matches real-world organizational needs.

### Alternative 5: No Audit Logging (Add Later If Needed)

**Description**: Skip audit logging in MVP, add later if compliance requires it.

**Pros**:
- Simpler implementation
- Better performance (no audit writes)
- Faster MVP delivery

**Cons**:
- Impossible to retroactively create audit trail
- Compliance issues if needed later
- No visibility into user actions
- Harder to debug permission issues

**Reason for Rejection**: Audit logging is foundational for enterprise SaaS. Adding it later means no historical data. Better to include from start, even if basic.

### Alternative 6: Application-Level Multi-Tenancy (Shared Schema)

**Description**: Single set of tables with company_id column, no RLS, application enforces filtering.

**Pros**:
- Simpler database schema (no RLS policies)
- Easier to debug (no hidden filtering)
- More familiar to developers

**Cons**:
- Single layer of security (no defense in depth)
- Easy to forget company_id filter (security vulnerability)
- No database-level isolation
- Must trust application code completely

**Reason for Rejection**: RLS provides essential defense in depth. Application-level filtering is error-prone and doesn't meet security requirements for handling sensitive construction project data.

---

## Implementation Notes

### Development Timeline (14 Weeks)

**Weeks 1-2: Database Foundation**
- Create all new tables (companies, user_profiles, departments, etc.)
- Implement RLS policies
- Write and test migration scripts
- Set up audit logging infrastructure

**Weeks 3-4: User & Organization Management**
- User invitation system
- Company settings page
- Department CRUD operations
- User profile management

**Weeks 5-6: Role & Permission Management**
- Role creation and assignment UI
- Permission management interface
- checkPermission utility implementation
- Role-based access testing

**Weeks 7-8: Project Access Control**
- Project access grant/revoke UI
- Department-level sharing
- Access level enforcement
- Permission resolution optimization

**Weeks 9-10: Audit & Compliance**
- Audit log viewer
- Filtering and search
- Export functionality
- Retention policy implementation

**Weeks 11-12: Data Migration & Deployment**
- Run migration on staging
- Test backward compatibility
- Onboarding flow updates
- Production migration

**Weeks 13-14: Performance & Polish**
- Query optimization
- Permission caching
- Load testing
- Documentation and training

### Critical Path Items

1. **Database Migration Script Testing**: Must be bulletproof (test on production copy)
2. **RLS Policy Validation**: Must verify no permission bypass possible
3. **Performance Benchmarking**: Permission checks must be < 50ms
4. **Audit Log Retention**: Define policy before production (7 years for compliance?)
5. **Rollback Plan**: Document rollback procedure for each migration phase

### Technical Debt Accepted

1. **No Permission Caching Initially**: Will add later when performance metrics justify it
2. **Basic Audit Log Export**: CSV only (no PDF/JSON initially)
3. **Single Company Per User**: Multi-company support deferred to Phase 2
4. **No Real-Time Permission Updates**: Permission changes take effect on next request
5. **Manual Company Creation**: No self-service company signup (admin creates companies)

### Performance Optimization Strategy

```typescript
// Permission caching example (to implement in Phase 2)
import { cache } from 'react';

export const checkPermission = cache(async (
  userId: string,
  permissionKey: string,
  projectId?: string
): Promise<boolean> => {
  // Cache key: userId:permissionKey:projectId
  // TTL: 5 minutes
  // Invalidate on: role assignment change, access grant change

  // Implementation...
});
```

**Caching Strategy**:
- Cache user's roles (invalidate on role assignment change)
- Cache project access grants (invalidate on grant/revoke)
- Use React's `cache` for request-level deduplication
- Consider Redis for cross-request caching in Phase 2

**Database Optimization**:
```sql
-- Materialized view for frequently-checked permissions
CREATE MATERIALIZED VIEW user_effective_permissions AS
SELECT
  ur.user_id,
  p.key AS permission_key,
  ur.scope_type,
  ur.scope_id
FROM user_roles ur
JOIN role_permissions rp ON ur.role_id = rp.role_id
JOIN permissions p ON rp.permission_id = p.id
WHERE ur.valid_until IS NULL OR ur.valid_until > now();

-- Refresh strategy: on role/permission changes
CREATE INDEX idx_user_permissions ON user_effective_permissions(user_id, permission_key);
```

### Testing Strategy

**Unit Tests**: Permission resolution logic
```typescript
describe('Permission Resolution', () => {
  it('returns highest access level from multiple sources', () => {
    const directGrant = 'edit';
    const deptGrant = 'view';
    const roleGrant = 'approve';

    expect(resolveAccess([directGrant, deptGrant, roleGrant])).toBe('approve');
  });
});
```

**Integration Tests**: Server Actions with RLS
```typescript
describe('Project Access Server Actions', () => {
  it('prevents access to other company projects', async () => {
    // User A tries to access User B's project (different companies)
    const result = await getProject(userBProjectId);
    expect(result.error).toBe('Project not found');
  });
});
```

**Database Tests**: RLS Policy Verification
```sql
-- Test user can only see own company
BEGIN;
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claim.sub TO 'user-a-id';

SELECT COUNT(*) FROM companies; -- Should return 1
SELECT COUNT(*) FROM projects;  -- Should return user A's accessible projects

ROLLBACK;
```

**Load Tests**: Permission Check Performance
```typescript
// Benchmark permission checks with 1000 concurrent users
// Target: p95 < 50ms, p99 < 100ms
```

### Security Checklist

- [ ] All tables have RLS enabled
- [ ] No SELECT/UPDATE/DELETE without company_id filter
- [ ] Audit logs are immutable (triggers prevent modification)
- [ ] System roles cannot be deleted/modified via app
- [ ] Permission checks use database RLS, not just app code
- [ ] User input validated before permission checks (prevent injection)
- [ ] Expired roles filtered out (valid_until checked)
- [ ] IP address and user agent logged for audit
- [ ] No permission bypass via service role (except audit logging)
- [ ] Error messages don't reveal existence of inaccessible resources (404 not 403)

### Monitoring & Observability

**Metrics to Track**:
- Permission check duration (p50, p95, p99)
- Audit log write latency
- RLS policy overhead (compare query time with/without RLS)
- Failed permission checks (potential attacks or UX issues)
- Audit log table size and growth rate

**Alerts**:
- Permission check latency > 100ms
- Failed permission checks > 100/min (potential attack)
- Audit log table > 80% of allocated storage
- RLS policy errors (should never happen)

**Dashboards**:
- User activity heatmap (who is most active)
- Project access grants over time
- Role assignment distribution
- Audit log action breakdown

---

## Migration Plan

### Pre-Migration Checklist

- [ ] Backup production database
- [ ] Test migration on production copy (10x)
- [ ] Verify rollback procedure works
- [ ] Communicate downtime window to users (if any)
- [ ] Prepare rollback SQL scripts
- [ ] Set up monitoring for migration progress
- [ ] Review RLS policies with security team

### Migration Steps

**Step 1: Schema Migration (During Maintenance Window)**
```sql
BEGIN;

-- Add new columns (nullable)
ALTER TABLE projects ADD COLUMN company_id UUID;

-- Create new tables
-- (all CREATE TABLE statements from decisions above)

-- Create indexes
-- (all CREATE INDEX statements)

-- Enable RLS on new tables
-- (all ALTER TABLE ENABLE ROW LEVEL SECURITY statements)

COMMIT;
```

**Step 2: Data Migration (Can Run During Traffic)**
```sql
-- Run migration script to create companies and user_profiles
-- for existing users (shown in Decision 7)

-- Verify migration
SELECT
  COUNT(*) AS total_users,
  COUNT(company_id) AS migrated_users
FROM auth.users u
LEFT JOIN user_profiles up ON u.id = up.id;

-- Should be equal
```

**Step 3: Application Code Deploy**
- Deploy new code that uses company_id filtering
- Old code (user_id filtering) still works due to backward-compatible RLS
- Monitor error rates and permission check performance

**Step 4: Enforce Constraints**
```sql
-- After confirming all projects have company_id
ALTER TABLE projects ALTER COLUMN company_id SET NOT NULL;

-- Update RLS policies to require company_id
-- (deploy final RLS policies from Decision 6)
```

**Step 5: Cleanup**
- Remove old RLS policies (user_id only)
- Archive migration logs
- Update documentation

### Rollback Plan

**If Migration Fails Before Step 3**:
```sql
-- Drop new tables
DROP TABLE IF EXISTS audit_logs CASCADE;
DROP TABLE IF EXISTS project_access CASCADE;
DROP TABLE IF EXISTS user_roles CASCADE;
DROP TABLE IF EXISTS role_permissions CASCADE;
DROP TABLE IF EXISTS permissions CASCADE;
DROP TABLE IF EXISTS roles CASCADE;
DROP TABLE IF EXISTS user_departments CASCADE;
DROP TABLE IF EXISTS departments CASCADE;
DROP TABLE IF EXISTS user_profiles CASCADE;
DROP TABLE IF EXISTS companies CASCADE;

-- Remove company_id column
ALTER TABLE projects DROP COLUMN company_id;
```

**If Migration Fails After Step 3**:
- Revert application code to previous version
- Old RLS policies still work (user_id based)
- Data remains intact (company_id just ignored)

### Post-Migration Validation

- [ ] All users can log in
- [ ] All users can see their projects
- [ ] Permission checks work correctly
- [ ] Audit logs being written
- [ ] No 500 errors in logs
- [ ] Performance metrics within acceptable range
- [ ] RLS policies preventing cross-company access

---

## Type Definitions

```typescript
// src/types/company.ts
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

export type CreateCompanyInput = {
  name: string;
  slug: string;
  domain?: string;
};

// src/types/user.ts
export type UserGroup = 'owner' | 'consultant' | 'designer' | 'contractor' | 'supplier';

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

export type CreateUserInput = {
  email: string;
  first_name: string;
  last_name: string;
  user_group: UserGroup;
  job_title?: string;
  department_ids?: string[];
};

// src/types/department.ts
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

// src/types/role.ts
export type Role = {
  id: string;
  company_id: string | null;
  name: string;
  description: string | null;
  is_system: boolean;
  created_at: string;
  updated_at: string;
};

export type Permission = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  category: string;
  created_at: string;
};

export type ScopeType = 'company' | 'department' | 'project';

export type UserRole = {
  id: string;
  user_id: string;
  role_id: string;
  scope_type: ScopeType;
  scope_id: string | null;
  valid_from: string;
  valid_until: string | null;
  created_at: string;
};

// src/types/access.ts
export type AccessLevel = 'view' | 'upload' | 'edit' | 'approve' | 'admin';

export type GranteeType = 'user' | 'department';

export type ProjectAccess = {
  id: string;
  project_id: string;
  grantee_type: GranteeType;
  grantee_id: string;
  access_level: AccessLevel;
  granted_by: string;
  granted_at: string;
  expires_at: string | null;
};

// src/types/audit.ts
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

export type AuditLogFilter = {
  userId?: string;
  action?: string;
  resourceType?: string;
  resourceId?: string;
  startDate?: Date;
  endDate?: Date;
  page?: number;
  pageSize?: number;
};
```

---

## Service Layer Examples

```typescript
// lib/services/permission-service.ts
'use server';

import { createClient } from '@/lib/supabase/server';
import { AccessLevel } from '@/types/access';

export const checkPermission = async (
  userId: string,
  permissionKey: string,
  projectId?: string
): Promise<boolean> => {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('check_user_permission', {
    p_user_id: userId,
    p_permission_key: permissionKey,
    p_project_id: projectId,
  });

  if (error) {
    console.error('Permission check error:', error);
    return false;
  }

  return data;
};

export const getProjectAccessLevel = async (
  userId: string,
  projectId: string
): Promise<AccessLevel | null> => {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('get_project_access_level', {
    p_user_id: userId,
    p_project_id: projectId,
  });

  if (error) {
    console.error('Access level check error:', error);
    return null;
  }

  return data;
};

export const getUserCompany = async (userId: string) => {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('user_profiles')
    .select('company_id, companies(*)')
    .eq('id', userId)
    .single();

  if (error) {
    return null;
  }

  return data.companies;
};
```

```sql
-- Database function for permission checking
CREATE OR REPLACE FUNCTION check_user_permission(
  p_user_id UUID,
  p_permission_key TEXT,
  p_project_id UUID DEFAULT NULL
) RETURNS BOOLEAN AS $$
DECLARE
  has_permission BOOLEAN;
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
  ) INTO has_permission;

  RETURN has_permission;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

---

## Future Considerations

### Potential Enhancements (Out of Scope for MVP)

1. **Multi-Company User Support**
   - Allow users to belong to multiple companies
   - Company switcher UI
   - Requires user_profiles to become junction table

2. **Role Inheritance & Hierarchies**
   - Roles inherit permissions from parent roles
   - "Manager" inherits from "Team Member"
   - Reduces permission duplication

3. **Dynamic Permission Policies**
   - Time-based permissions (only during business hours)
   - Condition-based access (only if project status = "active")
   - Requires policy engine implementation

4. **Advanced Audit Features**
   - Diff view (before/after state comparison)
   - Anomaly detection (unusual access patterns)
   - Real-time audit alerts
   - Audit log retention and archival

5. **Permission Request Workflow**
   - Users can request access to projects
   - Approval workflow for managers
   - Email notifications

6. **External User Collaboration**
   - Guest access (limited permissions, no company membership)
   - Time-limited project access for external contractors
   - Separate guest_users table

7. **API Key Management**
   - Service accounts for integrations
   - API key-based authentication
   - Scoped API permissions

8. **Permission Testing Tools**
   - "Why can't I access this?" debugger
   - Permission simulator (test as user)
   - Permission audit report

### Decision Review Triggers

This ADR should be reviewed if:

1. **Performance Issues**: Permission checks consistently > 100ms
2. **Complexity Complaints**: Developers struggle with permission model
3. **User Feedback**: Users find access control confusing or limiting
4. **Compliance Requirements**: New regulations require different audit approach
5. **Scale Changes**: Company size exceeds 1000 users or 10,000 projects
6. **Multi-Company Requests**: Users need to belong to multiple companies
7. **External Collaboration**: Need to share projects with non-company users

---

## References

- [Supabase RLS Documentation](https://supabase.com/docs/guides/auth/row-level-security)
- [PostgreSQL Row Security Policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- [NIST RBAC Standard](https://csrc.nist.gov/projects/role-based-access-control)
- [OWASP Access Control Cheat Sheet](https://cheatsheetsecure.org/cheatsheets/Access_Control_Cheat_Sheet)
- [ADR-001: Project Management Architecture](./001-project-management-architecture.md)
- [KPOINT CLAUDE.md](../../CLAUDE.md) - Project conventions
- [Product Specification: User, Organization & Security System](../../PRODUCT_SPEC_USER_ORG_SECURITY.md)

---

## Appendix A: Complete Database Schema

```sql
-- ===================================
-- COMPLETE SCHEMA MIGRATION
-- Version: 1.0.0
-- Date: 2026-01-20
-- ===================================

BEGIN;

-- ===================================
-- 1. COMPANIES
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

COMMENT ON TABLE companies IS 'Multi-tenant company/organization records';
COMMENT ON COLUMN companies.slug IS 'URL-safe company identifier (e.g., acme-corp)';
COMMENT ON COLUMN companies.domain IS 'Company email domain for auto-assignment';

-- ===================================
-- 2. USER PROFILES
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

COMMENT ON TABLE user_profiles IS 'Extended user information linked to companies';
COMMENT ON COLUMN user_profiles.user_group IS 'User classification: owner, consultant, designer, contractor, supplier';

-- ===================================
-- 3. DEPARTMENTS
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
-- 5. PERMISSIONS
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

COMMENT ON TABLE permissions IS 'System-wide permission definitions';
COMMENT ON COLUMN permissions.key IS 'Unique permission identifier (e.g., manage_users, view_audit)';

-- ===================================
-- 6. ROLES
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
-- 8. USER ROLES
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
-- 10. PROJECT ACCESS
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

COMMENT ON TABLE project_access IS 'Explicit access grants for projects';
COMMENT ON COLUMN project_access.grantee_type IS 'Grant to user or department';
COMMENT ON COLUMN project_access.access_level IS 'View, upload, edit, approve, or admin';

-- ===================================
-- 11. AUDIT LOGS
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
-- 12. USER INVITATIONS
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

COMMENT ON TABLE user_invitations IS 'Pending user invitations';
COMMENT ON COLUMN user_invitations.token IS 'Unique token for invitation link';

-- ===================================
-- TRIGGERS
-- ===================================

-- Updated_at triggers for all tables
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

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

COMMIT;
```

---

## Appendix B: Seed Data (System Roles & Permissions)

```sql
-- Insert system permissions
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

-- Insert system roles
INSERT INTO roles (name, description, is_system) VALUES
('Company Admin', 'Full administrative access to company', true),
('Project Manager', 'Manage projects and team collaboration', true),
('Team Member', 'Basic project access', true),
('Viewer', 'Read-only access', true);

-- Assign permissions to system roles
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
```

---

## Document Metadata

**Created**: 2026-01-20
**Last Updated**: 2026-01-20
**Version**: 1.0.0
**Recommended Storage**: `/docs/adr/002-user-organization-security-architecture.md`

**Next Steps**:
1. Review ADR with team (security team, backend team, frontend team)
2. Validate RLS policies with security audit
3. Create GitHub issues for 14-week implementation plan
4. Set up development environment with schema
5. Begin Phase 1 (Database Foundation) implementation
6. Create runbook for migration execution
7. Update status to "Accepted" after team approval

**Related Documents**:
- [ADR-001: Project Management Architecture](./001-project-management-architecture.md)
- [Product Specification: User, Organization & Security](../../PRODUCT_SPEC_USER_ORG_SECURITY.md)
- [CLAUDE.md](../../CLAUDE.md)
