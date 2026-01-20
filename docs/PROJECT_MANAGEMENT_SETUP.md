# Project Management Feature - Setup Guide

This document provides setup instructions and an overview of the complete project management feature implementation.

## Overview

The project management feature allows authenticated users to create, read, update, and delete (CRUD) projects with full type safety, server-side validation, and Row-Level Security (RLS) enforcement.

## Architecture

- **Database Layer**: PostgreSQL with Row-Level Security (RLS) policies
- **Server Actions**: Next.js Server Actions for all mutations
- **Type Safety**: TypeScript strict mode with separated types and validation schemas
- **UI Components**: React Server Components (default) with Client Components for interactivity
- **Pagination**: Offset-based pagination (10 items per page)
- **Validation**: Zod schemas for runtime validation

## Setup Instructions

### 1. Database Migration

Run the Supabase migration to create the projects table:

```bash
# Using Supabase CLI
supabase migration up

# Or manually execute the SQL file in Supabase Dashboard
# File: supabase/migrations/20260120000001_create_projects_table.sql
```

The migration will:
- Create the `projects` table with proper constraints
- Add indexes on `user_id` and `created_at` for performance
- Enable Row-Level Security (RLS)
- Create RLS policies for SELECT, INSERT, UPDATE, DELETE
- Add trigger for automatic `updated_at` timestamp

### 2. Verify Installation

All required dependencies are already installed:
- ✅ `zod` - Runtime validation
- ✅ `@radix-ui/react-dialog` - Dialog primitives
- ✅ `@radix-ui/react-alert-dialog` - Alert dialog primitives

All required shadcn/ui components are installed:
- ✅ `button`
- ✅ `card`
- ✅ `input`
- ✅ `label`
- ✅ `textarea`
- ✅ `dialog`
- ✅ `alert-dialog`

## File Structure

```
/Users/quanlv/syncoms/claude-code-training/
├── supabase/
│   └── migrations/
│       └── 20260120000001_create_projects_table.sql
├── src/
│   ├── actions/
│   │   └── project-actions.ts                    # Server Actions (CRUD)
│   ├── types/
│   │   ├── project.ts                            # TypeScript types
│   │   └── action-response.ts                    # ActionResponse type
│   ├── lib/
│   │   └── validations/
│   │       └── project-validation.ts             # Zod schemas
│   ├── components/
│   │   └── projects/
│   │       ├── project-card.tsx                  # Project card (server)
│   │       ├── project-list.tsx                  # Project list (server)
│   │       ├── project-form.tsx                  # Project form (client)
│   │       ├── project-pagination.tsx            # Pagination (client)
│   │       ├── project-empty-state.tsx           # Empty state (server)
│   │       └── delete-project-dialog.tsx         # Delete dialog (client)
│   └── app/
│       └── (dashboard)/
│           └── projects/
│               ├── page.tsx                      # List page
│               ├── new/
│               │   └── page.tsx                  # Create page
│               └── [id]/
│                   ├── page.tsx                  # Detail page
│                   └── edit/
│                       └── page.tsx              # Edit page
└── docs/
    ├── adr/
    │   └── 001-project-management-architecture.md
    └── PROJECT_MANAGEMENT_SETUP.md
```

## Features Implemented

### 1. Database Schema
- ✅ Projects table with RLS policies
- ✅ Indexes for performance optimization
- ✅ Automatic `updated_at` trigger
- ✅ Constraints for name (1-100 chars) and description (max 500 chars)

### 2. Server Actions
- ✅ `getProjects(page)` - Fetch paginated projects
- ✅ `getProject(id)` - Fetch single project
- ✅ `createProject(input)` - Create new project
- ✅ `updateProject(id, input)` - Update existing project
- ✅ `deleteProject(id)` - Delete project
- ✅ All actions with authentication checks
- ✅ All actions with validation
- ✅ All actions with error handling
- ✅ Path revalidation after mutations

### 3. Type Safety
- ✅ `Project` type for database entity
- ✅ `CreateProjectInput` type for creation
- ✅ `UpdateProjectInput` type for updates
- ✅ `PaginationMeta` type for pagination metadata
- ✅ `ActionResponse<T>` discriminated union for server action responses

### 4. Validation
- ✅ `createProjectSchema` - Validates project creation
- ✅ `updateProjectSchema` - Validates project updates (at least one field required)
- ✅ `projectIdSchema` - Validates UUID format
- ✅ `pageSchema` - Validates pagination parameters

### 5. UI Components

#### Server Components
- ✅ `ProjectCard` - Displays project summary with link to details
- ✅ `ProjectList` - Renders grid of projects with pagination
- ✅ `ProjectEmptyState` - Shown when user has no projects

#### Client Components
- ✅ `ProjectForm` - Form for creating/editing projects with validation
- ✅ `ProjectPagination` - Pagination controls with URL parameters
- ✅ `DeleteProjectDialog` - Confirmation dialog for deletion

### 6. Pages (Routes)
- ✅ `/projects` - List all projects (paginated)
- ✅ `/projects/new` - Create new project
- ✅ `/projects/[id]` - View project details
- ✅ `/projects/[id]/edit` - Edit project

All pages:
- Export `dynamic = 'force-dynamic'` to prevent static generation
- Handle authentication via middleware
- Show appropriate error states
- Use proper loading states

## Usage Examples

### Creating a Project

Navigate to `/projects/new` or click "Create Project" button:

```typescript
// User fills form:
// - Name: "Website Redesign"
// - Description: "Redesign company website with modern UI"

// On submit, calls createProject server action:
const result = await createProject({
  name: "Website Redesign",
  description: "Redesign company website with modern UI"
});

// Redirects to /projects on success
```

### Viewing Projects

Navigate to `/projects` to see paginated list:

```typescript
// Server component fetches projects:
const result = await getProjects(1);

// Renders:
// - Grid of project cards
// - Pagination controls
// - "Create Project" button
```

### Updating a Project

Navigate to `/projects/[id]/edit`:

```typescript
// Server component fetches project data:
const result = await getProject(id);

// Renders form with pre-filled data
// On submit, calls updateProject:
const result = await updateProject(id, {
  name: "Updated Name"
});

// Redirects to /projects/[id] on success
```

### Deleting a Project

On project detail page, click "Delete Project":

```typescript
// Shows confirmation dialog
// On confirm, calls deleteProject:
const result = await deleteProject(id);

// Redirects to /projects on success
```

## Security Features

### Row-Level Security (RLS)
All database queries are automatically filtered by `user_id`:

```sql
-- SELECT policy
CREATE POLICY "Users can view own projects"
  ON projects FOR SELECT
  USING (auth.uid() = user_id);

-- INSERT policy
CREATE POLICY "Users can insert own projects"
  ON projects FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- UPDATE policy
CREATE POLICY "Users can update own projects"
  ON projects FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- DELETE policy
CREATE POLICY "Users can delete own projects"
  ON projects FOR DELETE
  USING (auth.uid() = user_id);
```

### Server-Side Validation
All inputs are validated on the server before database writes:

```typescript
// Example: Creating a project
const validation = createProjectSchema.safeParse(input);
if (!validation.success) {
  return { error: validation.error.errors[0].message };
}
```

### Authentication Checks
All server actions verify user authentication:

```typescript
const { data: { user }, error: authError } = await supabase.auth.getUser();
if (authError || !user) {
  return { error: 'You must be logged in...' };
}
```

## Testing the Feature

### Manual Testing Checklist

1. **Authentication**
   - [ ] Unauthenticated users are redirected to sign-in
   - [ ] Authenticated users can access all project pages

2. **Create Project**
   - [ ] Form validates required name field
   - [ ] Form accepts optional description
   - [ ] Form shows loading state during creation
   - [ ] Success: redirects to projects list
   - [ ] Error: shows error message

3. **List Projects**
   - [ ] Shows empty state when no projects exist
   - [ ] Shows project cards when projects exist
   - [ ] Pagination appears when > 10 projects
   - [ ] "Create Project" button is visible

4. **View Project**
   - [ ] Shows all project details
   - [ ] Shows formatted timestamps
   - [ ] "Edit" button navigates to edit page
   - [ ] "Delete" button shows confirmation dialog
   - [ ] Invalid ID returns 404

5. **Update Project**
   - [ ] Form is pre-filled with existing data
   - [ ] Form validates input
   - [ ] Success: redirects to detail page
   - [ ] Error: shows error message

6. **Delete Project**
   - [ ] Confirmation dialog shows project name
   - [ ] Cancel button closes dialog without deleting
   - [ ] Delete button removes project
   - [ ] Success: redirects to projects list

7. **Pagination**
   - [ ] Page numbers are clickable
   - [ ] Previous/Next buttons work correctly
   - [ ] URL updates with page parameter
   - [ ] Direct URL navigation works (e.g., /projects?page=2)
   - [ ] Invalid page numbers are handled gracefully

8. **Data Isolation (Multi-tenancy)**
   - [ ] Users only see their own projects
   - [ ] Users cannot access other users' project URLs
   - [ ] RLS policies prevent unauthorized access

## API Reference

### Server Actions

#### `getProjects(page: number)`
Fetches paginated list of projects for authenticated user.

**Parameters:**
- `page` (number): Page number (1-indexed, default: 1)

**Returns:**
```typescript
ActionResponse<PaginatedResponse<Project>>
```

**Example:**
```typescript
const result = await getProjects(1);
if (result.data) {
  console.log(result.data.data); // Array of projects
  console.log(result.data.pagination); // Pagination metadata
}
```

#### `getProject(id: string)`
Fetches a single project by ID.

**Parameters:**
- `id` (string): Project UUID

**Returns:**
```typescript
ActionResponse<Project>
```

**Example:**
```typescript
const result = await getProject('uuid-here');
if (result.data) {
  console.log(result.data.name);
}
```

#### `createProject(input: CreateProjectInput)`
Creates a new project for authenticated user.

**Parameters:**
- `input.name` (string, required): Project name (1-100 chars)
- `input.description` (string, optional): Project description (max 500 chars)

**Returns:**
```typescript
ActionResponse<Project>
```

**Example:**
```typescript
const result = await createProject({
  name: "My Project",
  description: "Project description"
});
```

#### `updateProject(id: string, input: UpdateProjectInput)`
Updates an existing project.

**Parameters:**
- `id` (string): Project UUID
- `input.name` (string, optional): Updated name
- `input.description` (string, optional): Updated description

**Returns:**
```typescript
ActionResponse<Project>
```

**Example:**
```typescript
const result = await updateProject(id, {
  name: "Updated Name"
});
```

#### `deleteProject(id: string)`
Deletes a project.

**Parameters:**
- `id` (string): Project UUID

**Returns:**
```typescript
ActionResponse<{ success: true }>
```

**Example:**
```typescript
const result = await deleteProject(id);
if (result.data) {
  console.log('Deleted successfully');
}
```

## Performance Considerations

### Database Indexes
- `idx_projects_user_id` - Optimizes user-scoped queries (used by RLS)
- `idx_projects_created_at` - Optimizes default sort order (newest first)

### Pagination
- Page size: 10 items per page
- Total count is fetched efficiently using `count: 'exact'`
- Offset-based pagination is suitable for < 10,000 projects per user

### Server Components
- Project list and cards are server components (no JavaScript sent to client)
- Only interactive components (forms, dialogs, pagination) are client components
- Reduces bundle size and improves initial load time

## Troubleshooting

### Migration Issues

**Error: "relation 'projects' already exists"**
- The migration is idempotent and uses `IF NOT EXISTS`
- Safe to re-run if needed

**Error: "uuid-ossp extension not available"**
- Most Supabase projects have this enabled by default
- If not, enable it manually: `CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`

### RLS Policy Issues

**Error: "new row violates row-level security policy"**
- Ensure user is authenticated
- Verify `user_id` matches authenticated user
- Check RLS policies are created correctly

**Users can see other users' projects**
- Verify RLS is enabled: `ALTER TABLE projects ENABLE ROW LEVEL SECURITY;`
- Verify policies use `auth.uid() = user_id`

### Validation Errors

**Error: "Project name is required"**
- Name field cannot be empty
- Ensure form passes non-empty string

**Error: "At least one field must be provided for update"**
- Update action requires at least one field
- Pass either `name` or `description` (or both)

## Next Steps

### Potential Enhancements

1. **Search and Filtering**
   - Add search by name/description
   - Filter by date range
   - Sort by name, date, etc.

2. **Bulk Operations**
   - Select multiple projects
   - Bulk delete
   - Bulk archive

3. **Project Templates**
   - Create projects from templates
   - Save projects as templates

4. **Collaboration**
   - Share projects with other users
   - Assign roles (owner, editor, viewer)
   - Activity log

5. **Tags/Categories**
   - Add tags to projects
   - Filter by tags
   - Tag management

6. **Real-time Updates**
   - Use Supabase Realtime subscriptions
   - Show live updates when projects change

7. **Export/Import**
   - Export projects as JSON/CSV
   - Import projects from file

## References

- [ADR-001: Project Management Architecture](/Users/quanlv/syncoms/claude-code-training/docs/adr/001-project-management-architecture.md)
- [Next.js Server Actions](https://nextjs.org/docs/app/building-your-application/data-fetching/server-actions-and-mutations)
- [Supabase RLS](https://supabase.com/docs/guides/auth/row-level-security)
- [Zod Documentation](https://zod.dev/)
- [KPOINT CLAUDE.md](/Users/quanlv/syncoms/claude-code-training/CLAUDE.md)

---

**Implementation Date**: 2026-01-20
**Status**: Complete ✅
**Version**: 1.0.0
