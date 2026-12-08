import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getServerEnv } from "../env.server";

/**
 * Protected server-only Supabase Admin client using service_role.
 * NEVER import this module into Client Components. `server-only` enforces build-time failure if attempted.
 * Used solely for Auth Admin operations (inviting users, password reset links, banning deactivated accounts).
 */
export function createSupabaseAdminClient() {
  const env = getServerEnv();
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
