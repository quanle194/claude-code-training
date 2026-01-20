/**
 * Placeholder database types
 *
 * To generate real types from your Supabase database:
 * 1. Set up your Supabase database schema
 * 2. Install: npm install -D supabase
 * 3. Link: npx supabase link --project-ref your-project-ref
 * 4. Generate: npx supabase gen types typescript --linked > src/types/supabase.ts
 *
 * See docs/supabase-types.md for detailed instructions
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: Record<string, never>;
    // Add your tables here as you create them in Supabase
    // Example:
    // Tables: {
    //   users: {
    //     Row: {
    //       id: string;
    //       email: string;
    //       created_at: string;
    //     };
    //     Insert: {
    //       id?: string;
    //       email: string;
    //       created_at?: string;
    //     };
    //     Update: {
    //       id?: string;
    //       email?: string;
    //       created_at?: string;
    //     };
    //   };
    // };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
  };
}
