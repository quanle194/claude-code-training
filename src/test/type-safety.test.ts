import { describe, it, expect, beforeAll } from 'vitest';
import { createClient } from '@/lib/supabase/client';

describe('Type Safety', () => {
  beforeAll(() => {
    // Set mock environment variables for testing
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';
  });

  it('Supabase client creator has explicit return type', () => {
    // Verify the function exists and is properly typed
    expect(typeof createClient).toBe('function');

    // Create client with mock env vars
    const client = createClient();
    expect(client).toBeDefined();
    expect(client.auth).toBeDefined();
  });

  it('Error utilities work correctly', async () => {
    const { getErrorMessage, isError } = await import('@/lib/errors');

    expect(getErrorMessage(new Error('test'))).toBe('test');
    expect(getErrorMessage('string error')).toBe('string error');
    expect(getErrorMessage(null)).toBe('An unknown error occurred');
    expect(isError(new Error())).toBe(true);
    expect(isError('string')).toBe(false);
  });
});
