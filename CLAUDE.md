# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

KPOINT is a production-ready SaaS starter built with Next.js 16 (App Router), Supabase, TypeScript, Tailwind CSS, and shadcn/ui. It provides authentication scaffolding and a dashboard structure for building SaaS applications.

## Development Commands

### Build & Run
```bash
npm run dev          # Start development server (http://localhost:3000)
npm run build        # Build for production
npm start            # Start production server
```

### Code Quality
```bash
npm run lint         # Run ESLint
npm run format       # Format code with Prettier
npm run format:check # Check code formatting without changes
```

### Testing
```bash
npm test             # Run tests with Vitest
npm run test:ui      # Run tests with Vitest UI
```

## Architecture Overview

### Route Structure

The app uses Next.js App Router with route groups for clean separation:

- **(auth)** route group: Unauthenticated pages (sign-in, sign-up) with centered layout
- **(dashboard)** route group: Protected pages with header and authenticated layout
- **auth/callback**: Server route for handling Supabase auth callbacks

Route groups (folders in parentheses) don't affect the URL path but allow different layouts.

### Supabase Architecture

Three distinct Supabase clients for different contexts:

1. **`lib/supabase/client.ts`**: Browser client for client components
   - Uses `createBrowserClient` from `@supabase/ssr`
   - Manages auth state on the client side

2. **`lib/supabase/server.ts`**: Server client for server components and server actions
   - Uses `createServerClient` from `@supabase/ssr`
   - Integrates with Next.js cookies API
   - Async function returns configured client

3. **`lib/supabase/middleware.ts`**: Middleware helper
   - Updates session in middleware context
   - Handles auth redirects (protects routes, redirects authenticated users from auth pages)

### Authentication Flow

1. User signs up → Supabase sends confirmation email
2. User clicks email link → redirected to `/auth/callback` → session established
3. Middleware (`src/middleware.ts`) checks auth on every request:
   - Unauthenticated users accessing protected routes → redirect to `/sign-in`
   - Authenticated users accessing auth pages → redirect to `/dashboard`
4. Dashboard layout (`app/(dashboard)/layout.tsx`) performs server-side auth check

### Component Structure

- **`components/ui/`**: shadcn/ui primitives (button, input, card, etc.)
- **`components/auth/`**: Auth-specific forms (sign-in-form, sign-up-form)
- **`components/layout/`**: Layout components (dashboard-header)

## Key Patterns

### Adding Protected Routes

1. Create route under `app/(dashboard)/` to inherit protected layout
2. Add `export const dynamic = 'force-dynamic';` to prevent static generation issues
3. Layout automatically checks authentication server-side
4. Middleware provides additional protection at the edge

Example:
```typescript
// app/(dashboard)/new-page/page.tsx
export const dynamic = 'force-dynamic';

const NewPage = async () => {
  const supabase = await createClient();
  // Your page code
};

export default NewPage;
```

### Adding Supabase Database Queries

**In Server Components:**
```typescript
import { createClient } from '@/lib/supabase/server';

const supabase = await createClient();
const { data } = await supabase.from('table').select();
```

**In Client Components:**
```typescript
'use client';
import { createClient } from '@/lib/supabase/client';

const supabase = createClient();
const { data } = await supabase.from('table').select();
```

### Adding shadcn/ui Components

```bash
npx shadcn@latest add [component-name]
```

Components are added to `src/components/ui/` and can be imported directly.

## Environment Variables

Required variables (see `.env.local.example`):

- `NEXT_PUBLIC_SUPABASE_URL`: Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Supabase anonymous key

Setup:
```bash
cp .env.local.example .env.local
# Then update with actual Supabase credentials from project settings
```

## Testing

- Vitest configured for component testing
- Test setup in `src/test/setup.ts`
- Testing Library for React component testing
- jsdom environment for DOM simulation

## Code Style

- ESLint with Next.js config + Prettier integration
- Flat config format (`eslint.config.mjs`)
- Single quotes, semicolons, 2-space indentation
- Tailwind for styling (avoid custom CSS when possible)
- **Always use arrow functions** for all function declarations

### Arrow Function Convention

All functions in this project should use arrow function syntax:

```typescript
// ✅ Correct - Arrow function
export const createClient = (): SupabaseClient => {
  return createBrowserClient(/* ... */);
};

// ❌ Incorrect - Function declaration
export function createClient(): SupabaseClient {
  return createBrowserClient(/* ... */);
}

// ✅ Correct - Arrow function for React components
export const Button = ({ className, ...props }: ButtonProps) => {
  return <button className={className} {...props} />;
};

// ❌ Incorrect - Function declaration for React components
export function Button({ className, ...props }: ButtonProps) {
  return <button className={className} {...props} />;
}
```

## Important Notes

- Always use the appropriate Supabase client (server vs client)
- Server components are async when using Supabase server client
- Middleware runs on every request matching the configured matcher
- shadcn/ui components use Tailwind CSS v4
- TypeScript is strict mode enabled
- All pages using Supabase should export `dynamic = 'force-dynamic'` to avoid build-time errors
- `.env.local` is gitignored; use `.env.local.example` as template

## Known Issues

- Next.js 16 shows deprecation warning for "middleware" file convention (recommends "proxy" instead). Current implementation works correctly; can be updated when Next.js documentation stabilizes.
