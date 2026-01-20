# Product Specification: User, Organization & Security System

## Table of Contents
1. [Feature Overview](#feature-overview)
2. [User Stories & Acceptance Criteria](#user-stories--acceptance-criteria)
3. [Technical Architecture](#technical-architecture)
4. [Database Schema Design](#database-schema-design)
5. [RLS Policies](#rls-policies)
6. [RBAC System Design](#rbac-system-design)
7. [Permission Matrix](#permission-matrix)
8. [Audit Logging System](#audit-logging-system)
9. [API & Server Actions](#api--server-actions)
10. [UI/UX Specifications](#uiux-specifications)
11. [Migration Strategy](#migration-strategy)
12. [Implementation Plan](#implementation-plan)
13. [Edge Cases & Error Handling](#edge-cases--error-handling)
14. [Testing Strategy](#testing-strategy)

---

## Edge Cases & Error Handling

### User Management Edge Cases

**1. User belongs to deleted department**
- **Scenario**: Department is deleted while user is assigned
- **Handling**: User-department relationship cascades DELETE via `ON DELETE CASCADE`
- **UI**: Show warning before department deletion if users exist: "This department has 5 users. They will be unassigned."
- **Action**: Require explicit confirmation with checkbox "I understand users will be unassigned"

**2. User's role expires**
- **Scenario**: Role assignment has `valid_until` date in past
- **Handling**: Permission check filters expired roles: `AND (valid_until IS NULL OR valid_until > now())`
- **UI**: Show warning badge on user profile 7 days before expiration
- **Action**: Auto-email admin to renew or revoke role

**3. Circular department hierarchy**
- **Scenario**: Department A → Department B → Department A
- **Handling**: Application validates parent_department_id before insert by traversing hierarchy
- **UI**: Show error toast "Cannot create circular department structure"
- **Action**: Prevent save and highlight invalid parent selection

**4. Last company admin removed**
- **Scenario**: Attempting to revoke company admin role from last admin
- **Handling**: Application checks if other active admins exist before allowing revocation
- **UI**: Show error modal "Cannot remove last company administrator. Assign another admin first."
- **Action**: Prevent save until another admin exists

**5. User invitation expires**
- **Scenario**: User clicks invitation link after 7-day expiration
- **Handling**: Check `expires_at` field in user_invitations table
- **UI**: Show error page "This invitation has expired. Please contact your administrator."
- **Action**: Provide "Request New Invitation" button that notifies admin

**6. Duplicate email invitation**
- **Scenario**: Admin tries to invite user with email that already exists
- **Handling**: Check auth.users for existing email before creating invitation
- **UI**: Show warning "This user already exists in your company" with link to user profile
- **Action**: Prevent duplicate invitation creation

---

### Project Access Edge Cases

**1. Project owner tries to remove own ownership**
- **Scenario**: User attempts to revoke their own admin access
- **Handling**: Application prevents owner from modifying their own access grant
- **UI**: Disable "Revoke" button for own access row with tooltip "Cannot remove your own access"
- **Action**: Require transfer of ownership to another user first

**2. Granting access to deactivated user**
- **Scenario**: Admin tries to grant project access to inactive user
- **Handling**: Filter user selector to only show `is_active = true` users
- **UI**: User not visible in selection dropdown
- **Action**: Prevent selection entirely

**3. Department deleted with project access grants**
- **Scenario**: Department is deleted but has active project_access records
- **Handling**: `ON DELETE CASCADE` removes project_access entries automatically
- **UI**: Show warning "5 projects will lose access for this department" before deletion
- **Action**: Require confirmation with list of affected projects

**4. User has conflicting access levels**
- **Scenario**: User has "Viewer" role from department but "Editor" direct grant
- **Handling**: `getProjectAccessLevel` returns highest permission level
- **UI**: Show both sources in UI: "Editor (Direct) + Viewer (Engineering Dept)"
- **Action**: Display effective permission as "Editor"

**5. Project transferred to user without access**
- **Scenario**: Project ownership changes via `user_id` update
- **Handling**: New owner automatically gets admin level (enforced by application logic)
- **UI**: Show confirmation "Transfer ownership to Bob? He will become project admin."
- **Action**: Log audit event for ownership transfer

---

### Permission & Role Edge Cases

**1. Permission granted via multiple role levels**
- **Scenario**: User has "View" from company role and "Edit" from project role
- **Handling**: Permission evaluation uses OR logic - any role granting permission is sufficient
- **UI**: Show all permission sources in user details: "View (Company Admin) + Edit (Project X)"
- **Action**: Display effective permission set as union of all sources

**2. Role deleted with active assignments**
- **Scenario**: Admin deletes role that is assigned to users
- **Handling**: `ON DELETE CASCADE` removes user_roles entries
- **UI**: Show warning "This role is assigned to 12 users. They will lose associated permissions."
- **Action**: Require explicit confirmation with list of affected users

**3. System role modification attempt**
- **Scenario**: Admin tries to edit or delete system role (`is_system = true`)
- **Handling**: RLS policies and application logic prevent modifications to system roles
- **UI**: Hide edit/delete buttons for system roles, show lock icon
- **Action**: Display tooltip "System roles cannot be modified"

**4. Permission removed from role with active users**
- **Scenario**: Admin removes "Edit" permission from "Editor" role
- **Handling**: Change applies immediately; users lose permission on next check
- **UI**: Show warning "15 users will lose Edit permission immediately"
- **Action**: Require confirmation and log audit event

**5. Scope mismatch in role assignment**
- **Scenario**: Admin assigns department-level role without providing scope_id
- **Handling**: Database constraint enforces scope_id for department roles
- **UI**: Form validation requires department selection for department-level roles
- **Action**: Show error "Please select a department for this role assignment"

---

### Audit Log Edge Cases

**1. Anonymous actions**
- **Scenario**: System-initiated action (e.g., scheduled task) has no user_id
- **Handling**: Allow `user_id = NULL` for system actions
- **UI**: Display as "System" in audit log viewer
- **Action**: Use special system identifier in details field

**2. Audit log query timeout**
- **Scenario**: Fetching 1M audit logs without filters
- **Handling**: Enforce pagination (max 1000 per page) and require date range filter
- **UI**: Show error "Please narrow your search with date range or filters"
- **Action**: Prevent query without filters

**3. Audit export size limit**
- **Scenario**: Exporting 100K+ audit logs exceeds memory limit
- **Handling**: Cap export to 10,000 records, show warning
- **UI**: Show warning "Export limited to 10,000 records. Apply filters to narrow results."
- **Action**: Provide option to request full export via background job

**4. Missing audit context**
- **Scenario**: Action logged without IP address or user agent
- **Handling**: Default to "unknown" if headers not available
- **UI**: Display "unknown" in audit log details
- **Action**: Log error to monitoring system for investigation

**5. Audit log retention cleanup**
- **Scenario**: Deleting audit logs older than 7 years
- **Handling**: Triggers prevent DELETE on audit_logs table
- **UI**: Not exposed to users
- **Action**: Use database archive strategy or modify trigger for admin-only retention cleanup

---

### Multi-Tenant Isolation Edge Cases

**1. User tries to access another company's resource**
- **Scenario**: User guesses UUID of project from different company
- **Handling**: RLS policies filter out other companies' data; query returns empty
- **UI**: Show 404 "Project not found" (not 403 to avoid enumeration)
- **Action**: Log suspicious access attempt in audit log

**2. Company deactivation**
- **Scenario**: Company is set to `is_active = false`
- **Handling**: Application checks company status on login, denies access
- **UI**: Show error page "Your company account has been deactivated. Contact support."
- **Action**: Prevent all actions by company users until reactivation

**3. User switches companies (future multi-company support)**
- **Scenario**: User belongs to multiple companies (not supported in initial version)
- **Handling**: Not applicable - user_profiles enforces single company_id
- **UI**: N/A
- **Action**: For future implementation, add company_switcher component

**4. RLS policy bypass attempt**
- **Scenario**: Malicious user tries to manipulate request to bypass RLS
- **Handling**: RLS enforced at database level, immune to application-level attacks
- **UI**: No special handling needed
- **Action**: PostgreSQL enforces policies before returning data

---

### Validation & Error Messages

**Input Validation Rules:**

1. **Email addresses**: RFC 5322 compliant, max 255 chars
2. **Names**: 2-100 chars, Unicode letters/spaces/hyphens only
3. **Slugs**: 3-50 chars, lowercase alphanumeric and hyphens only
4. **Dates**: ISO 8601 format, valid_until must be after valid_from
5. **UUIDs**: Valid v4 UUID format
6. **User groups**: Must be one of 5 enum values (owner, consultant, designer, contractor, supplier)
7. **Access levels**: Must be one of 5 enum values (view, upload, edit, approve, admin)

**Error Message Templates:**

```typescript
// lib/utils/error-messages.ts

export const errorMessages = {
  unauthorized: 'You must be signed in to perform this action.',
  forbidden: 'You do not have permission to perform this action.',
  notFound: (resource: string) => `${resource} not found.`,
  validation: (field: string, rule: string) => `${field} ${rule}.`,
  conflict: (resource: string) => `${resource} already exists.`,
  required: (field: string) => `${field} is required.`,

  // Specific errors
  lastAdmin: 'Cannot remove the last company administrator. Assign another admin first.',
  circularDepartment: 'Cannot create circular department hierarchy.',
  expiredInvitation: 'This invitation has expired. Please request a new one.',
  inactiveUser: 'This user account is inactive.',
  invalidDateRange: 'End date must be after start date.',
};
```

**User-Friendly Error Display:**

```typescript
// components/ui/error-alert.tsx

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertCircle } from 'lucide-react';

interface ErrorAlertProps {
  title?: string;
  message: string;
  details?: string[];
}

export const ErrorAlert = ({
  title = 'Error',
  message,
  details
}: ErrorAlertProps) => {
  return (
    <Alert variant="destructive">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <p>{message}</p>
        {details && details.length > 0 && (
          <ul className="mt-2 list-disc list-inside">
            {details.map((detail, i) => (
              <li key={i}>{detail}</li>
            ))}
          </ul>
        )}
      </AlertDescription>
    </Alert>
  );
};
```

---

## Testing Strategy

### Unit Testing

**Permission Service Tests:**

```typescript
// lib/services/permission-service.test.ts

import { describe, it, expect, beforeEach } from 'vitest';
import { checkPermission, getProjectAccessLevel } from './permission-service';

describe('Permission Service', () => {
  describe('checkPermission', () => {
    it('should return true for company-level admin permission', async () => {
      const hasPermission = await checkPermission(
        'user-with-company-admin',
        'manage_company'
      );
      expect(hasPermission).toBe(true);
    });

    it('should return false for user without permission', async () => {
      const hasPermission = await checkPermission(
        'user-without-permission',
        'manage_company'
      );
      expect(hasPermission).toBe(false);
    });

    it('should respect project-specific permissions', async () => {
      const hasPermission = await checkPermission(
        'project-viewer',
        'view',
        'project-123'
      );
      expect(hasPermission).toBe(true);
    });

    it('should deny permission for expired roles', async () => {
      const hasPermission = await checkPermission(
        'user-with-expired-role',
        'edit'
      );
      expect(hasPermission).toBe(false);
    });
  });

  describe('getProjectAccessLevel', () => {
    it('should return admin for project owner', async () => {
      const level = await getProjectAccessLevel(
        'project-owner-id',
        'project-123'
      );
      expect(level).toBe('admin');
    });

    it('should return highest access level from multiple grants', async () => {
      // User has 'view' from department and 'edit' from direct grant
      const level = await getProjectAccessLevel(
        'user-with-multiple-grants',
        'project-123'
      );
      expect(level).toBe('edit');
    });

    it('should return null for user without access', async () => {
      const level = await getProjectAccessLevel(
        'user-without-access',
        'project-123'
      );
      expect(level).toBe(null);
    });
  });
});
```

**Audit Service Tests:**

```typescript
// lib/services/audit-service.test.ts

import { describe, it, expect } from 'vitest';
import { logAudit, queryAuditLogs } from './audit-service';

describe('Audit Service', () => {
  describe('logAudit', () => {
    it('should create audit log entry', async () => {
      await logAudit('user-123', 'company-123', {
        action: 'project.create',
        resourceType: 'project',
        resourceId: 'project-456',
        resourceName: 'Test Project',
      });

      const logs = await queryAuditLogs('company-123', {
        action: 'project.create',
        resourceId: 'project-456',
      });

      expect(logs.logs).toHaveLength(1);
      expect(logs.logs[0].resource_name).toBe('Test Project');
    });

    it('should capture IP and user agent', async () => {
      // Mock headers
      await logAudit('user-123', 'company-123', {
        action: 'user.login',
        resourceType: 'user',
      });

      const logs = await queryAuditLogs('company-123', {
        action: 'user.login',
      });

      expect(logs.logs[0].ip_address).toBeDefined();
      expect(logs.logs[0].user_agent).toBeDefined();
    });
  });

  describe('queryAuditLogs', () => {
    it('should filter by user', async () => {
      const logs = await queryAuditLogs('company-123', {
        userId: 'user-456',
      });

      logs.logs.forEach((log) => {
        expect(log.user_id).toBe('user-456');
      });
    });

    it('should filter by date range', async () => {
      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-01-31');

      const logs = await queryAuditLogs('company-123', {
        startDate,
        endDate,
      });

      logs.logs.forEach((log) => {
        const createdAt = new Date(log.created_at);
        expect(createdAt >= startDate).toBe(true);
        expect(createdAt <= endDate).toBe(true);
      });
    });

    it('should paginate results', async () => {
      const page1 = await queryAuditLogs('company-123', {
        page: 1,
        pageSize: 10,
      });

      const page2 = await queryAuditLogs('company-123', {
        page: 2,
        pageSize: 10,
      });

      expect(page1.logs).toHaveLength(10);
      expect(page2.logs).toHaveLength(10);
      expect(page1.logs[0].id).not.toBe(page2.logs[0].id);
    });
  });
});
```

---

### Integration Testing

**Server Action Tests:**

```typescript
// app/(dashboard)/admin/users/actions.test.ts

import { describe, it, expect, beforeEach } from 'vitest';
import { inviteUser, updateUserProfile } from './actions';

describe('User Management Actions', () => {
  describe('inviteUser', () => {
    it('should create invitation for authorized admin', async () => {
      const result = await inviteUser({
        email: 'newuser@acme.com',
        first_name: 'New',
        last_name: 'User',
        user_group: 'designer',
        department_ids: ['dept-123'],
      });

      expect(result.success).toBe(true);
    });

    it('should reject invitation from non-admin', async () => {
      // Mock user without manage_users permission
      const result = await inviteUser({
        email: 'newuser@acme.com',
        first_name: 'New',
        last_name: 'User',
        user_group: 'designer',
        department_ids: ['dept-123'],
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Permission denied');
    });

    it('should prevent duplicate email invitation', async () => {
      // Invite user
      await inviteUser({
        email: 'duplicate@acme.com',
        first_name: 'Duplicate',
        last_name: 'User',
        user_group: 'owner',
        department_ids: [],
      });

      // Try to invite again
      const result = await inviteUser({
        email: 'duplicate@acme.com',
        first_name: 'Duplicate',
        last_name: 'User',
        user_group: 'owner',
        department_ids: [],
      });

      expect(result.success).toBe(false);
    });
  });

  describe('updateUserProfile', () => {
    it('should allow user to update own profile', async () => {
      const result = await updateUserProfile('current-user-id', {
        first_name: 'Updated',
        job_title: 'Senior Designer',
      });

      expect(result.success).toBe(true);
    });

    it('should allow admin to update other profiles', async () => {
      // Mock admin user
      const result = await updateUserProfile('other-user-id', {
        user_group: 'consultant',
      });

      expect(result.success).toBe(true);
    });

    it('should prevent non-admin from updating others', async () => {
      // Mock regular user
      const result = await updateUserProfile('other-user-id', {
        user_group: 'consultant',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Permission denied');
    });
  });
});
```

**RLS Policy Tests:**

```typescript
// tests/rls-policies.test.ts

import { describe, it, expect } from 'vitest';
import { createClient } from '@supabase/supabase-js';

describe('RLS Policies', () => {
  const supabaseAdmin = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const supabaseUserA = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_ANON_KEY!,
    {
      global: {
        headers: {
          Authorization: `Bearer ${userAToken}`,
        },
      },
    }
  );

  describe('Companies', () => {
    it('should allow user to view own company', async () => {
      const { data, error } = await supabaseUserA
        .from('companies')
        .select('*')
        .single();

      expect(error).toBe(null);
      expect(data).toBeDefined();
      expect(data.id).toBe('company-a-id');
    });

    it('should prevent user from viewing other companies', async () => {
      const { data, error } = await supabaseUserA
        .from('companies')
        .select('*');

      expect(data).toHaveLength(1); // Only own company
      expect(data[0].id).toBe('company-a-id');
    });
  });

  describe('Projects', () => {
    it('should show projects owned by user', async () => {
      const { data } = await supabaseUserA
        .from('projects')
        .select('*')
        .eq('user_id', 'user-a-id');

      expect(data.length).toBeGreaterThan(0);
    });

    it('should show projects shared with user', async () => {
      // Admin grants access
      await supabaseAdmin.from('project_access').insert({
        project_id: 'shared-project-id',
        user_id: 'user-a-id',
        access_level: 'view',
      });

      const { data } = await supabaseUserA
        .from('projects')
        .select('*')
        .eq('id', 'shared-project-id');

      expect(data).toHaveLength(1);
    });

    it('should not show projects from other companies', async () => {
      const { data } = await supabaseUserA
        .from('projects')
        .select('*');

      data.forEach((project) => {
        expect(project.company_id).toBe('company-a-id');
      });
    });

    it('should prevent unauthorized updates', async () => {
      const { error } = await supabaseUserA
        .from('projects')
        .update({ name: 'Hacked' })
        .eq('id', 'other-user-project-id');

      expect(error).toBeDefined();
    });
  });

  describe('Audit Logs', () => {
    it('should allow users with view_audit permission', async () => {
      // Mock user with view_audit permission
      const { data, error } = await supabaseUserA
        .from('audit_logs')
        .select('*')
        .limit(10);

      expect(error).toBe(null);
      expect(data).toBeDefined();
    });

    it('should deny users without view_audit permission', async () => {
      // Mock user without view_audit permission
      const { data, error } = await supabaseUserA
        .from('audit_logs')
        .select('*');

      expect(data).toHaveLength(0); // RLS filters out all rows
    });

    it('should prevent audit log updates', async () => {
      const { error } = await supabaseAdmin
        .from('audit_logs')
        .update({ action: 'modified' })
        .eq('id', 'audit-log-id');

      expect(error).toBeDefined();
      expect(error.message).toContain('immutable');
    });
  });
});
```

---

### End-to-End Testing

**Critical User Flows:**

1. **Company Setup Flow:**
   ```typescript
   // tests/e2e/company-setup.spec.ts

   import { test, expect } from '@playwright/test';

   test('Complete company setup', async ({ page }) => {
     // Sign up as first user
     await page.goto('/sign-up');
     await page.fill('[name="email"]', 'admin@newco.com');
     await page.fill('[name="password"]', 'SecurePass123!');
     await page.click('button[type="submit"]');

     // Complete company profile
     await page.goto('/admin/company');
     await page.fill('[name="name"]', 'New Company Inc');
     await page.fill('[name="domain"]', 'newco.com');
     await page.click('button:has-text("Save Changes")');

     // Create department
     await page.click('button:has-text("New Department")');
     await page.fill('[name="department_name"]', 'Engineering');
     await page.click('button:has-text("Create")');

     // Verify department created
     await expect(page.locator('text=Engineering')).toBeVisible();
   });
   ```

2. **User Invitation Flow:**
   ```typescript
   test('Invite and onboard user', async ({ page, context }) => {
     // Admin invites user
     await page.goto('/admin/users');
     await page.click('button:has-text("Invite")');
     await page.fill('[name="email"]', 'newuser@newco.com');
     await page.fill('[name="first_name"]', 'Jane');
     await page.fill('[name="last_name"]', 'Doe');
     await page.selectOption('[name="user_group"]', 'designer');
     await page.click('button:has-text("Send Invitation")');

     // Extract invitation token from email (mock)
     const token = 'mock-invitation-token';

     // New user accepts invitation
     const newUserPage = await context.newPage();
     await newUserPage.goto(`/invitation/${token}`);
     await newUserPage.fill('[name="password"]', 'SecurePass123!');
     await newUserPage.click('button:has-text("Complete Registration")');

     // Verify user redirected to dashboard
     await expect(newUserPage).toHaveURL('/dashboard');
   });
   ```

3. **Project Sharing Flow:**
   ```typescript
   test('Share project with department', async ({ page }) => {
     // Create project
     await page.goto('/projects');
     await page.click('button:has-text("New Project")');
     await page.fill('[name="name"]', 'Shared Project');
     await page.click('button:has-text("Create")');

     // Navigate to project settings
     await page.click('text=Shared Project');
     await page.click('a:has-text("Settings")');

     // Grant department access
     await page.click('button:has-text("Grant Access")');
     await page.selectOption('[name="department_id"]', 'engineering-dept-id');
     await page.selectOption('[name="access_level"]', 'edit');
     await page.click('button:has-text("Grant")');

     // Verify access granted
     await expect(page.locator('text=Engineering')).toBeVisible();
     await expect(page.locator('text=Editor')).toBeVisible();
   });
   ```

4. **Permission Enforcement Flow:**
   ```typescript
   test('Enforce view-only permission', async ({ page }) => {
     // Sign in as viewer
     await page.goto('/sign-in');
     await page.fill('[name="email"]', 'viewer@newco.com');
     await page.fill('[name="password"]', 'ViewerPass123!');
     await page.click('button[type="submit"]');

     // Navigate to shared project
     await page.goto('/projects/shared-project-id');

     // Verify edit button is hidden
     await expect(page.locator('button:has-text("Edit")')).not.toBeVisible();

     // Attempt direct navigation to edit page
     await page.goto('/projects/shared-project-id/edit');

     // Verify access denied
     await expect(page.locator('text=Permission denied')).toBeVisible();
   });
   ```

5. **Audit Log Flow:**
   ```typescript
   test('Audit log captures actions', async ({ page }) => {
     // Perform auditable action
     await page.goto('/projects');
     await page.click('button:has-text("New Project")');
     await page.fill('[name="name"]', 'Audit Test Project');
     await page.click('button:has-text("Create")');

     // Navigate to audit log
     await page.goto('/admin/audit');

     // Search for action
     await page.selectOption('[name="action"]', 'project.create');
     await page.fill('[name="search"]', 'Audit Test Project');

     // Verify audit entry exists
     await expect(page.locator('text=Audit Test Project')).toBeVisible();
     await expect(page.locator('text=project.create')).toBeVisible();
   });
   ```

---

### Performance Testing

**Load Test Scenarios:**

1. **Concurrent User Access:**
   - Simulate 100 concurrent users querying projects
   - Verify response time < 500ms for 95th percentile
   - Check database connection pool doesn't exhaust

2. **Audit Log Query:**
   - Query audit logs with 1M+ records
   - Verify pagination works efficiently
   - Check index usage with EXPLAIN ANALYZE

3. **Permission Check Performance:**
   - Benchmark `checkPermission` with complex role hierarchies
   - Target < 50ms for permission evaluation
   - Cache frequently-checked permissions

4. **RLS Policy Overhead:**
   - Compare query performance with/without RLS
   - Ensure RLS overhead < 10% for typical queries
   - Optimize policies with proper indexes

**Performance Test Script:**

```typescript
// tests/performance/permission-check.bench.ts

import { bench, describe } from 'vitest';
import { checkPermission } from '@/lib/services/permission-service';

describe('Permission Check Performance', () => {
  bench('Check company-level permission', async () => {
    await checkPermission('user-123', 'view');
  });

  bench('Check project-specific permission', async () => {
    await checkPermission('user-123', 'edit', 'project-456');
  });

  bench('Check permission with complex hierarchy', async () => {
    // User with 10+ roles across 3 levels
    await checkPermission('user-with-many-roles', 'approve', 'project-789');
  });
});
```

---

### Security Testing

**Security Test Cases:**

1. **RLS Bypass Attempts:**
   - Attempt to query other company's data via Supabase client
   - Verify empty results (not error) to prevent enumeration
   - Test with malformed UUIDs and SQL injection patterns

2. **Permission Escalation:**
   - Attempt to grant self admin permissions via API
   - Attempt to modify system roles
   - Verify server-side validation prevents escalation

3. **Audit Log Tampering:**
   - Attempt to UPDATE/DELETE audit logs
   - Verify triggers prevent modification
   - Test with service role key (should also be blocked)

4. **Session Hijacking:**
   - Test auth token expiration
   - Verify refresh token rotation
   - Check session invalidation on logout

**Penetration Testing Checklist:**

- [ ] SQL Injection (all input fields)
- [ ] XSS (stored and reflected)
- [ ] CSRF (all forms)
- [ ] Authorization bypass (direct object references)
- [ ] Mass assignment vulnerabilities
- [ ] Rate limiting on auth endpoints
- [ ] File upload vulnerabilities (if implemented)
- [ ] API endpoint enumeration
- [ ] JWT token manipulation

---

### Manual Testing Checklist

**User Management:**
- [ ] Create user with all required fields
- [ ] Invite user with email
- [ ] User accepts invitation and sets password
- [ ] Edit user profile (self and admin)
- [ ] Deactivate user
- [ ] Assign user to department
- [ ] Remove user from department
- [ ] Delete user (soft delete check)

**Role Management:**
- [ ] Create custom role with permissions
- [ ] Assign role to user at company level
- [ ] Assign role to user at department level
- [ ] Assign role to user at project level
- [ ] Edit role permissions
- [ ] Delete role (with user assignment warning)
- [ ] Verify system roles cannot be deleted

**Project Access:**
- [ ] Create project as user
- [ ] Share project with user (all access levels)
- [ ] Share project with department
- [ ] User views shared project
- [ ] User edits project with edit access
- [ ] User cannot edit project with view-only access
- [ ] Revoke project access
- [ ] Transfer project ownership

**Audit Log:**
- [ ] View audit log as admin
- [ ] Filter by user
- [ ] Filter by action type
- [ ] Filter by date range
- [ ] Export audit log to CSV
- [ ] View audit log details (before/after state)
- [ ] Verify non-admin cannot access audit log

**Multi-Tenant Isolation:**
- [ ] Create two companies
- [ ] Verify users cannot see each other's data
- [ ] Verify projects are isolated
- [ ] Verify audit logs are isolated
- [ ] Attempt cross-company access (should fail)

---

## Summary

This comprehensive specification provides a complete blueprint for implementing a production-ready User, Organization & Security system with the following key features:

### Core Capabilities Delivered

1. **Multi-Tenant Organization Hierarchy**
   - Companies with departments and users
   - Flexible department hierarchy
   - User group classification (Owner, Consultant, Designer, Contractor, Supplier)

2. **Role-Based Access Control**
   - Three-level role assignment (Company, Department, Individual)
   - Granular permissions (View, Upload, Edit, Approve, Comment, Delete, Admin)
   - Permission inheritance and conflict resolution

3. **Project-Level Access Control**
   - Owner-based access
   - Explicit sharing with users and departments
   - Hierarchical access levels (View → Upload → Edit → Approve → Admin)

4. **Comprehensive Audit Trail**
   - Immutable audit logs
   - Complete user action tracking
   - Export capabilities for compliance
   - Real-time activity feeds

5. **Zero-Trust Security**
   - Database-level RLS enforcement
   - Server-side permission validation
   - No client-side trust
   - Multi-layer defense

### Implementation Deliverables

- **10+ database tables** with complete schema and constraints
- **20+ RLS policies** for multi-tenant isolation
- **15+ server actions** for CRUD operations
- **10+ UI pages** for administration
- **5+ reusable components** for permissions/audit
- **100+ test cases** across unit/integration/e2e
- **Complete migration strategy** from single to multi-tenant

### Timeline: 14 Weeks

- **Weeks 1-2**: Database schema and core services
- **Weeks 3-4**: User and organization management
- **Weeks 5-6**: Role and permission management
- **Weeks 7-8**: Project access control
- **Weeks 9-10**: Audit and compliance features
- **Weeks 11-12**: Data migration and deployment
- **Weeks 13-14**: Performance optimization and polish

### Success Criteria

✅ Users see only their projects and authorized projects
✅ No security bypass vulnerabilities
✅ Clean separation of UI, actions, and database
✅ Comprehensive audit trail for all actions
✅ Sub-500ms response times for all queries
✅ 100% RLS policy coverage
✅ Zero data leakage between companies

This specification is ready for implementation by a development team and serves as the single source of truth for the User, Organization & Security system.
