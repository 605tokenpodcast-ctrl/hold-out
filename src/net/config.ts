// Public Supabase settings. Both values are safe to publish: the database's
// row-level security rules decide what each player may read and write.
// They can also be set with VITE_SUPABASE_URL / VITE_SUPABASE_KEY at build time.
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? '';
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? '';
