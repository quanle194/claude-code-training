# User, Organization & Security System - Setup Guide

This guide covers the setup and usage of the comprehensive multi-tenant RBAC system implemented in KPOINT.

## Table of Contents

1. [Overview](#overview)
2. [Database Setup](#database-setup)
3. [Initial Configuration](#initial-configuration)
4. [Creating Your First Company](#creating-your-first-company)
5. [User Management](#user-management)
6. [Role & Permission Management](#role--permission-management)
7. [Project Access Control](#project-access-control)
8. [Audit Logging](#audit-logging)
9. [Troubleshooting](#troubleshooting)

## Overview

The User, Organization & Security system provides:

- **Multi-tenant architecture**: Complete data isolation between companies
- **Hierarchical organization structure**: Companies → Departments → Users
- **Role-based access control (RBAC)**: Flexible permission system with three scope levels
- **Project-level access control**: Granular sharing with 5 access levels (View, Upload, Edit, Approve, Admin)
- **Immutable audit trail**: Complete logging of all user actions
- **Row-level security**: Database-enforced security policies

## Database Setup

### 1. Run the Migration

Execute the migration file to create all necessary tables, functions, and policies:

```bash
# If using Supabase CLI
supabase db reset

# Or apply the specific migration
supabase migration up 20260120000002
```

The migration creates:
- 11 new tables (companies, user_profiles, departments, etc.)
- 40+ RLS policies for multi-tenant isolation
- Helper functions for permission checking
- System roles and permissions
- Audit log triggers

### 2. Verify Migration

Check that all tables were created:

```sql
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN (
    'companies', 'user_profiles', 'departments', 'user_departments',
    'permissions', 'roles', 'role_permissions', 'user_roles',
    'project_access', 'audit_logs', 'user_invitations'
  );
```

You should see all 11 tables plus the updated `projects` table.

### 3. Verify RLS Policies

Check that RLS is enabled on all tables:

```sql
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND rowsecurity = true;
```

All tables should have `rowsecurity = true`.

## Initial Configuration

### 1. Update Environment Variables

No additional environment variables are needed beyond the existing Supabase configuration:

```env
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

### 2. System Roles and Permissions

The migration automatically creates four system roles:

1. **Company Admin**: Full administrative access to company
   - All permissions across all categories
   - Cannot be modified or deleted

2. **Project Manager**: Manage projects and team collaboration
   - All project and document permissions

3. **Team Member**: Basic project access
   - Create projects, upload/edit documents, comment

4. **Viewer**: Read-only access
   - Download documents only

These roles are available to all companies and serve as templates for custom roles.

## Creating Your First Company

### Option 1: Automatic Company Creation (Recommended)

When a user signs up, create a company automatically:

```typescript
// After user registration in your sign-up flow
import { createClient } from '@/lib/supabase/server';

const supabase = await createClient();
const { data: { user } } = await supabase.auth.getUser();

// Create company
const { data: company } = await supabase
  .from('companies')
  .insert({
    name: 'My Company',
    slug: 'my-company',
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
    first_name: 'John',
    last_name: 'Doe',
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
```

### Option 2: Manual Company Creation

Use the provided server actions:

```typescript
import { createCompany } from '@/actions/organization-actions';

const result = await createCompany({
  name: 'Acme Corporation',
  slug: 'acme-corp',
  domain: 'acme.com',
});
```

## User Management

### Inviting Users

Users with `manage_users` permission can invite new users:

```typescript
import { inviteUser } from '@/actions/user-actions';

const result = await inviteUser({
  email: 'newuser@acme.com',
  first_name: 'Jane',
  last_name: 'Smith',
  user_group: 'designer',
  department_ids: ['dept-uuid-1', 'dept-uuid-2'],
});
```

The invitation creates a token valid for 7 days. Users must accept the invitation to complete registration.

### User Groups

Users must be assigned to one of five groups:

- **Owner**: Company owner or executive
- **Consultant**: External consultant
- **Designer**: Designer or architect
- **Contractor**: Construction contractor
- **Supplier**: Material or service supplier

These groups are used for categorization and reporting. Actual permissions are controlled by roles.

### Updating User Profiles

```typescript
import { updateUserProfile } from '@/actions/user-actions';

const result = await updateUserProfile(userId, {
  first_name: 'Jane',
  job_title: 'Senior Designer',
  is_active: true,
});
```

### Assigning Departments

```typescript
import { assignUserDepartments } from '@/actions/user-actions';

const result = await assignUserDepartments(userId, [
  'dept-uuid-1',
  'dept-uuid-2',
]);
```

## Role & Permission Management

### Creating Custom Roles

Companies can create custom roles with specific permissions:

```typescript
import { createRole } from '@/actions/rbac-actions';

const result = await createRole({
  name: 'Project Coordinator',
  description: 'Coordinates project activities',
  permission_ids: [
    'perm-uuid-create-project',
    'perm-uuid-edit-project',
    'perm-uuid-upload-document',
  ],
});
```

### Available Permissions

**Company Permissions:**
- `manage_company`: Update company settings
- `manage_users`: Invite and manage users
- `manage_departments`: Create departments
- `manage_roles`: Create and assign roles
- `view_audit`: View audit logs

**Project Permissions:**
- `view_all_projects`: View all company projects
- `create_project`: Create new projects
- `edit_project`: Edit project details
- `delete_project`: Delete projects
- `manage_project_access`: Grant/revoke access

**Document Permissions:** (for future)
- `upload_document`, `edit_document`, `approve_document`, `delete_document`, `download_document`, `comment`

### Assigning Roles to Users

Roles can be assigned at three scope levels:

**1. Company-level (applies to all projects):**
```typescript
import { assignRole } from '@/actions/rbac-actions';

await assignRole({
  user_id: userId,
  role_id: roleId,
  scope_type: 'company',
  // No scope_id for company level
});
```

**2. Department-level (applies to department's projects):**
```typescript
await assignRole({
  user_id: userId,
  role_id: roleId,
  scope_type: 'department',
  scope_id: departmentId,
});
```

**3. Project-level (applies to specific project):**
```typescript
await assignRole({
  user_id: userId,
  role_id: roleId,
  scope_type: 'project',
  scope_id: projectId,
});
```

**Time-limited access:**
```typescript
await assignRole({
  user_id: userId,
  role_id: roleId,
  scope_type: 'project',
  scope_id: projectId,
  valid_from: '2024-01-01T00:00:00Z',
  valid_until: '2024-12-31T23:59:59Z',
});
```

## Project Access Control

### Access Levels

Projects support 5 hierarchical access levels:

1. **View**: Read-only access to project and documents
2. **Upload**: View + upload new documents
3. **Edit**: Upload + edit existing documents and metadata
4. **Approve**: Edit + approve documents for final review
5. **Admin**: Approve + manage project settings, grants, delete project

Higher levels include all lower level capabilities.

### Granting Access to Users

```typescript
import { grantProjectAccess } from '@/actions/project-access-actions';

await grantProjectAccess({
  project_id: projectId,
  grantee_type: 'user',
  grantee_id: userId,
  access_level: 'edit',
  expires_at: '2024-12-31T23:59:59Z', // Optional
});
```

### Granting Access to Departments

```typescript
await grantProjectAccess({
  project_id: projectId,
  grantee_type: 'department',
  grantee_id: departmentId,
  access_level: 'view',
});
```

All users in the department will inherit this access level.

### Checking Access Programmatically

```typescript
import { getProjectAccessLevel, canEditProject } from '@/lib/services/permission-service';

// Get exact access level
const level = await getProjectAccessLevel(userId, projectId);
// Returns: 'view' | 'upload' | 'edit' | 'approve' | 'admin' | null

// Check specific capability
const canEdit = await canEditProject(userId, projectId);
// Returns: boolean
```

### Access Resolution

When a user has multiple access grants, the system returns the **highest** level:

- Direct user grant: `edit`
- Department grant: `view`
- Role-based grant: `approve`
- **Effective access: `approve`** (highest)

## Audit Logging

### Automatic Audit Logging

All mutations (create, update, delete) are automatically logged via the `logAudit` service:

```typescript
import { logAudit } from '@/lib/services/audit-service';
import { AUDIT_ACTIONS, RESOURCE_TYPES } from '@/types/audit';

await logAudit(userId, companyId, {
  action: AUDIT_ACTIONS.PROJECT_CREATE,
  resource_type: RESOURCE_TYPES.PROJECT,
  resource_id: project.id,
  resource_name: project.name,
  details: { metadata: 'additional context' },
});
```

The audit log automatically captures:
- User who performed the action
- Timestamp (immutable)
- Action type
- Resource type and ID
- IP address and user agent
- Additional details (optional)

### Querying Audit Logs

```typescript
import { getAuditLogs } from '@/actions/audit-actions';

const result = await getAuditLogs({
  user_id: userId, // Filter by user
  action: 'project.create', // Filter by action
  resource_type: 'project', // Filter by resource type
  start_date: new Date('2024-01-01'),
  end_date: new Date('2024-12-31'),
  page: 1,
  page_size: 50,
});

const { logs, total_count, page, page_size, total_pages } = result.data;
```

### Audit Log Immutability

Audit logs are **immutable** by design:
- Database triggers prevent UPDATE and DELETE operations
- Even service role cannot modify logs
- Logs are append-only for compliance

### Exporting Audit Logs

```typescript
import { exportAuditLogs } from '@/actions/audit-actions';

const result = await exportAuditLogs({
  start_date: new Date('2024-01-01'),
  end_date: new Date('2024-12-31'),
});

const csvContent = result.data; // CSV string
```

Limited to 10,000 records per export for performance.

## Troubleshooting

### Issue: User can't see any projects

**Check:**
1. User has a `user_profiles` record with correct `company_id`
2. Projects have `company_id` set
3. User has at least one of:
   - Owns the project (`user_id` matches)
   - Direct project access grant
   - Department grant (user is in department with access)
   - Company-level role with `view_all_projects` permission

**Debug query:**
```sql
-- Check user's effective permissions
SELECT * FROM get_effective_permissions('user-uuid');

-- Check project access level
SELECT get_project_access_level('user-uuid', 'project-uuid');
```

### Issue: Permission denied errors

**Check:**
1. User has required permission via roles
2. Role is not expired (`valid_until` is NULL or future)
3. Permission is active at correct scope (company/department/project)

**Debug:**
```sql
-- Check user roles
SELECT * FROM user_roles WHERE user_id = 'user-uuid';

-- Check if specific permission exists
SELECT has_permission('user-uuid', 'manage_users', NULL);
```

### Issue: RLS policy blocks legitimate query

**Check:**
1. User has `user_profiles` record
2. `company_id` is correctly set on all records
3. RLS is enabled on table: `SELECT * FROM pg_tables WHERE tablename = 'your_table';`

**Bypass RLS for debugging (admin only):**
```sql
-- Run query as service role to bypass RLS
SET ROLE service_role;
SELECT * FROM your_table;
RESET ROLE;
```

### Issue: Audit logs not appearing

**Check:**
1. `logAudit` is called after successful mutations
2. User has `view_audit` permission
3. `company_id` matches user's company

**Verify audit log insertion:**
```sql
-- Check recent audit logs (as service role)
SELECT * FROM audit_logs
ORDER BY created_at DESC
LIMIT 10;
```

### Issue: Migration fails

**Common causes:**
1. **Duplicate key errors**: Existing tables/functions with same names
   - Solution: Drop conflicting objects or use a fresh database
2. **Foreign key constraint fails**: `auth.users` table doesn't exist
   - Solution: Ensure Supabase Auth is properly set up
3. **Permission errors**: Insufficient database privileges
   - Solution: Run as database owner or with SUPERUSER privileges

## Best Practices

### 1. Permission Design

- **Principle of least privilege**: Grant minimum permissions needed
- **Use roles, not direct permissions**: Create roles for common job functions
- **Scope appropriately**: Company-level for admins, project-level for contractors
- **Review regularly**: Periodically audit who has what access

### 2. Department Structure

- **Keep it simple**: Avoid deep hierarchies (max 3-4 levels)
- **Align with org chart**: Mirror actual organizational structure
- **Use for sharing**: Grant department access to projects for team collaboration

### 3. Audit Compliance

- **Log everything important**: All creates, updates, deletes, access grants
- **Include context**: Add meaningful details in audit log `details` field
- **Regular exports**: Export audit logs monthly for compliance archival
- **Define retention**: Plan for audit log retention policy (7 years typical)

### 4. Performance

- **Cache permission checks**: Use React's `cache()` for request-level memoization
- **Limit audit queries**: Always use date range filters for large datasets
- **Index properly**: Migration includes all necessary indexes
- **Monitor RLS overhead**: Check query performance with `EXPLAIN ANALYZE`

## Next Steps

1. **Create your company**: Follow "Creating Your First Company" section
2. **Set up departments**: Organize your team structure
3. **Invite users**: Bring your team onboard
4. **Assign roles**: Give users appropriate permissions
5. **Create projects**: Start collaborating with proper access control
6. **Monitor audit logs**: Review user activity regularly

For additional help, refer to:
- Product Specification: `/PRODUCT_SPEC_USER_ORG_SECURITY.md`
- Architecture Decision Record: `/docs/adr/002-user-organization-security-architecture.md`
- Project Conventions: `/CLAUDE.md`
