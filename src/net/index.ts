import { Backend } from './backend';
import { LocalBackend } from './local';
import { SupabaseBackend } from './supabase';
import { SUPABASE_KEY, SUPABASE_URL } from './config';

let backend: Backend | null | undefined;

/** The online backend, or null when online play isn't set up. */
export function getBackend(): Backend | null {
  if (backend !== undefined) return backend;
  const local = new URLSearchParams(location.search).has('local');
  if (local) backend = new LocalBackend();
  else if (SUPABASE_URL && SUPABASE_KEY) backend = new SupabaseBackend(SUPABASE_URL, SUPABASE_KEY);
  else backend = null;
  return backend;
}
