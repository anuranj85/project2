import { createClient } from "@supabase/supabase-js";
export const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const db = createClient(url, key, {
  auth: { storage: window.sessionStorage, detectSessionInUrl: false },
});
export async function rpc<T>(
  fn: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}
export function message(e: unknown) {
  const s = e instanceof Error ? e.message : "Something went wrong. Try again.";
  return /fetch|network|load failed|timeout/i.test(s)
    ? "Could not reach the server. Check your connection and try again."
    : s;
}
