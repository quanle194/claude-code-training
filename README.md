# KPOINT – Assists Project Stakeholders

A production-ready SaaS starter built with modern web technologies, featuring authentication, protected routes, and a clean dashboard interface.

## Tech Stack

- **Framework**: Next.js 16 (App Router, TypeScript)
- **Authentication & Database**: Supabase
- **Styling**: Tailwind CSS + shadcn/ui
- **Code Quality**: ESLint + Prettier
- **Testing**: Vitest + Testing Library

## Features

- SSR-safe Supabase authentication
- Protected dashboard routes with middleware
- Email/password authentication with email confirmation
- Clean, responsive UI with shadcn/ui components
- TypeScript for type safety
- Production-ready folder structure

## Getting Started

### Prerequisites

- Node.js 20+ installed
- A Supabase account and project

### 1. Clone and Install

```bash
npm install
```

### 2. Set Up Supabase

1. Create a new project at [supabase.com](https://supabase.com)
2. Go to Project Settings → API
3. Copy your project URL and anon key

### 3. Configure Environment Variables

Create a `.env.local` file in the root directory:

```bash
cp .env.local.example .env.local
```

Update the values:

```env
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

### 4. Configure Supabase Authentication

In your Supabase dashboard:

1. Go to Authentication → URL Configuration
2. Add your site URL: `http://localhost:3000` (for development)
3. Add redirect URLs:
   - `http://localhost:3000/auth/callback`
   - Your production URL when deploying

### 5. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm start` - Start production server
- `npm run lint` - Run ESLint
- `npm run format` - Format code with Prettier
- `npm run format:check` - Check code formatting
- `npm test` - Run tests with Vitest
- `npm run test:ui` - Run tests with UI

## Project Structure

```
src/
├── app/
│   ├── (auth)/              # Auth route group
│   │   ├── sign-in/         # Sign in page
│   │   ├── sign-up/         # Sign up page
│   │   └── layout.tsx       # Auth layout
│   ├── (dashboard)/         # Dashboard route group
│   │   ├── dashboard/       # Dashboard page
│   │   └── layout.tsx       # Dashboard layout (protected)
│   ├── auth/
│   │   └── callback/        # Supabase auth callback
│   ├── layout.tsx           # Root layout
│   ├── page.tsx             # Landing page
│   └── globals.css          # Global styles
├── components/
│   ├── ui/                  # shadcn/ui components
│   ├── auth/                # Auth form components
│   └── layout/              # Layout components
├── lib/
│   ├── supabase/            # Supabase clients
│   │   ├── client.ts        # Browser client
│   │   ├── server.ts        # Server client
│   │   └── middleware.ts    # Middleware helper
│   └── utils.ts             # Utility functions
├── test/
│   └── setup.ts             # Test setup
└── middleware.ts            # Next.js middleware
```

## Authentication Flow

1. **Sign Up**: Users register with email/password → receive confirmation email
2. **Email Confirmation**: Click link → redirected to `/auth/callback` → session created
3. **Sign In**: Users sign in with credentials → redirected to dashboard
4. **Protected Routes**: Middleware checks auth status, redirects if needed
5. **Sign Out**: Clear session → redirect to sign-in page

## Deployment

### Deploy to Vercel

1. Push your code to GitHub
2. Import project in Vercel
3. Add environment variables in project settings
4. Deploy

Update Supabase redirect URLs with your production domain.

## Next Steps

- Set up your database schema in Supabase
- Add more pages and features to the dashboard
- Customize the UI theme in `tailwind.config.ts`
- Add more shadcn/ui components as needed
- Configure email templates in Supabase

## License

MIT
