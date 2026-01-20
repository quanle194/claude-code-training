# ADR-001: Project Management Feature Architecture

**Status**: Proposed
**Date**: 2026-01-20
**Deciders**: Development Team

## Summary

This ADR documents the architectural decisions for implementing a CRUD-based project management feature in KPOINT. Key decisions include using Supabase Row-Level Security (RLS) for authorization, Next.js Server Actions for mutations, offset-based pagination, and a clean three-layer architecture (UI / Server Actions / Database).

---

## Context

KPOINT is building a project management feature that allows authenticated users to create, read, update, and delete projects. The feature must:

- **Support CRUD operations** with full type safety
- **Enforce user-scoped data access** (users can only see/modify their own projects)
- **Handle pagination** for potentially large project lists
- **Validate input** on the server side before database writes
- **Follow existing patterns** established in the KPOINT codebase (Next.js 16 App Router, Supabase, TypeScript strict mode, arrow functions)
- **Maintain security** using zero-trust principles
- **Provide excellent developer experience** with clear separation of concerns

### Technical Constraints

- Next.js 16 with App Router (React Server Components by default)
- Supabase (PostgreSQL) for data persistence
- TypeScript strict mode enabled
- Existing auth infrastructure (middleware, RLS, session management)
- shadcn/ui + Tailwind CSS for UI components
- Arrow function convention for all functions
- No external state management libraries (leveraging React Server Components)

### Business Requirements

- Users must only access their own projects (multi-tenancy at user level)
- Projects should have basic metadata: name, description, timestamps
- Support for future expansion (tags, collaboration, etc.)
- Performance must be acceptable for users with hundreds of projects
- Feature must be production-ready with proper error handling

---

## Decision

We will implement the project management feature using the following architectural approach:

### 1. Database Schema with Row-Level Security

**Decision**: Use Supabase RLS policies for authorization instead of application-level checks.

**Implementation**:
```sql
-- Table structure
CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for performance
CREATE INDEX idx_projects_user_id ON projects(user_id);
CREATE INDEX idx_projects_created_at ON projects(created_at DESC);

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_updated_at
BEFORE UPDATE ON projects
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- RLS Policies
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own projects"
  ON projects FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own projects"
  ON projects FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own projects"
  ON projects FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own projects"
  ON projects FOR DELETE
  USING (auth.uid() = user_id);
```

**Rationale**:
- RLS enforces security at the database layer, eliminating an entire class of authorization bugs
- Defense-in-depth: even if application code has bugs, database prevents unauthorized access
- Leverages PostgreSQL's battle-tested security model
- Simplifies application code (no manual user_id filtering in queries)
- Better performance than application-level filtering (database can optimize)

### 2. Server Actions for Mutations

**Decision**: Use Next.js Server Actions instead of API routes for all data mutations.

**Implementation**:
```typescript
// src/actions/projects.ts
'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

const createProjectSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  description: z.string().max(500).optional(),
});

export const createProject = async (formData: FormData) => {
  const supabase = await createClient();

  // Check authentication
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return { error: 'Unauthorized' };
  }

  // Validate input
  const rawData = {
    name: formData.get('name'),
    description: formData.get('description'),
  };

  const validation = createProjectSchema.safeParse(rawData);
  if (!validation.success) {
    return { error: validation.error.errors[0].message };
  }

  // Insert with RLS enforcement
  const { data, error } = await supabase
    .from('projects')
    .insert({
      user_id: user.id,
      name: validation.data.name,
      description: validation.data.description,
    })
    .select()
    .single();

  if (error) {
    return { error: 'Failed to create project' };
  }

  revalidatePath('/projects');
  return { data };
};
```

**Rationale**:
- Server Actions are the recommended Next.js 16 pattern for mutations
- No need to define and maintain separate API routes
- Automatic CSRF protection
- Direct integration with React Server Components (no fetch required)
- Type-safe by default with TypeScript
- Simpler mental model: actions are just async functions
- Better integration with `revalidatePath` and `revalidateTag`

### 3. Offset-Based Pagination

**Decision**: Use offset-based pagination (LIMIT/OFFSET) over cursor-based pagination.

**Implementation**:
```typescript
// src/actions/projects.ts
export const getProjects = async (page: number = 1) => {
  const supabase = await createClient();
  const pageSize = 10;
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data, error, count } = await supabase
    .from('projects')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) {
    return { error: 'Failed to fetch projects' };
  }

  return {
    data,
    pagination: {
      page,
      pageSize,
      totalCount: count || 0,
      totalPages: Math.ceil((count || 0) / pageSize),
    },
  };
};
```

**Rationale**:
- Simpler implementation and debugging
- Users can jump to any page (better UX for browsing)
- Total count is meaningful and expected by users
- Page numbers in URL are shareable and bookmarkable
- Good enough performance for typical use cases (< 10,000 projects per user)
- Consistent with common UI patterns (page 1, 2, 3...)
- PostgreSQL optimizes OFFSET reasonably well with proper indexes

**Trade-off Acknowledgment**: For users with 10,000+ projects, OFFSET performance degrades. We accept this limitation as it's unlikely given the use case. If needed, we can migrate to cursor-based pagination later without breaking the UI contract.

### 4. Separate TypeScript Types and Zod Schemas

**Decision**: Maintain separate type definitions and validation schemas instead of deriving types from schemas.

**Implementation**:
```typescript
// src/types/project.ts
export type Project = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
};

export type CreateProjectInput = {
  name: string;
  description?: string;
};

export type UpdateProjectInput = Partial<CreateProjectInput>;

// src/lib/validations/project.ts
import { z } from 'zod';

export const createProjectSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100, 'Name too long'),
  description: z.string().max(500, 'Description too long').optional(),
});

export const updateProjectSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional(),
}).refine(data => Object.keys(data).length > 0, {
  message: 'At least one field must be provided',
});
```

**Rationale**:
- **Clear separation of concerns**: Types describe data shape, schemas describe validation rules
- **Better IDE experience**: Pure TypeScript types are more performant in editors
- **Flexibility**: Types can represent database state (with IDs, timestamps) while schemas validate input
- **Runtime vs compile-time**: Zod is for runtime validation; TypeScript is for compile-time safety
- **No coupling**: Can change validation rules without affecting type definitions
- **Explicit is better than implicit**: Developers see both the type contract and validation rules

**Alternative Considered**: Using `z.infer<typeof schema>` to derive types from Zod schemas. Rejected because it couples validation logic to type definitions and makes database types harder to represent.

### 5. Component Architecture: Server + Client Components

**Decision**: Use React Server Components by default, with Client Components only for interactive UI.

**Implementation Structure**:
```
src/
├── app/
│   └── (dashboard)/
│       └── projects/
│           ├── page.tsx                 # Server Component (default)
│           ├── [id]/
│           │   ├── page.tsx            # Server Component
│           │   └── edit/
│           │       └── page.tsx        # Server Component
│           └── new/
│               └── page.tsx            # Server Component
├── components/
│   └── projects/
│       ├── project-list.tsx            # Server Component
│       ├── project-card.tsx            # Server Component
│       ├── project-form.tsx            # Client Component (form interactions)
│       ├── delete-project-button.tsx   # Client Component (confirmation)
│       └── pagination.tsx              # Client Component (navigation)
├── actions/
│   └── projects.ts                     # Server Actions
├── types/
│   └── project.ts                      # TypeScript types
└── lib/
    └── validations/
        └── project.ts                  # Zod schemas
```

**Server Component Pattern**:
```typescript
// app/(dashboard)/projects/page.tsx
export const dynamic = 'force-dynamic';

import { getProjects } from '@/actions/projects';
import { ProjectList } from '@/components/projects/project-list';

type Props = {
  searchParams: Promise<{ page?: string }>;
};

const ProjectsPage = async ({ searchParams }: Props) => {
  const params = await searchParams;
  const page = Number(params.page) || 1;
  const result = await getProjects(page);

  if (result.error) {
    return <div>Error: {result.error}</div>;
  }

  return (
    <div>
      <h1>Projects</h1>
      <ProjectList
        projects={result.data}
        pagination={result.pagination}
      />
    </div>
  );
};

export default ProjectsPage;
```

**Client Component Pattern**:
```typescript
// components/projects/project-form.tsx
'use client';

import { useState, useTransition } from 'react';
import { createProject } from '@/actions/projects';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Props = {
  onSuccess?: () => void;
};

export const ProjectForm = ({ onSuccess }: Props) => {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (formData: FormData) => {
    startTransition(async () => {
      const result = await createProject(formData);
      if (result.error) {
        setError(result.error);
      } else {
        onSuccess?.();
      }
    });
  };

  return (
    <form action={handleSubmit}>
      <Input name="name" placeholder="Project name" required />
      <Input name="description" placeholder="Description" />
      {error && <p className="text-red-500">{error}</p>}
      <Button type="submit" disabled={isPending}>
        {isPending ? 'Creating...' : 'Create Project'}
      </Button>
    </form>
  );
};
```

**Rationale**:
- **Performance**: Server Components reduce JavaScript bundle size
- **Security**: Sensitive logic stays on the server
- **Data fetching**: Server Components can directly query database without API layer
- **SEO**: Content rendered on server
- **Follows Next.js 16 best practices**: RSC by default, client only when needed
- **Clear boundaries**: Interactive UI in client components, data fetching in server components

### 6. Error Handling Strategy

**Decision**: Use discriminated unions for Server Action responses with user-friendly error messages.

**Implementation**:
```typescript
// src/types/action-response.ts
export type ActionResponse<T> =
  | { data: T; error?: never }
  | { data?: never; error: string };

// src/actions/projects.ts
export const createProject = async (
  formData: FormData
): Promise<ActionResponse<Project>> => {
  try {
    const supabase = await createClient();

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return { error: 'You must be logged in to create a project' };
    }

    const rawData = {
      name: formData.get('name'),
      description: formData.get('description'),
    };

    const validation = createProjectSchema.safeParse(rawData);
    if (!validation.success) {
      return { error: validation.error.errors[0].message };
    }

    const { data, error } = await supabase
      .from('projects')
      .insert({
        user_id: user.id,
        ...validation.data,
      })
      .select()
      .single();

    if (error) {
      console.error('Database error:', error);
      return { error: 'Failed to create project. Please try again.' };
    }

    revalidatePath('/projects');
    return { data };
  } catch (error) {
    console.error('Unexpected error:', error);
    return { error: 'An unexpected error occurred' };
  }
};
```

**Rationale**:
- **Type-safe error handling**: TypeScript ensures errors are checked
- **User-friendly messages**: Never expose internal errors to users
- **Logging for debugging**: Console.error for server-side debugging
- **Consistent pattern**: All actions return the same response shape
- **No throwing**: Errors are values, making them explicit and harder to miss
- **Graceful degradation**: UI can always handle error state

### 7. Database Indexing Strategy

**Decision**: Create indexes on `user_id` and `created_at` columns.

**Rationale**:
- **user_id index**: Essential for RLS policy performance (every query filters by user_id)
- **created_at index (DESC)**: Optimizes default sort order (newest first)
- **Compound index not needed yet**: Separate indexes are sufficient for current queries
- **Future-proof**: Can add compound or partial indexes if query patterns evolve

### 8. Timestamp Management

**Decision**: Use PostgreSQL triggers for `updated_at` instead of application-level updates.

**Rationale**:
- **Consistency**: Impossible to forget updating the timestamp
- **Accuracy**: Database timestamp is authoritative
- **Simplicity**: No application code needed
- **Standard pattern**: Common PostgreSQL convention

---

## Consequences

### Positive Consequences

1. **Strong Security Foundation**
   - RLS provides defense-in-depth authorization
   - Zero-trust architecture: even compromised application code can't bypass database security
   - Audit trail is reliable (timestamps managed by database)

2. **Excellent Developer Experience**
   - Server Actions eliminate API route boilerplate
   - Type safety across the entire stack
   - Clear separation of concerns (UI, actions, database)
   - Arrow function convention makes code consistent

3. **Performance Benefits**
   - Server Components reduce client-side JavaScript
   - Database indexes optimize common queries
   - RLS policies are highly optimized by PostgreSQL
   - Minimal over-fetching (only needed columns selected)

4. **Maintainability**
   - Clear file structure and naming conventions
   - Validation logic centralized in Zod schemas
   - Types are explicit and self-documenting
   - Error handling is consistent

5. **Scalability**
   - RLS scales with PostgreSQL
   - Indexes support growth to thousands of projects per user
   - Server Components reduce client-side work as app grows
   - Clean architecture makes refactoring easier

6. **Alignment with Next.js Best Practices**
   - Follows Next.js 16 conventions (App Router, RSC, Server Actions)
   - Leverages framework capabilities (revalidatePath, dynamic routes)
   - Minimal client-side state management needed

### Negative Consequences

1. **Offset Pagination Limitations**
   - Performance degrades for users with 10,000+ projects
   - Database must scan and skip rows for high page numbers
   - **Mitigation**: Acceptable for MVP; can migrate to cursor-based pagination if needed

2. **Server Action Limitations**
   - No built-in rate limiting (must implement separately)
   - Error handling is less standardized than REST APIs
   - **Mitigation**: Add rate limiting middleware; use consistent error response pattern

3. **Type and Schema Duplication**
   - Types and schemas must be kept in sync manually
   - Potential for drift between validation rules and type definitions
   - **Mitigation**: Code reviews; consider future tooling to generate one from the other

4. **RLS Debugging Complexity**
   - RLS policy bugs can be harder to debug than application-level checks
   - Requires understanding of PostgreSQL security model
   - **Mitigation**: Comprehensive testing; clear RLS policy documentation

5. **Optimistic UI Challenges**
   - Server Actions don't natively support optimistic updates
   - May feel slower than traditional SPA mutations
   - **Mitigation**: Use `useTransition` for loading states; can add optimistic UI later with careful state management

### Neutral Consequences

1. **Learning Curve**
   - Team must understand Server Components, Server Actions, and RLS
   - Different from traditional SPA patterns
   - **Note**: One-time learning investment; pays dividends in long-term productivity

2. **Testing Strategy Required**
   - Server Actions need integration tests, not just unit tests
   - RLS policies require database testing
   - **Note**: Encourages better test coverage; Vitest is already configured

3. **Migration Path for Future Features**
   - Establishing patterns now that will be used throughout the app
   - Decisions here influence future feature development
   - **Note**: Clean architecture makes future changes manageable

---

## Alternatives Considered

### Alternative 1: API Routes Instead of Server Actions

**Description**: Use traditional Next.js API routes (`/api/projects`) with REST conventions.

**Pros**:
- More familiar pattern for developers from REST/SPA background
- Easier to integrate with external clients (mobile apps, third-party integrations)
- Built-in request/response objects with full control
- Standard HTTP status codes and headers

**Cons**:
- Boilerplate code for every endpoint (route handlers, request parsing, error handling)
- Requires separate fetch calls from client components
- No automatic CSRF protection
- Type safety requires additional tooling (tRPC, etc.)
- Separates mutations from UI more than necessary

**Reason for Rejection**: Server Actions are the idiomatic Next.js 16 approach for server mutations called from React components. They reduce boilerplate, provide better type safety, and integrate seamlessly with Server Components. API routes should be reserved for webhooks and external integrations.

### Alternative 2: Application-Level Authorization

**Description**: Check user permissions in application code instead of using RLS.

```typescript
// Example of rejected pattern
const getProjects = async (userId: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from('projects')
    .select()
    .eq('user_id', userId); // Manual filtering
};
```

**Pros**:
- More familiar to developers from traditional backend frameworks
- Easier to debug (authorization logic visible in code)
- More flexible for complex authorization rules

**Cons**:
- Easy to forget filtering in some queries (security vulnerability)
- No defense-in-depth (single layer of security)
- Must be applied consistently across all queries
- Cannot leverage database optimizations
- Requires middleware or manual checks in every function

**Reason for Rejection**: RLS provides inherently better security by enforcing authorization at the database layer. This follows the principle of defense-in-depth and eliminates an entire class of bugs where developers forget to add authorization checks. Supabase is designed around RLS, and fighting this pattern would be counterproductive.

### Alternative 3: Cursor-Based Pagination

**Description**: Use cursor-based pagination with keyset pagination technique.

```typescript
// Example of rejected pattern
const getProjects = async (cursor?: string) => {
  const query = supabase
    .from('projects')
    .select()
    .order('created_at', { ascending: false })
    .limit(10);

  if (cursor) {
    query.lt('created_at', cursor);
  }

  return query;
};
```

**Pros**:
- Better performance for very large datasets (no OFFSET scanning)
- Consistent results even with data changes between requests
- Scales to millions of rows efficiently
- No "disappearing items" problem when items are added/removed

**Cons**:
- Cannot jump to arbitrary pages (no page numbers)
- More complex implementation (encode cursor, handle edge cases)
- Total count is expensive to compute
- URLs are not shareable (opaque cursor tokens)
- UX is limited to next/previous navigation

**Reason for Rejection**: Offset-based pagination is simpler and provides better UX for the expected scale (< 10,000 projects per user). Users expect page numbers and the ability to jump to any page. The performance trade-off is acceptable for this use case. If we encounter performance issues in production, we can migrate to cursor-based pagination without breaking the UI contract (just change the implementation of the pagination component).

### Alternative 4: Deriving Types from Zod Schemas

**Description**: Use `z.infer<typeof schema>` as the single source of truth for types.

```typescript
// Example of rejected pattern
const projectSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

type Project = z.infer<typeof projectSchema>;
```

**Pros**:
- Single source of truth (DRY principle)
- Types and validation always in sync
- Less code duplication
- Popular pattern in some frameworks (tRPC, etc.)

**Cons**:
- Zod schemas become complex to represent database types
- Harder to distinguish between input validation and database representation
- Less performant for IDE type checking (Zod schemas are complex)
- Couples validation logic to type definitions
- Difficult to represent types that aren't validated (e.g., database responses with computed fields)

**Reason for Rejection**: Separating types and schemas provides better clarity and flexibility. Database types often differ from input types (e.g., input doesn't have `id` or timestamps). Keeping them separate makes the code more explicit and easier to understand. The small amount of duplication is worth the improved clarity and performance.

### Alternative 5: Client-Side Form Validation Only

**Description**: Validate forms only in client components with no server-side validation.

**Pros**:
- Immediate user feedback
- Better UX (no round-trip to server)
- Simpler server actions (no validation logic)

**Cons**:
- Trivial to bypass (anyone can POST to server actions)
- No protection against malicious clients
- No protection against bugs in client validation
- Data integrity depends on client code

**Reason for Rejection**: Server-side validation is non-negotiable for security and data integrity. Client-side validation is optional and only for UX. All user input must be validated on the server before touching the database.

### Alternative 6: Global State Management (Redux, Zustand)

**Description**: Use a state management library to cache and manage project data.

**Pros**:
- Optimistic updates are easier
- Can implement sophisticated caching strategies
- Familiar pattern for SPA developers
- Better support for real-time updates

**Cons**:
- Adds complexity and dependencies
- Requires cache invalidation logic
- Fights against Server Components paradigm
- More client-side JavaScript
- Must handle synchronization with server state

**Reason for Rejection**: Server Components eliminate the need for global state management in most cases. Data fetching happens on the server, and Server Actions automatically revalidate. This is simpler and more performant than maintaining client-side state. If optimistic updates become critical, we can add them selectively without a global state library.

---

## Implementation Notes

### Migration Path

1. **Phase 1: Database Setup**
   - Run migration to create `projects` table
   - Create indexes
   - Enable RLS and create policies
   - Test policies with different users

2. **Phase 2: Server Actions**
   - Implement CRUD server actions
   - Add Zod validation schemas
   - Test with Vitest (integration tests)

3. **Phase 3: UI Components**
   - Create server components for pages
   - Create client components for forms
   - Add shadcn/ui components as needed

4. **Phase 4: Testing & Polish**
   - Add error handling
   - Test pagination edge cases
   - Add loading states
   - Accessibility audit

### Testing Strategy

```typescript
// Integration test example for server actions
import { describe, it, expect, beforeEach } from 'vitest';
import { createProject, getProjects } from '@/actions/projects';

describe('Project Actions', () => {
  beforeEach(async () => {
    // Setup: Create test user and authenticate
  });

  it('should create project with valid data', async () => {
    const formData = new FormData();
    formData.set('name', 'Test Project');
    formData.set('description', 'Test Description');

    const result = await createProject(formData);
    expect(result.error).toBeUndefined();
    expect(result.data?.name).toBe('Test Project');
  });

  it('should reject creation with invalid data', async () => {
    const formData = new FormData();
    formData.set('name', ''); // Invalid: empty name

    const result = await createProject(formData);
    expect(result.error).toBeDefined();
  });

  it('should return user-scoped projects only', async () => {
    // Test RLS isolation
  });
});
```

### Security Checklist

- [ ] RLS policies tested for all CRUD operations
- [ ] RLS policies prevent cross-user data access
- [ ] Server-side validation on all inputs
- [ ] User authentication checked in all server actions
- [ ] SQL injection prevented (Supabase query builder used)
- [ ] XSS prevented (React escapes by default)
- [ ] CSRF protection (Server Actions provide this)
- [ ] Error messages don't leak sensitive information

### Performance Checklist

- [ ] Indexes created on `user_id` and `created_at`
- [ ] Only necessary columns selected in queries
- [ ] Pagination limits result set size
- [ ] Server Components used to minimize client JavaScript
- [ ] `revalidatePath` used appropriately (not over-invalidating)

### Accessibility Checklist

- [ ] Forms have proper labels
- [ ] Error messages are associated with form fields
- [ ] Loading states are communicated to screen readers
- [ ] Keyboard navigation works for all interactions
- [ ] Focus management after actions

---

## References

- [Next.js Server Actions Documentation](https://nextjs.org/docs/app/building-your-application/data-fetching/server-actions-and-mutations)
- [Supabase Row Level Security Guide](https://supabase.com/docs/guides/auth/row-level-security)
- [PostgreSQL RLS Documentation](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- [Zod Documentation](https://zod.dev/)
- [React Server Components RFC](https://github.com/reactjs/rfcs/blob/main/text/0188-server-components.md)
- [KPOINT CLAUDE.md](../../CLAUDE.md) - Project conventions and patterns

---

## Future Considerations

### Potential Enhancements (Out of Scope for MVP)

1. **Real-time Collaboration**
   - Use Supabase Realtime subscriptions for live updates
   - Requires client-side state management for real-time data

2. **Advanced Search and Filtering**
   - Full-text search on project name/description
   - Filter by date ranges, tags, status
   - May require additional indexes or PostgreSQL full-text search

3. **Cursor-Based Pagination**
   - Migrate if offset pagination becomes a performance bottleneck
   - Implement "Load More" pattern instead of page numbers

4. **Optimistic Updates**
   - Add optimistic UI for create/update/delete operations
   - Requires client-side state management with rollback capability

5. **Bulk Operations**
   - Bulk delete, bulk archive, etc.
   - Requires transaction support and careful error handling

6. **Project Templates**
   - Pre-defined project structures
   - Requires additional schema design

7. **Collaboration Features**
   - Share projects with other users
   - Requires more complex RLS policies and permission system

8. **Audit Log**
   - Track all changes to projects
   - Requires additional audit table and triggers

### Decision Review Triggers

This ADR should be reviewed if:

- User reports indicate pagination performance issues with large datasets
- Requirements change to support project collaboration (multi-user access)
- External API access to projects is required
- Real-time updates become a critical feature
- New team members struggle with Server Actions pattern

---

## Appendix: Complete Schema Migration

```sql
-- Migration: 001_create_projects_table.sql

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create projects table
CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) > 0 AND char_length(name) <= 100),
  description TEXT CHECK (char_length(description) <= 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_projects_user_id
  ON projects(user_id);

CREATE INDEX IF NOT EXISTS idx_projects_created_at
  ON projects(created_at DESC);

-- Create trigger function for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger
DROP TRIGGER IF EXISTS set_updated_at ON projects;
CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON projects
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Enable Row Level Security
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view own projects" ON projects;
DROP POLICY IF EXISTS "Users can insert own projects" ON projects;
DROP POLICY IF EXISTS "Users can update own projects" ON projects;
DROP POLICY IF EXISTS "Users can delete own projects" ON projects;

-- Create RLS policies
CREATE POLICY "Users can view own projects"
  ON projects
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own projects"
  ON projects
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own projects"
  ON projects
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own projects"
  ON projects
  FOR DELETE
  USING (auth.uid() = user_id);

-- Grant permissions (Supabase handles this automatically, but explicit for documentation)
-- GRANT SELECT, INSERT, UPDATE, DELETE ON projects TO authenticated;
-- GRANT USAGE ON SEQUENCE projects_id_seq TO authenticated;

COMMENT ON TABLE projects IS 'User projects with RLS enforcement';
COMMENT ON COLUMN projects.user_id IS 'Owner of the project (FK to auth.users)';
COMMENT ON COLUMN projects.name IS 'Project name (1-100 characters)';
COMMENT ON COLUMN projects.description IS 'Optional project description (max 500 characters)';
```

---

## Appendix: Complete Type Definitions

```typescript
// src/types/project.ts

/**
 * Project entity as stored in the database
 */
export type Project = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
};

/**
 * Input for creating a new project
 */
export type CreateProjectInput = {
  name: string;
  description?: string;
};

/**
 * Input for updating an existing project
 */
export type UpdateProjectInput = {
  name?: string;
  description?: string;
};

/**
 * Pagination metadata
 */
export type PaginationMeta = {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
};

/**
 * Paginated response
 */
export type PaginatedResponse<T> = {
  data: T[];
  pagination: PaginationMeta;
};
```

```typescript
// src/types/action-response.ts

/**
 * Discriminated union for Server Action responses
 * Ensures type-safe error handling
 */
export type ActionResponse<T> =
  | { data: T; error?: never }
  | { data?: never; error: string };
```

---

## Appendix: Validation Schemas

```typescript
// src/lib/validations/project.ts
import { z } from 'zod';

/**
 * Validation schema for creating a project
 */
export const createProjectSchema = z.object({
  name: z
    .string()
    .min(1, 'Project name is required')
    .max(100, 'Project name must be less than 100 characters')
    .trim(),
  description: z
    .string()
    .max(500, 'Description must be less than 500 characters')
    .trim()
    .optional()
    .or(z.literal('')),
});

/**
 * Validation schema for updating a project
 */
export const updateProjectSchema = z
  .object({
    name: z
      .string()
      .min(1, 'Project name is required')
      .max(100, 'Project name must be less than 100 characters')
      .trim()
      .optional(),
    description: z
      .string()
      .max(500, 'Description must be less than 500 characters')
      .trim()
      .optional()
      .or(z.literal('')),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

/**
 * Validation schema for project ID parameter
 */
export const projectIdSchema = z.string().uuid('Invalid project ID format');
```

---

## Document Metadata

**Created**: 2026-01-20
**Last Updated**: 2026-01-20
**Version**: 1.0.0
**Recommended Storage**: `/docs/adr/001-project-management-architecture.md`

**Next Steps**:
1. Review ADR with team and gather feedback
2. Update status to "Accepted" after team approval
3. Create GitHub issues for implementation phases
4. Begin Phase 1 (Database Setup) implementation
5. Document any deviations from this ADR in future ADRs
