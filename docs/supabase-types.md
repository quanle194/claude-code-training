# Supabase Type Generation

This guide explains how to generate TypeScript types from your Supabase database schema for type-safe database queries.

## Prerequisites

- A Supabase project with database tables defined
- Supabase CLI installed (`npm install -D supabase`)
- Project linked to your Supabase instance

## Installation

Install the Supabase CLI as a dev dependency:

```bash
npm install -D supabase
```

## Linking Your Project

Link your local project to your Supabase project:

```bash
npx supabase link --project-ref your-project-ref
```

You can find your project ref in your Supabase dashboard URL: `https://supabase.com/dashboard/project/[project-ref]`

## Generating Types

Once your database schema is set up in Supabase, generate TypeScript types:

```bash
npx supabase gen types typescript --linked > src/types/supabase.ts
```

This command:
1. Connects to your linked Supabase project
2. Reads your database schema
3. Generates TypeScript types
4. Outputs them to `src/types/supabase.ts`

## Using Generated Types

Update your Supabase client creators to use the generated types:

### Browser Client (`src/lib/supabase/client.ts`)

```typescript
import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '@/types/supabase';

export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
```

### Server Client (`src/lib/supabase/server.ts`)

```typescript
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { Database } from '@/types/supabase';

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        // ... existing cookie configuration
      },
    }
  );
}
```

### Middleware Client (`src/lib/supabase/middleware.ts`)

```typescript
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import type { Database } from '@/types/supabase';

export async function updateSession(request: NextRequest) {
  // ...
  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        // ... existing cookie configuration
      },
    }
  );
  // ...
}
```

## Type-Safe Queries

With generated types, your database queries become fully type-safe:

```typescript
// The types know your table structure
const { data, error } = await supabase
  .from('users')
  .select('id, email, created_at')
  .eq('id', userId);

// `data` is typed as: { id: string, email: string, created_at: string }[] | null
```

## Keeping Types in Sync

After modifying your database schema:

1. Apply migrations in Supabase
2. Re-run the type generation command:
   ```bash
   npx supabase gen types typescript --linked > src/types/supabase.ts
   ```
3. Rebuild your project to catch any type errors

## Alternative: Local Development

For local development with Supabase:

```bash
# Start local Supabase
npx supabase start

# Generate types from local instance
npx supabase gen types typescript --local > src/types/supabase.ts
```

## Resources

- [Supabase CLI Documentation](https://supabase.com/docs/guides/cli)
- [Generating Types Documentation](https://supabase.com/docs/guides/api/rest/generating-types)
- [TypeScript Support in Supabase](https://supabase.com/docs/reference/javascript/typescript-support)
