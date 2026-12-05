import { createBrowserClient } from "@supabase/ssr";

/** Supabase klient v prohlížeči (nahrávání souborů přímo do úložiště). */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
