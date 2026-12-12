// Public Supabase settings. Both values are meant to be public: the database's
// row-level security rules decide what each player may read and write.
// VITE_SUPABASE_URL / VITE_SUPABASE_KEY at build time override them.
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || 'https://krdimnwjbmzdbpomanmc.supabase.co';
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_2j5l4oJcqJAg9vEnVc9YzA_-FC1mGB-';
